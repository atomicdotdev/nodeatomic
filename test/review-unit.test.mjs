import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
    export const state = { response: new Uint8Array(), error: undefined, reviewError: undefined, preflights: 0 };
    export function requireReviewSupport() {
      state.preflights++;
      if (state.reviewError) throw state.reviewError;
    }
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

test('complete review wrappers preserve canonical responses, exact bytes, metadata and client routing', async (t) => {
  const { repo, reference, requests, state } = await fixture(t);
  const payload = Buffer.from('{ "counter": 18446744073709551615, "future": true }\n');
  const subject = Object.freeze({ schema: 'atomic.review.subject.future', payload });
  const other = Object.freeze({ authority: 'wrong', repositoryId: Buffer.from('wrong-repository') });
  const meta = Object.freeze({ requestId: randomUUID(), observedAt: Object.freeze({ seconds: 1, nanos: 2 }) });
  const approval = Object.freeze({ repository: other, reviewIntent: 'injected', meta, confirm: true,
    identity: 'explicit-human', expectedSubject: 'urn:atomic:review-subject:exact-pin',
    expectedReviewSourceHash: 'exact-revision', acceptedFindings: Object.freeze({ F2: ' Unchanged rationale\n' }) });
  const cases = [
    { name: 'RenderReview', input: Object.freeze({ repository: other, format: proto.ReviewOutputFormat.REVIEW_OUTPUT_FORMAT_HTML,
      selection: Object.freeze({ repository: other, view: 'candidate', findings: Buffer.alloc(0), riskProfile: new Uint8Array() }) }),
    invoke: (input) => repo.renderReview(input), response: { content: '<html>native bytes stay text</html>', mediaType: 'text/html' },
    check: (sent) => { assert.deepEqual(sent.selection.repository, reference); assert.equal(sent.selection.view, 'candidate'); assert.equal(sent.selection.findings.length, 0); } },
    { name: 'PrepareSourceReview', input: Object.freeze({ repository: other, sourceIntent: 'injected', change: 'ABCDEF', findings: payload, fresh: true }),
      invoke: (input) => repo.prepareSourceReview('SOURCE', input), response: { subject, markdown: 'native template', subjectRef: 'pinned-subject', reportHash: 'pinned-report', existingReview: { schema: 'atomic.review.retained.v1', payload } }, field: 'subject',
      check: (sent) => { assert.equal(sent.sourceIntent, 'SOURCE'); assert.equal(sent.fresh, true); assert.deepEqual(Buffer.from(sent.findings), payload); } },
    { name: 'FindSourceReviews', input: Object.freeze({ repository: other, sourceIntent: 'injected', change: 'ABCDEF' }),
      invoke: (input) => repo.findSourceReviews('SOURCE', input), response: { reviews: { schema: 'atomic.review.lookup.v1', payload } }, field: 'reviews',
      check: (sent) => { assert.equal(sent.sourceIntent, 'SOURCE'); assert.equal(sent.change, 'ABCDEF'); } },
    { name: 'OpenReview', input: Object.freeze({ repository: other, subject: { schema: 'injected', payload: Buffer.from('wrong') }, meta }),
      invoke: (input) => repo.openReview(subject, input), response: { review: { schema: 'future-open', payload }, meta: { requestId: meta.requestId, replayed: true } }, field: 'review',
      check: (sent) => { assert.deepEqual(Buffer.from(sent.subject.payload), payload); assert.equal(sent.subject.schema, subject.schema); } },
    { name: 'GetReview', input: {}, invoke: () => repo.getReview('REVIEW'),
      response: { detail: { schema: 'future-detail', payload }, sourceHash: 'exact-revision', subjectRef: 'pinned-subject' }, field: 'detail',
      check: (sent) => assert.equal(sent.reviewIntent, 'REVIEW') },
    { name: 'ApproveReview', input: approval, invoke: (input) => repo.approveReview('REVIEW', input),
      response: { approval: { schema: 'future-approval', payload }, meta: { requestId: meta.requestId, replayed: false } }, field: 'approval',
      check: (sent) => { assert.equal(sent.reviewIntent, 'REVIEW'); assert.equal(sent.confirm, true); assert.equal(sent.identity, 'explicit-human');
        assert.equal(sent.expectedSubject, approval.expectedSubject); assert.equal(sent.expectedReviewSourceHash, approval.expectedReviewSourceHash);
        assert.deepEqual(sent.acceptedFindings, approval.acceptedFindings); } },
    { name: 'CancelReviewJob', input: Object.freeze({ repository: other, jobId: 'injected', meta }),
      invoke: (input) => repo.cancelReviewJob('native-validates-job-UUID', input),
      response: { job: { schema: 'future-job', payload }, meta: { requestId: meta.requestId, replayed: true } }, field: 'job',
      check: (sent) => assert.equal(sent.jobId, 'native-validates-job-UUID') },
  ];
  for (const item of cases) {
    const requestType = proto[`${item.name}Request`];
    const responseType = proto[`${item.name}Response`];
    const before = requestType.encode(item.input).finish();
    state.response = responseType.encode(item.response).finish();
    const response = await item.invoke(item.input);
    assert.ok(response instanceof responseType);
    assert.deepEqual(response, responseType.decode(state.response));
    if (item.field) assert.deepEqual(Buffer.from(response[item.field].payload), payload);
    const recorded = requests.at(-1);
    assert.equal(recorded.method, `/atomic.ReviewService/${item.name}`);
    const sent = requestType.decode(recorded.bytes);
    assert.deepEqual(sent.repository, reference);
    item.check(sent);
    if (item.input.meta) {
      assert.equal(sent.meta.requestId, meta.requestId);
      assert.equal(sent.meta.observedAt.seconds.toString(), '1');
      assert.equal(sent.meta.observedAt.nanos, 2);
    }
    assert.deepEqual(requestType.encode(item.input).finish(), before, `${item.name} mutated caller input`);
  }
  assert.equal(requests.length, cases.length, 'wrappers do not add hidden calls or retries');
});

test('prepared subject bytes can be forwarded to open without interpreting JSON or 64-bit numbers', async (t) => {
  const { repo, requests, state } = await fixture(t);
  const payload = Buffer.from('{"large":9007199254740993,"max":18446744073709551615}\n');
  state.response = proto.PrepareSourceReviewResponse.encode({ subject: { schema: 'atomic.review.subject.v1', payload } }).finish();
  const prepared = await repo.prepareSourceReview('SOURCE');
  assert.equal(proto.PrepareSourceReviewRequest.decode(requests.at(-1).bytes).findings, null);
  state.response = proto.OpenReviewResponse.encode({}).finish();
  await repo.openReview(prepared.subject, { meta: { requestId: randomUUID() } });
  assert.deepEqual(Buffer.from(proto.OpenReviewRequest.decode(requests.at(-1).bytes).subject.payload), payload);
  // JSON admission/schema versions belong to native code, not this transport.
  await repo.openReview({ schema: 'future', payload: Buffer.from([255, 0, 123]) }, { meta: { requestId: randomUUID() } });
  assert.deepEqual(Buffer.from(proto.OpenReviewRequest.decode(requests.at(-1).bytes).subject.payload), Buffer.from([255, 0, 123]));
});


test('review mutation requirements and malformed JS reject before native loading', async () => {
  const repo = new AtomicRepository(proto.RepositoryRef.create({}), undefined);
  const subject = { schema: 'atomic.review.subject.v1', payload: new Uint8Array() };
  const meta = { requestId: randomUUID() };
  const approval = { meta, confirm: true, identity: 'human', expectedSubject: 'subject', expectedReviewSourceHash: 'revision' };
  const invalid = [
    () => repo.renderReview(), () => repo.renderReview(null), () => repo.renderReview([]),
    () => repo.renderReview({}), () => repo.renderReview({ format: 'html' }),
    () => repo.renderReview({ format: 1, selection: 'candidate' }),
    () => repo.renderReview({ format: 1, selection: { findings: '{}' } }),
    () => repo.renderReview({ format: 1, selection: { riskProfile: [] } }),
    () => repo.prepareSourceReview(''), () => repo.prepareSourceReview(12),
    () => repo.prepareSourceReview('SOURCE', null), () => repo.prepareSourceReview('SOURCE', []),
    () => repo.prepareSourceReview('SOURCE', { change: 12 }), () => repo.prepareSourceReview('SOURCE', { findings: '{}' }),
    () => repo.prepareSourceReview('SOURCE', { fresh: 'yes' }),
    () => repo.findSourceReviews(''), () => repo.findSourceReviews(12),
    () => repo.findSourceReviews('SOURCE', null), () => repo.findSourceReviews('SOURCE', []),
    () => repo.findSourceReviews('SOURCE', { change: 12 }),
    () => repo.openReview(subject), () => repo.openReview(subject, {}),
    () => repo.openReview(subject, { meta: { requestId: 'not-a-uuid' } }),
    () => repo.openReview(subject, { meta: { requestId: 'ABCDEF12-3456-4789-8ABC-DEF123456789' } }),
    () => repo.openReview(subject, { meta: { requestId: meta.requestId, observedAt: new Date() } }),
    () => repo.openReview(null, { meta }), () => repo.openReview({}, { meta }),
    () => repo.openReview({ schema: 'subject', payload: {} }, { meta }),
    () => repo.openReview({ schema: 'subject', payload: [] }, { meta }),
    () => repo.getReview(''), () => repo.getReview(1),
    () => repo.approveReview('REVIEW'), () => repo.approveReview('REVIEW', {}),
    () => repo.approveReview('REVIEW', { ...approval, confirm: false }),
    () => repo.approveReview('REVIEW', { ...approval, confirm: 'true' }),
    () => repo.approveReview('REVIEW', { ...approval, identity: '' }),
    () => repo.approveReview('REVIEW', { ...approval, expectedSubject: '' }),
    () => repo.approveReview('REVIEW', { ...approval, expectedReviewSourceHash: null }),
    () => repo.approveReview('REVIEW', { ...approval, acceptedFindings: { F2: 12 } }),
    () => repo.cancelReviewJob('job'), () => repo.cancelReviewJob('job', {}),
    () => repo.cancelReviewJob('', { meta }), () => repo.cancelReviewJob(12, { meta }),
  ];
  for (const invoke of invalid) await assert.rejects(invoke(), TypeError);
});

test('explicit review capability preflight preserves failure identity and leaves SCM usable', async (t) => {
  const { repo, requests, state } = await fixture(t);
  const failure = Object.assign(new Error('review capability unavailable'), {
    code: 'ATOMIC_FEATURE_UNSUPPORTED', feature: 'reviews', minimumVersion: '0.23.0',
  });
  state.reviewError = failure;
  assert.throws(() => repo.requireReviewSupport(), (error) => error === failure);
  assert.equal(state.preflights, 1);
  assert.equal(requests.length, 0, 'capability checks must not dispatch an RPC');
  state.response = proto.StatusResponse.encode({ view: 'still-usable' }).finish();
  assert.equal((await repo.status()).view, 'still-usable');
  assert.equal(state.preflights, 1, 'SCM must not require review capability');
  state.reviewError = undefined;
  assert.equal(repo.requireReviewSupport(), undefined);
  assert.equal(state.preflights, 2);
  assert.equal(requests.length, 1);
});

test('public full-review types require explicit mutation metadata, consent and revision pins', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'nodeatomic-review-workflow-types-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, 'consumer.mts');
  await writeFile(source, `
    import { AtomicRepository, proto,
      type RenderReviewOptions, type RenderReviewResponse,
      type PrepareSourceReviewOptions, type PrepareSourceReviewResponse,
      type FindSourceReviewsOptions, type FindSourceReviewsResponse,
      type ReviewSubjectBytes, type ReviewRequestMeta, type OpenReviewOptions, type OpenReviewResponse,
      type GetReviewResponse, type ApproveReviewOptions, type ApproveReviewResponse,
      type InspectReviewsResponse, type CancelReviewJobOptions, type CancelReviewJobResponse }
      from ${JSON.stringify(fileURLToPath(new URL('../dist/index.js', import.meta.url)))};
    declare const repo: AtomicRepository;
    declare const prepared: PrepareSourceReviewResponse;
    declare const detail: GetReviewResponse;
    const meta: ReviewRequestMeta = { requestId: '00000000-0000-4000-8000-000000000001' };
    const render: RenderReviewOptions = { format: proto.ReviewOutputFormat.REVIEW_OUTPUT_FORMAT_HTML,
      selection: { view: 'candidate', sessionId: 'explicit' } };
    const rendered: Promise<RenderReviewResponse> = repo.renderReview(render);
    const preparation: PrepareSourceReviewOptions = { change: 'ABCDEF', findings: new Uint8Array(), fresh: true };
    const plan: Promise<PrepareSourceReviewResponse> = repo.prepareSourceReview('SOURCE', preparation);
    const lookupOpts: FindSourceReviewsOptions = { change: 'ABCDEF' };
    const lookedUp: Promise<FindSourceReviewsResponse> = repo.findSourceReviews('SOURCE', lookupOpts);
    const existingRef = prepared.existingReview?.schema;
    const subject: ReviewSubjectBytes = prepared.subject!;
    const opening: OpenReviewOptions = { meta };
    const opened: Promise<OpenReviewResponse> = repo.openReview(subject, opening);
    const read: Promise<GetReviewResponse> = repo.getReview('REVIEW');
    const approval: ApproveReviewOptions = { meta, confirm: true, identity: 'explicit-human',
      expectedSubject: detail.subjectRef, expectedReviewSourceHash: detail.sourceHash,
      acceptedFindings: { F2: 'human rationale' } };
    const signed: Promise<ApproveReviewResponse> = repo.approveReview('REVIEW', approval);
    const inventory: Promise<InspectReviewsResponse> = repo.inspectReviews();
    const cleanup: CancelReviewJobOptions = { meta };
    const cancelled: Promise<CancelReviewJobResponse> = repo.cancelReviewJob('job', cleanup);
    // @ts-expect-error rendering requires an explicit format
    repo.renderReview({ selection: { view: 'candidate' } });
    // @ts-expect-error nested routing belongs to the client too
    repo.renderReview({ format: 1, selection: { repository: {} } });
    // @ts-expect-error source identity is the method argument
    repo.prepareSourceReview('SOURCE', { sourceIntent: 'other' });
    // @ts-expect-error source identity is the method argument
    repo.findSourceReviews('SOURCE', { sourceIntent: 'other' });
    // @ts-expect-error mutation metadata is caller-owned, not generated
    repo.openReview(subject, {});
    // @ts-expect-error opaque subject bytes are not a JSON string
    repo.openReview({ schema: 'subject', payload: '{}' }, opening);
    // @ts-expect-error approval must explicitly confirm true
    repo.approveReview('REVIEW', { ...approval, confirm: false });
    // @ts-expect-error no implicit signing identity
    repo.approveReview('REVIEW', { ...approval, identity: undefined });
    // @ts-expect-error no inferred reviewed revision
    repo.approveReview('REVIEW', { ...approval, expectedReviewSourceHash: undefined });
    // @ts-expect-error mutation routing cannot be supplied in options
    repo.approveReview('REVIEW', { ...approval, repository: {} });
    // @ts-expect-error cleanup requires explicit request metadata
    repo.cancelReviewJob('job', {});
    // @ts-expect-error inspection is already scoped to this client
    repo.inspectReviews({ repository: {} });
  `);
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url)),
    '--strict', '--module', 'NodeNext', '--target', 'ES2022', '--noEmit', '--skipLibCheck', source], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
