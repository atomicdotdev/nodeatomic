import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openRepository, proto } from '../dist/index.js';

const atomic = process.env.ATOMIC_BIN ?? 'atomic';
// The operations under test must use the embedded addon, never this socket.
process.env.ATOMIC_SERVICE = 'reactor';
process.env.ATOMIC_DAEMON_SOCKET = '/nonexistent/nodeatomic-review-workflow.sock';
const cli = (root, ...args) => {
  const env = { ...process.env, ATOMIC_SERVICE: 'local', ATOMIC_RPC: '0' };
  for (const name of ['ATOMIC_SESSION_ID', 'OPENCODE_SESSION_ID', 'ATOMIC_AGENT', 'ATOMIC_AGENT_IDENTITY']) delete env[name];
  return execFileSync(atomic, args, { cwd: root, env, encoding: 'utf8' });
};
const json = (bundle, schema) => {
  assert.equal(bundle.schema, schema);
  return JSON.parse(Buffer.from(bundle.payload).toString('utf8'));
};
const digest = async (root) => createHash('sha256').update(await readFile(join(root, '.atomic/atomic.redb'))).digest('hex');

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'nodeatomic-review-workflow-'));
  const config = await mkdtemp(join(tmpdir(), 'nodeatomic-review-identity-'));
  // Each test file has an isolated process; credentials are disposable and no
  // private key is read or signed in JavaScript. The producer loads it by name.
  process.env.ATOMIC_CONFIG_DIR = config;
  t.after(() => rm(root, { recursive: true, force: true }));
  t.after(() => rm(config, { recursive: true, force: true }));
  cli(root, 'init', '--vault', '--view', 'test', '.');
  const identity = `review-fixture-${randomUUID()}`;
  cli(root, 'identity', 'new', identity, '--set-default');
  const repo = await openRepository(root);
  await writeFile(join(root, 'lib.rs'), 'pub fn answer() -> u8 { 42 }\n');
  await repo.add(['lib.rs']);
  await repo.record('recorded review implementation', { paths: ['lib.rs'] });
  // CLI only authors/syncs fixture intents; all review operations below are
  // typed nodeatomic calls through libatomic, not CLI publication commands.
  cli(root, 'intent', 'new', 'Native source review fixture');
  const listing = await repo.vault.listIntents();
  const source = listing.entries[0].id;
  const stored = await repo.vault.getIntent(source);
  const entry = json(stored.entryBundle, 'atomic.vault.entry.bundle.v1').entry;
  const { uid } = JSON.parse(entry.frontmatter_json);
  const path = join(root, '.vault', 'intents', uid, 'intent.md');
  const text = await readFile(path, 'utf8');
  await writeFile(path, `${text.split(':::why')[0]}:::why\nExpose the recorded answer.\n:::\n
:::acceptance-criterion{#${uid}-ac-1 status=met verifiedBy=fixture evidence=lib.rs}\nThe answer is 42.\n:::\n
:::task{#${uid}-1 status=done criteria=${uid}-ac-1}\nImplement the answer.\n:::\n`);
  cli(root, 'vault', 'sync');
  cli(root, 'intent', 'update', source, '--status', 'needs-review');
  cli(root, 'intent', 'attest', source, '--identity', identity);
  return { root, config, repo, source, uid, identity };
}

test('native source preparation, rendering and inspection are read-only and client-scoped', async (t) => {
  const f = await fixture(t);
  const other = await fixture(t);
  process.env.ATOMIC_CONFIG_DIR = f.config;
  await writeFile(join(f.root, 'lib.rs'), '// unrecorded-working-copy-marker\n');
  const before = await digest(f.root);
  const otherBefore = await digest(other.root);
  const prepared = await f.repo.prepareSourceReview(f.source, { repository: other.repo.reference });
  const subject = json(prepared.subject, 'atomic.review.subject.v1');
  assert.equal(subject.work.length, 1);
  assert.equal(subject.work[0].intent, `urn:atomic:intent:${f.uid}`);
  assert.ok(prepared.subjectRef.startsWith('urn:atomic:review-subject:'));
  assert.ok(prepared.reportHash);
  assert.match(prepared.markdown, /::review-card\{/);
  assert.doesNotMatch(prepared.markdown, /task-approval/);
  for (const format of [proto.ReviewOutputFormat.REVIEW_OUTPUT_FORMAT_TEXT,
    proto.ReviewOutputFormat.REVIEW_OUTPUT_FORMAT_HTML]) {
    const rendered = await f.repo.renderReview({ format, repository: other.repo.reference,
      selection: { view: 'test', repository: other.repo.reference } });
    assert.ok(rendered.content.length > 0);
    assert.doesNotMatch(rendered.content, /unrecorded-working-copy-marker/);
    if (format === proto.ReviewOutputFormat.REVIEW_OUTPUT_FORMAT_HTML) {
      assert.match(rendered.mediaType, /^text\/html/);
      assert.match(rendered.content, /review-data/);
    } else assert.match(rendered.mediaType, /^text\/plain/);
  }
  assert.deepEqual(json((await f.repo.inspectReviews()).inventory, 'atomic.review.inventory.v1'), []);
  assert.equal(await digest(f.root), before);
  assert.equal(await digest(other.root), otherBefore);
  assert.match(await readFile(join(f.root, 'lib.rs'), 'utf8'), /unrecorded-working-copy-marker/);
  assert.equal((await readdir(join(f.root, '.atomic'))).includes('sessions'), false);
  await assert.rejects(f.repo.prepareSourceReview(f.source, { findings: new Uint8Array() }), /findings require an explicit change/);
});

test('native pinned review open/get/approval preserves leases and durable replay without JS signing', async (t) => {
  const f = await fixture(t);
  const prepared = await f.repo.prepareSourceReview(f.source);
  const subjectBytes = Buffer.from(prepared.subject.payload);
  const opening = { meta: { requestId: randomUUID() } };
  const opened = await f.repo.openReview(prepared.subject, opening);
  assert.equal(opened.meta.replayed, false);
  const review = json(opened.review, 'atomic.review.open.v1');
  const repeated = await f.repo.openReview(prepared.subject, opening);
  assert.equal(repeated.meta.replayed, true);
  assert.deepEqual(repeated.review.payload, opened.review.payload);
  assert.deepEqual(Buffer.from(prepared.subject.payload), subjectBytes);
  const old = await f.repo.getReview(review.intent);
  assert.equal(old.subjectRef, prepared.subjectRef);
  const detail = json(old.detail, 'atomic.review.detail.v1');
  assert.equal(detail.node.status, 'in_progress');
  assert.ok(old.sourceHash);
  const pins = { confirm: true, identity: f.identity,
    expectedSubject: old.subjectRef, expectedReviewSourceHash: old.sourceHash };
  // Explicit consent alone cannot substitute for completed evidenced judgments.
  await assert.rejects(f.repo.approveReview(review.intent, { ...pins, meta: { requestId: randomUUID() } }), /incomplete/);
  const recorded = await f.repo.recordedFile('lib.rs');
  assert.match(Buffer.from(recorded.content).toString('utf8'), /answer\(\).*42/);
  const path = join(f.root, '.vault', detail.path);
  const body = (await readFile(path, 'utf8')).split('\n').map((line) => {
    if (line.startsWith(':::task{')) return line.replace('status=open', 'status=done');
    if (line.startsWith('::review-card{')) {
      return line.replace('outcome=pending', 'outcome=met rationale="Observed the recorded implementation returning the required answer" evidence="Recorded lib.rs answer() contains 42"');
    }
    return line;
  }).join('\n');
  await writeFile(path, body);
  cli(f.root, 'vault', 'sync');
  await assert.rejects(f.repo.approveReview(review.intent, { ...pins, meta: { requestId: randomUUID() } }), /changed since inspection/);
  const current = await f.repo.getReview(review.intent);
  assert.notEqual(current.sourceHash, old.sourceHash);
  const approval = { ...pins, expectedReviewSourceHash: current.sourceHash,
    meta: { requestId: randomUUID() } };
  const approved = await f.repo.approveReview(review.intent, approval);
  const result = json(approved.approval, 'atomic.review.approval-result.v1');
  assert.equal(approved.meta.replayed, false);
  assert.ok(result.completed.includes(f.source));
  assert.ok(result.completed.includes(review.intent));
  const replayed = await f.repo.approveReview(review.intent, approval);
  assert.equal(replayed.meta.replayed, true);
  assert.deepEqual(replayed.approval.payload, approved.approval.payload);
  await assert.rejects(f.repo.approveReview(review.intent, { ...approval, expectedReviewSourceHash: 'different-input' }), /IDEMPOTENCY_MISMATCH/);
  const inventory = json((await f.repo.inspectReviews()).inventory, 'atomic.review.inventory.v1');
  const signed = inventory.find((item) => item.kind === 'review_intent_approval');
  assert.equal(signed.signature_verified, true);
  assert.equal(signed.document.subject, prepared.subjectRef);
  assert.equal(signed.document.outcome, 'approved');
  assert.equal(signed.document.criterionReviews.length, 1);
  assert.equal(signed.document.criterionReviews[0].criterion, `urn:atomic:ac:${f.uid}-ac-1`);
  const implementation = await f.repo.vault.getSignedIntent(f.source);
  assert.equal(implementation.signatureValid, true);
  assert.equal(implementation.sourceFresh, true);
  assert.equal((await f.repo.getReview(review.intent)).sourceHash.length > 0, true);
  // FindSourceReviews returns the completed signed review and PrepareSourceReview
  // reuses it via existingReview; after content drift, fresh: true prepares a new review.
  const lookedUp = json((await f.repo.findSourceReviews(f.source)).reviews, 'atomic.review.lookup.v1');
  assert.equal(lookedUp.length, 1);
  assert.equal(lookedUp[0].intent, review.intent);
  assert.equal(lookedUp[0].status, 'done');
  assert.equal(lookedUp[0].signature_verified, true);
  assert.equal(lookedUp[0].currently_applicable, true);
  const reused = await f.repo.prepareSourceReview(f.source);
  assert.equal(json(reused.existingReview, 'atomic.review.retained.v1').intent, review.intent);
  await writeFile(join(f.root, 'lib.rs'), 'pub fn answer() -> u8 { 43 }\n');
  await f.repo.record('recorded content drift after approval', { paths: ['lib.rs'] });
  const driftedLookup = json((await f.repo.findSourceReviews(f.source)).reviews, 'atomic.review.lookup.v1');
  assert.equal(driftedLookup[0].currently_applicable, false);
  const freshPrepared = await f.repo.prepareSourceReview(f.source, { fresh: true });
  assert.equal(freshPrepared.existingReview, null);
  assert.notEqual(freshPrepared.subjectRef, prepared.subjectRef);
  await assert.rejects(f.repo.cancelReviewJob('not-a-UUID', { meta: { requestId: randomUUID() } }), /job_id must be a UUID/);
  assert.equal((await readdir(join(f.root, '.atomic'))).includes('sessions'), false);
});
