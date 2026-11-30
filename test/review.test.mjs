import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { call, openRepository, proto } from '../dist/index.js';

const atomic = process.env.ATOMIC_BIN ?? 'atomic';
const fixtureEnv = { ...process.env, ATOMIC_SERVICE: 'local', ATOMIC_RPC: '0' };
const cli = (root, ...args) => execFileSync(atomic, args, { cwd: root, env: fixtureEnv, encoding: 'utf8' });
function base32(bytes) {
  const bits = Array.from(bytes, (byte) => byte.toString(2).padStart(8, '0')).join('');
  return bits.match(/.{1,5}/g).map((part) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(part.padEnd(5, '0'), 2)]).join('');
}
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'nodeatomic-review-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  // CLI provisions fixtures only. Review generation always uses libatomic.
  cli(root, 'init', '--vault', '--view', 'test', '.');
  const repo = await openRepository(root);
  await writeFile(join(root, 'lib.rs'), 'pub fn work() {}\n');
  await repo.add(['lib.rs']);
  await repo.record('review baseline', { paths: ['lib.rs'] });
  await repo.views.create('candidate', { parent: 'test' });
  await repo.views.switch('candidate');
  await writeFile(join(root, 'lib.rs'), 'pub fn work() { todo!(); }\n');
  const recorded = await repo.record('review candidate', { paths: ['lib.rs'] });
  // Current intent source pins must survive the native JSON envelope too.
  cli(root, 'intent', 'new', 'Review source pin fixture');
  return { root, repo, change: base32(recorded.change.hash.value) };
}
const digest = async (path) => createHash('sha256').update(await readFile(path)).digest('hex');
const report = (response) => {
  assert.ok(response instanceof proto.GenerateReviewResponse);
  assert.equal(response.report.schema, 'atomic.review.report.v1');
  const value = JSON.parse(Buffer.from(response.report.payload).toString('utf8'));
  assert.equal(value.independent_approval, false);
  assert.ok(value.graph);
  return value;
};

process.env.ATOMIC_SERVICE = 'reactor';
process.env.ATOMIC_DAEMON_SOCKET = '/nonexistent/nodeatomic-review.sock';

test('native review reads recorded changes, view snapshots and comparisons without mutation', async (t) => {
  const { root, repo, change } = await fixture(t);
  const other = await fixture(t); // registering another repo must not redirect this client
  await writeFile(join(root, 'lib.rs'), '// unrecorded working-copy content must not be reviewed\n');
  const db = join(root, '.atomic/atomic.redb');
  const otherDb = join(other.root, '.atomic/atomic.redb');
  const before = await digest(db);
  const otherBefore = await digest(otherDb);
  const filesBefore = (await readdir(join(root, '.atomic'))).sort();
  const defaultReview = report(await repo.generateReview());
  assert.ok(defaultReview.selected_roots.includes(change));
  for (const selection of [{ change }, { change: change.slice(0, 12) }]) {
    const value = report(await repo.generateReview({ ...selection, repository: other.repo.reference }));
    assert.equal(value.selection.kind, 'change');
    assert.deepEqual(value.selected_roots, [change]);
    const selected = value.changes.find((item) => item.hash === change);
    assert.ok(selected.paths.includes('lib.rs'));
    assert.match(selected.diff, /todo!/);
    assert.doesNotMatch(selected.diff, /unrecorded working-copy/);
  }
  const snapshot = report(await repo.generateReview({ view: 'candidate' }));
  assert.equal(snapshot.selection.kind, 'view');
  assert.equal(snapshot.view_snapshot.view, 'candidate');
  assert.ok(snapshot.view_snapshot.source_ref);
  assert.ok(snapshot.view_snapshot.state);
  assert.ok(snapshot.view_snapshot.membership_hash);
  const conformance = snapshot.view_snapshot.conformance;
  assert.ok(Object.hasOwn(conformance, 'current_sources'));
  assert.equal(conformance.scope.view, 'candidate');
  assert.ok(conformance.scope.current_inventory_hash);
  assert.ok(conformance.intents.some((intent) => intent.title === 'Review source pin fixture' && intent.source_hash));
  const pair = report(await repo.generateReview({ fromView: 'candidate', toView: 'test' }));
  assert.equal(pair.view_comparison.from.view, 'candidate');
  assert.equal(pair.view_comparison.to.view, 'test');
  assert.equal(pair.view_comparison.before.view, 'test');
  assert.equal(pair.view_comparison.after.view, 'candidate');
  for (const pin of [pair.view_comparison.from, pair.view_comparison.to]) {
    assert.ok(pin.source_ref);
    assert.ok(pin.state);
    assert.ok(pin.membership_hash);
  }
  assert.ok(Object.hasOwn(pair.view_comparison.conformance, 'current_sources'));
  assert.ok(pair.view_comparison.files.some((file) => file.path === 'lib.rs'));
  // Compare the complete native envelope, not a JS reconstruction of the AST.
  const direct = proto.GenerateReviewResponse.decode(await call('/atomic.ReviewService/GenerateReview',
    proto.GenerateReviewRequest.encode({ repository: repo.reference, view: 'candidate' }).finish()));
  assert.deepEqual(await repo.generateReview({ view: 'candidate' }), direct);
  assert.equal(await digest(db), before);
  assert.equal(await digest(otherDb), otherBefore);
  assert.deepEqual((await readdir(join(root, '.atomic'))).sort(), filesBefore);
  assert.equal(filesBefore.includes('sessions'), false);
  assert.match(await readFile(join(root, 'lib.rs'), 'utf8'), /unrecorded working-copy/);
});

test('native review errors retain codes/messages, including present empty JSON and explicit unknown sessions', async (t) => {
  const { root, repo, change } = await fixture(t);
  const db = join(root, '.atomic/atomic.redb');
  const before = await digest(db);
  for (const options of [{ change, view: 'candidate' }, { fromView: 'candidate' }, { view: 'missing-view' },
    { sessionId: 'unknown-session' }, { turn: 'unknown-session:1' }, { intent: 'MISSING::nobody::99' },
    { change, findings: Buffer.alloc(0) }, { change, riskProfile: Buffer.alloc(0) },
    { change, findings: Buffer.from('{') }, { change, riskProfile: Buffer.from([255]) },
    { findings: new Uint8Array(1024 * 1024 + 1) }, { riskProfile: new Uint8Array(64 * 1024 + 1) }]) {
    const nativeError = await call('/atomic.ReviewService/GenerateReview',
      proto.GenerateReviewRequest.encode({ ...options, repository: repo.reference }).finish())
      .then(() => assert.fail(`invalid selection unexpectedly succeeded: ${Object.keys(options)}`), (error) => error);
    await assert.rejects(repo.generateReview(options), (error) => {
      assert.ok(!(error instanceof TypeError));
      assert.equal(error.message, nativeError.message);
      assert.equal(error.code, nativeError.code);
      return true;
    });
  }
  await assert.rejects(call('/atomic.TriageService/GenerateTriageReview', new Uint8Array()), /not supported/i);
  assert.equal(await digest(db), before);
});
