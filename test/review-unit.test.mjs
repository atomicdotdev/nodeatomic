import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { AtomicRepository, proto } from '../dist/index.js';

async function fixture(t) {
  // Substitute only the native boundary, as in the lifecycle wrapper tests.
  const root = await mkdtemp(join(tmpdir(), 'nodeatomic-review-unit-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await copyFile(new URL('../dist/repository.js', import.meta.url), join(root, 'repository.js'));
  await writeFile(join(root, 'package.json'), '{"type":"module"}');
  await writeFile(join(root, 'native.js'), `
    export { proto } from ${JSON.stringify(new URL('../dist/native.js', import.meta.url).href)};
    export const requests = [];
    export const state = { response: new Uint8Array(), error: undefined };
    export async function call(method, bytes) {
      requests.push({ method, bytes });
      if (state.error) throw state.error;
      return state.response;
    }
  `);
  const { AtomicRepository: MockRepository } = await import(pathToFileURL(join(root, 'repository.js')).href);
  const boundary = await import(pathToFileURL(join(root, 'native.js')).href);
  const reference = proto.RepositoryRef.create({ authority: 'local', repositoryId: Buffer.from('review-repository'),
    workspaceId: 'review-workspace' });
  return { repo: new MockRepository(reference, undefined), reference, ...boundary };
}

test('review forwards every canonical selector, explicit session and JSON bytes with client-owned routing', async (t) => {
  const { repo, reference, requests, state } = await fixture(t);
  const payload = Buffer.from('{ "schema_version": 77, "source": { "verification_pin": "opaque" }, "future": true }\n');
  state.response = proto.GenerateReviewResponse.encode({ report: { schema: 'atomic.review.report.v1', payload } }).finish();
  for (const selector of [{ turn: 'explicit-session:2' }, { intent: 'NODE::reviewer::1' }, { change: 'ABCDEF' },
    { view: 'candidate' }, { fromView: 'candidate', toView: 'dev' }]) {
    const findings = Buffer.from(' { "caller_owned": true }\n');
    const riskProfile = new Uint8Array(Buffer.from('{"threshold":7}'));
    const options = Object.freeze({ ...selector, sessionId: 'explicit-session', findings, riskProfile,
      repository: Object.freeze({ authority: 'wrong' }) });
    const before = proto.GenerateReviewRequest.encode(options).finish();
    const result = await repo.generateReview(options);
    assert.ok(result instanceof proto.GenerateReviewResponse);
    assert.deepEqual(result, proto.GenerateReviewResponse.decode(state.response));
    assert.equal(result.report.schema, 'atomic.review.report.v1');
    assert.deepEqual(Buffer.from(result.report.payload), payload);
    const sent = requests.at(-1);
    assert.equal(sent.method, '/atomic.ReviewService/GenerateReview');
    const decoded = proto.GenerateReviewRequest.decode(sent.bytes);
    assert.deepEqual(decoded.repository, reference);
    for (const [key, value] of Object.entries(selector)) assert.equal(decoded[key], value);
    assert.equal(decoded.sessionId, 'explicit-session');
    assert.deepEqual(Buffer.from(decoded.findings), findings);
    assert.deepEqual(Buffer.from(decoded.riskProfile), Buffer.from(riskProfile));
    assert.deepEqual(proto.GenerateReviewRequest.encode(options).finish(), before);
  }
});

test('review preserves missing versus empty bytes and does not infer process session context', async (t) => {
  const { repo, requests, state } = await fixture(t);
  const oldSession = process.env.ATOMIC_SESSION_ID;
  process.env.ATOMIC_SESSION_ID = 'must-not-be-inferred';
  t.after(() => {
    if (oldSession === undefined) delete process.env.ATOMIC_SESSION_ID;
    else process.env.ATOMIC_SESSION_ID = oldSession;
  });
  // Schema and payload are opaque, even for a future producer schema.
  state.response = proto.GenerateReviewResponse.encode({ report: {
    schema: 'atomic.review.report.future', payload: Buffer.from([0, 255, 123]),
  } }).finish();
  for (const options of [undefined, {}, { findings: null, riskProfile: null },
    { findings: Buffer.alloc(0) }, { riskProfile: new Uint8Array() },
    { findings: new Uint8Array(), riskProfile: Buffer.alloc(0) }]) {
    const result = await repo.generateReview(options);
    assert.deepEqual(result, proto.GenerateReviewResponse.decode(state.response));
    const sent = proto.GenerateReviewRequest.decode(requests.at(-1).bytes);
    assert.equal(sent.sessionId, null);
    for (const field of ['findings', 'riskProfile']) {
      if (options?.[field] == null) assert.equal(sent[field], null);
      else {
        assert.ok(Object.hasOwn(sent, field));
        assert.equal(sent[field].length, 0);
      }
    }
  }
  // Do not parse, normalize or replace JSON, or perform native selector checks.
  await repo.generateReview({ findings: Buffer.from('{'), riskProfile: Buffer.from([255]), change: 'x', view: 'y' });
  const sent = proto.GenerateReviewRequest.decode(requests.at(-1).bytes);
  assert.deepEqual(Buffer.from(sent.findings), Buffer.from('{'));
  assert.deepEqual(Buffer.from(sent.riskProfile), Buffer.from([255]));
  state.response = proto.GenerateReviewResponse.encode({}).finish();
  assert.equal((await repo.generateReview()).report, null);
});

test('review retains native error identity and rejects malformed JS before native loading', async (t) => {
  const { repo, requests, state } = await fixture(t);
  const failure = Object.assign(new Error('native review selector/JSON failure'), { code: 'InvalidArgument' });
  state.error = failure;
  await assert.rejects(repo.generateReview({ fromView: 'candidate' }), (error) => error === failure);
  assert.equal(requests.length, 1);
  const invalidRepo = new AtomicRepository(proto.RepositoryRef.create({}), undefined);
  for (const options of [null, [], 'view', 4, { change: 12 }, { sessionId: 12 },
    { findings: '{}' }, { findings: {} }, { findings: [] }, { riskProfile: '{}' }, { riskProfile: new ArrayBuffer(2) }]) {
    await assert.rejects(invalidRepo.generateReview(options), TypeError);
  }
});

test('public review types expose canonical options and response but exclude repository routing', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'nodeatomic-review-types-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, 'consumer.mts');
  await writeFile(source, `
    import { AtomicRepository, proto, type GenerateReviewOptions, type GenerateReviewResponse }
      from ${JSON.stringify(fileURLToPath(new URL('../dist/index.js', import.meta.url)))};
    declare const repo: AtomicRepository;
    const options: GenerateReviewOptions = { turn: 'session:1', intent: 'NODE::reviewer::1',
      change: 'ABCDEF', view: 'candidate', fromView: 'candidate', toView: 'dev', sessionId: 'session',
      findings: new Uint8Array(), riskProfile: new Uint8Array() };
    const result: Promise<GenerateReviewResponse> = repo.generateReview(options);
    repo.generateReview();
    result.then(response => {
      const schema: string | null | undefined = response.report?.schema;
      const payload: Uint8Array | null | undefined = response.report?.payload;
      const canonical: InstanceType<typeof proto.GenerateReviewResponse> = response;
    });
    // @ts-expect-error repository routing belongs to the client
    repo.generateReview({ repository: {} });
    // @ts-expect-error findings are bytes, not a path or JSON string
    repo.generateReview({ findings: '/path/to/findings.json' });
    // @ts-expect-error risk profile is a JSON document encoded as bytes
    repo.generateReview({ riskProfile: { threshold: 3 } });
    // @ts-expect-error canonical view selector is a string
    repo.generateReview({ view: { name: 'dev' } });
  `);
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url)),
    '--strict', '--module', 'NodeNext', '--target', 'ES2022', '--noEmit', '--skipLibCheck', source], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
