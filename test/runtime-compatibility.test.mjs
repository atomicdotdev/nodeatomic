import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import descriptor from 'protobufjs/ext/descriptor/index.js';
import protobuf from 'protobufjs/minimal.js';
import { createRuntimeClient } from '../ts/runtime/compatibility.mjs';
import { methodContracts, readContract } from '../ts/runtime/contract.mjs';
import { baselineInsertionContract, generateContract, prepareSourceLegacyContract } from '../scripts/compatibility-contract.mjs';
import { publishedBaseline, publishedPrepareReviewBaseline } from '../scripts/compatibility-baseline.mjs';
import { loadAddon, loadRuntime } from '../ts/runtime/loader.mjs';

const status = '/atomic.RepositoryQueryService/Status';
const record = '/atomic.RepositoryMutationService/Record';
const reviews = ['GenerateReview', 'RenderReview', 'PrepareSourceReview', 'GetReview',
  'InspectReviews', 'OpenReview', 'ApproveReview', 'CancelReviewJob'];
const reviewMethod = (name) => `/atomic.ReviewService/${name}`;
const request = Buffer.from([8, 1]);
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const field = (name, number, type, extra = {}) => ({ name, number, label: 1, type, ...extra });
const method = (name, inputType, outputType, extra = {}) => ({ name, inputType, outputType, ...extra });

// Independent protobuf fixtures, not copies of production dispatch or matcher
// logic. Every client below decodes actual FileDescriptorSet wire bytes.
function schema() {
  return { file: [{ name: 'test.proto', package: 'atomic', syntax: 'proto3',
    messageType: [
      { name: 'StatusRequest', field: [field('repository', 1, 11, { typeName: '.atomic.RepositoryRef' }),
        field('view', 2, 9, { oneofIndex: 0 }), field('sequence', 3, 4, { oneofIndex: 0 })],
        oneofDecl: [{ name: 'selection' }] },
      { name: 'RepositoryRef', field: [field('id', 1, 12)] },
      { name: 'StatusResponse', field: [field('state', 1, 14, { typeName: '.atomic.State' }),
        field('files', 2, 11, { label: 3, typeName: '.atomic.StatusResponse.FilesEntry' })],
        nestedType: [{ name: 'FilesEntry', options: { mapEntry: true }, field: [
          field('key', 1, 9), field('value', 2, 11, { typeName: '.atomic.FileInfo' }),
        ] }] },
      { name: 'FileInfo', field: [field('size', 1, 4), field('child', 2, 11, { typeName: '.atomic.FileInfo' })] },
      { name: 'RecordRequest', field: [field('message', 1, 9)] },
      { name: 'RecordResponse', field: [field('hash', 1, 12)] },
      { name: 'ReviewRequest', field: [field('subject', 1, 12)] },
      { name: 'ReviewResponse', field: [field('report', 1, 12)] },
    ],
    enumType: [
      { name: 'State', value: [{ name: 'UNSPECIFIED', number: 0 }, { name: 'READY', number: 1 }] },
      { name: 'OptionScope', value: [{ name: 'SCOPE_UNSPECIFIED', number: 0 }, { name: 'LOCAL', number: 1 }, { name: 'REMOTE', number: 2 }] },
    ],
    extension: [
      field('scope', 51001, 14, { extendee: '.google.protobuf.MethodOptions', typeName: '.atomic.OptionScope' }),
      field('sensitive', 51001, 14, { extendee: '.google.protobuf.FieldOptions', typeName: '.atomic.OptionScope' }),
    ],
    service: [
      { name: 'RepositoryQueryService', method: [method('Status', '.atomic.StatusRequest', '.atomic.StatusResponse')] },
      { name: 'RepositoryMutationService', method: [method('Record', '.atomic.RecordRequest', '.atomic.RecordResponse')] },
      { name: 'ReviewService', method: reviews.map((name) => method(name, '.atomic.ReviewRequest', '.atomic.ReviewResponse')) },
    ],
  }, { name: 'test-options.proto', package: 'google.protobuf', syntax: 'proto2',
    messageType: ['MethodOptions', 'FieldOptions'].map((name) => ({ name, extensionRange: [{ start: 1000, end: 536870912 }] })),
  }] };
}
function encode(value) {
  return Buffer.from(descriptor.FileDescriptorSet.encode(descriptor.FileDescriptorSet.fromObject(value)).finish());
}
function fixture({ producer = schema(), expected = schema(), version = '0.22.0', failure } = {}) {
  const calls = [];
  let loads = 0;
  const client = createRuntimeClient({ methods: methodContracts(readContract(encode(expected))), alternatives: {}, load: () => {
    loads++;
    if (failure) throw failure;
    return { descriptor: encode(producer), manifest: version ? { version } : undefined,
      addon: { call: async (method, bytes) => { calls.push({ method, bytes }); return Buffer.from([18, 0]); } } };
  } });
  return { client, calls, get loads() { return loads; } };
}
function message(set, name) { return set.file[0].messageType.find((item) => item.name === name); }
function service(set, name) { return set.file[0].service.find((item) => item.name === name); }
function noReviews(set) { set.file[0].service = set.file[0].service.filter((item) => item.name !== 'ReviewService'); return set; }
const contractError = (error) => error.code === 'ATOMIC_RUNTIME_CONTRACT';
const featureError = (error, version = '0.22.0') => error.code === 'ATOMIC_FEATURE_UNSUPPORTED' &&
  error.feature === 'reviews' && error.minimumVersion === '0.23.0' && error.installedVersion === version &&
  /0\.23\.0/.test(error.message) && /restart/i.test(error.message);

test('baseline-style runtime keeps independent SCM dispatch working before and after absent reviews', async () => {
  const f = fixture({ producer: noReviews(schema()) });
  await f.client.call(status, request);
  assert.throws(() => f.client.requireReviewSupport(), (error) => featureError(error) && /0\.22\.0/.test(error.message));
  for (const name of reviews) await assert.rejects(f.client.call(reviewMethod(name), request), featureError);
  await f.client.call(record, request);
  await f.client.call(status, request);
  assert.equal(f.loads, 1);
  assert.deepEqual(f.calls.map((call) => call.method), [status, record, status]);
  assert.deepEqual(f.calls[0].bytes, request);
});

test('native capability, not version ordering, authorizes the full development review lifecycle', async () => {
  const f = fixture({ version: '0.22.1' });
  assert.equal(f.client.requireReviewSupport(), undefined);
  assert.equal(f.calls.length, 0);
  for (const name of reviews) await f.client.call(reviewMethod(name), request);
  assert.equal(f.loads, 1);
  assert.deepEqual(f.calls.map((call) => call.method), reviews.map(reviewMethod));
});

for (const version of ['9.0.0', null]) {
  test(`a complete compatible review contract is accepted with ${version ?? 'unknown'} version`, async () => {
    const f = fixture({ version });
    assert.equal(f.client.requireReviewSupport(), undefined);
    await f.client.call(reviewMethod('GetReview'), request);
    assert.equal(f.calls.length, 1);
  });
}

for (const missing of reviews) {
  test(`every review dispatch requires the entire lifecycle: missing ${missing}`, async () => {
    const producer = schema();
    service(producer, 'ReviewService').method = service(producer, 'ReviewService').method.filter((item) => item.name !== missing);
    const f = fixture({ producer, version: '9.0.0' });
    assert.throws(() => f.client.requireReviewSupport(), (error) => featureError(error, '9.0.0'));
    for (const name of reviews) await assert.rejects(f.client.call(reviewMethod(name), request), (error) => featureError(error, '9.0.0'));
    assert.equal(f.calls.length, 0);
    await f.client.call(status, request);
    assert.equal(f.calls.length, 1);
  });
}

test('unknown runtime version is not fabricated in feature errors', () => {
  const client = createRuntimeClient({ methods: methodContracts(readContract(encode(schema()))), alternatives: {},
    load: () => ({ descriptor: encode(noReviews(schema())), addon: { call() { throw new Error('unexpected native call'); } } }) });
  assert.throws(() => client.requireReviewSupport(), (error) =>
    error.code === 'ATOMIC_FEATURE_UNSUPPORTED' && error.feature === 'reviews' &&
    error.minimumVersion === '0.23.0' && !('installedVersion' in error) && /unknown/.test(error.message));
});

test('a new unrelated RPC, service, and message do not invalidate unchanged operations', async () => {
  const producer = schema();
  message(producer, 'RecordRequest').field[0].type = 12; // existing unrelated RPC also evolves
  producer.file[0].messageType.push({ name: 'FutureRequest', field: [field('new_value', 9, 9)] });
  service(producer, 'RepositoryQueryService').method.push(method('Future', '.atomic.FutureRequest', '.atomic.RecordResponse'));
  producer.file[0].service.push({ name: 'FutureService', method: [method('Future', '.atomic.FutureRequest', '.atomic.RecordResponse')] });
  const f = fixture({ producer });
  await f.client.call(status, request);
  assert.equal(f.client.requireReviewSupport(), undefined);
  await assert.rejects(f.client.call(record, request), contractError);
  await assert.rejects(f.client.call('/atomic.RepositoryQueryService/Future', request), contractError);
  await assert.rejects(f.client.call('/atomic.Unknown/Unknown', request), contractError);
  assert.deepEqual(f.calls.map((call) => call.method), [status]);
});

const boundaries = [
  ['request field number', (s) => { message(s, 'RepositoryRef').field[0].number = 2; }],
  ['same-wire scalar semantics', (s) => { message(s, 'FileInfo').field[0].type = 3; }],
  ['bytes versus string', (s) => { message(s, 'RepositoryRef').field[0].type = 9; }],
  ['repeated cardinality', (s) => { message(s, 'RepositoryRef').field[0].label = 3; }],
  ['required field semantics', (s) => { message(s, 'RepositoryRef').field[0].label = 2; }],
  ['field default', (s) => { message(s, 'FileInfo').field[0].defaultValue = '1'; }],
  ['field options', (s) => { message(s, 'FileInfo').field[0].options = { deprecated: true }; }],
  ['new optional request field', (s) => { message(s, 'StatusRequest').field.push(field('new_fence', 10, 12)); }],
  ['missing response field', (s) => { message(s, 'StatusResponse').field.pop(); }],
  ['new enum number', (s) => { s.file[0].enumType[0].value.push({ name: 'NEW_STATE', number: 2 }); }],
  ['changed enum number', (s) => { s.file[0].enumType[0].value[1].number = 7; }],
  ['enum alias semantics', (s) => { s.file[0].enumType[0].options = { allowAlias: true }; }],
  ['oneof membership', (s) => { delete message(s, 'StatusRequest').field[1].oneofIndex; }],
  ['oneof options', (s) => { message(s, 'StatusRequest').oneofDecl[0].options = { uninterpretedOption: [{ name: [{ namePart: 'semantic', isExtension: false }], identifierValue: 'changed' }] }; }],
  ['proto3 optional presence', (s) => { message(s, 'StatusRequest').field[1].proto3Optional = true; }],
  ['map-entry semantics', (s) => { message(s, 'StatusResponse').nestedType[0].options.mapEntry = false; }],
  ['map key type', (s) => { message(s, 'StatusResponse').nestedType[0].field[0].type = 5; }],
  ['map value type', (s) => { message(s, 'StatusResponse').nestedType[0].field[1].typeName = '.atomic.RecordResponse'; }],
  ['request type identity', (s) => { service(s, 'RepositoryQueryService').method[0].inputType = '.atomic.RecordRequest'; }],
  ['response type identity', (s) => { service(s, 'RepositoryQueryService').method[0].outputType = '.atomic.RecordResponse'; }],
  ['client streaming', (s) => { service(s, 'RepositoryQueryService').method[0].clientStreaming = true; }],
  ['server streaming', (s) => { service(s, 'RepositoryQueryService').method[0].serverStreaming = true; }],
  ['method idempotency semantics', (s) => { service(s, 'RepositoryQueryService').method[0].options = { idempotencyLevel: 2 }; }],
  ['file syntax', (s) => { s.file[0].syntax = 'proto2'; }],
];
for (const [boundary, mutate] of boundaries) {
  test(`incompatible ${boundary} is rejected before native dispatch`, async () => {
    const producer = schema();
    mutate(producer);
    const f = fixture({ producer });
    await assert.rejects(f.client.call(status, request), contractError);
    assert.equal(f.calls.length, 0);
  });
}

test('even matching streaming descriptors cannot dispatch through the unary native API', async () => {
  const producer = schema();
  service(producer, 'RepositoryQueryService').method[0].serverStreaming = true;
  const f = fixture({ producer, expected: producer });
  await assert.rejects(f.client.call(status, request), contractError);
  assert.equal(f.calls.length, 0);
});

function customOption(value) {
  return protobuf.Writer.create().uint32((51001 << 3) | 0).uint32(value).finish();
}
function encodeWithUnknownOption(set, target, value) {
  const decoded = descriptor.FileDescriptorSet.fromObject(set);
  const options = target(decoded).options ??= descriptor.MethodOptions.create();
  options.$unknowns = [customOption(value)];
  return Buffer.from(descriptor.FileDescriptorSet.encode(decoded).finish());
}
for (const [label, target] of [
  ['method effects/capabilities', (s) => service(s, 'RepositoryQueryService').method[0]],
  ['field security annotation', (s) => message(s, 'RepositoryRef').field[0]],
]) {
  test(`unknown custom ${label} bytes are preserved and checked`, async () => {
    const expected = encodeWithUnknownOption(schema(), target, 1);
    const producer = encodeWithUnknownOption(schema(), target, 2);
    let calls = 0;
    const client = createRuntimeClient({ methods: methodContracts(readContract(expected)), alternatives: {}, load: () => ({
      descriptor: producer, addon: { call() { calls++; } },
    }) });
    await assert.rejects(client.call(status, request), contractError);
    assert.equal(calls, 0);
  });
}

test('unchanged custom option bytes cannot hide changed option enum meanings', async () => {
  const target = (s) => service(s, 'RepositoryQueryService').method[0];
  const expected = encodeWithUnknownOption(schema(), target, 1);
  const changed = schema();
  changed.file[0].enumType.find((e) => e.name === 'OptionScope').value[1].number = 4;
  let calls = 0;
  const client = createRuntimeClient({ methods: methodContracts(readContract(expected)), alternatives: {}, load: () => ({
    descriptor: encodeWithUnknownOption(changed, target, 1), addon: { call: async () => { calls++; return Buffer.alloc(0); } },
  }) });
  await assert.rejects(client.call(status, request), contractError);
  await client.call(record, request);
  assert.equal(calls, 1);
});

test('unused custom option declarations do not invalidate an unchanged annotated method', async () => {
  const target = (s) => service(s, 'RepositoryQueryService').method[0];
  const expected = encodeWithUnknownOption(schema(), target, 1);
  const changed = schema();
  changed.file[0].extension.push(field('future', 51002, 9, { extendee: '.google.protobuf.MethodOptions' }));
  let calls = 0;
  const client = createRuntimeClient({ methods: methodContracts(readContract(expected)), alternatives: {}, load: () => ({
    descriptor: encodeWithUnknownOption(changed, target, 1), addon: { call: async () => { calls++; return Buffer.alloc(0); } },
  }) });
  await client.call(status, request);
  assert.equal(calls, 1);
});

for (const [label, mutate] of [
  ['type', (s) => { s.file[0].extension[0].type = 5; delete s.file[0].extension[0].typeName; }],
  ['extendee', (s) => { s.file[0].extension.pop(); s.file[0].extension[0].extendee = '.google.protobuf.FieldOptions'; }],
  ['cardinality', (s) => { s.file[0].extension[0].label = 3; }],
  ['declaration absence', (s) => { s.file[0].extension.shift(); }],
  ['enum options', (s) => { s.file[0].enumType[1].options = { allowAlias: true }; }],
]) {
  test(`identical custom option bytes still require compatible ${label}`, async () => {
    const target = (s) => service(s, 'RepositoryQueryService').method[0];
    const expected = encodeWithUnknownOption(schema(), target, 1);
    const producer = schema();
    mutate(producer);
    let calls = 0;
    const client = createRuntimeClient({ methods: methodContracts(readContract(expected)), load: () => ({
      descriptor: encodeWithUnknownOption(producer, target, 1),
      addon: { call: async () => { calls++; return Buffer.alloc(0); } },
    }) });
    await assert.rejects(client.call(status, request), contractError);
    assert.equal(calls, 0);
    await client.call(record, request);
    assert.equal(calls, 1, 'unrelated method cache remains usable');
  });
}

test('incompatible review contract blocks even otherwise-compatible review reads', async () => {
  const producer = schema();
  service(producer, 'ReviewService').method.find((m) => m.name === 'ApproveReview').options = { idempotencyLevel: 1 };
  const f = fixture({ producer });
  await assert.rejects(f.client.call(reviewMethod('GetReview'), request), featureError);
  assert.equal(f.calls.length, 0);
  await f.client.call(status, request);
});

test('malformed review type closure remains a schema error, not unsupported reviews', () => {
  const producer = schema();
  service(producer, 'ReviewService').method[0].inputType = '.atomic.DoesNotExist';
  const f = fixture({ producer });
  assert.throws(() => f.client.requireReviewSupport(), (error) => contractError(error) && /unresolved type/.test(error.message));
  assert.equal(f.calls.length, 0);
});

test('invalid descriptor bytes remain a runtime schema error', () => {
  const client = createRuntimeClient({ methods: methodContracts(readContract(encode(schema()))), alternatives: {},
    load: () => ({ descriptor: Buffer.from([10, 10, 0]), addon: { call() { throw new Error('must not dispatch'); } } }) });
  assert.throws(() => client.requireReviewSupport(), contractError);
});

function diskRuntime(bytes, run) {
  const directory = mkdtempSync(join(tmpdir(), 'atomic-contract-'));
  const library = Buffer.from('fixture library; the injected loader never executes it');
  const manifest = { schemaVersion: 1, version: '0.22.0', revision: 'a'.repeat(40),
    target: 'aarch64-apple-darwin', platform: 'darwin', arch: 'arm64', nodeApiVersion: 8,
    library: 'libatomic.dylib', librarySha256: sha256(library), descriptorSha256: sha256(bytes) };
  writeFileSync(join(directory, manifest.library), library);
  const manifestPath = join(directory, 'libatomic-runtime.json');
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const options = { env: { ATOMIC_RUNTIME_DIR: directory }, host: { platform: 'darwin', arch: 'arm64', nodeApiVersion: 8 } };
  return Promise.resolve().then(() => run({ directory, manifest, manifestPath, options })).finally(() => rmSync(directory, { recursive: true, force: true }));
}

test('successful loader and descriptor checks are cached across calls and absent reviews', async () => {
  const bytes = encode(noReviews(schema()));
  await diskRuntime(bytes, async ({ directory, options }) => {
    let loads = 0, descriptors = 0, calls = 0;
    const client = createRuntimeClient({ methods: methodContracts(readContract(encode(schema()))), alternatives: {},
      load: () => loadRuntime({ ...options, load: () => { loads++; return {
        descriptor: () => { descriptors++; return bytes; },
        call: async () => { calls++; return Buffer.alloc(0); },
      }; } }) });
    await client.call(status, request);
    // A second load/hash/read would now fail. A failed feature gate must not
    // discard the previously verified native cache.
    rmSync(directory, { recursive: true });
    for (let i = 0; i < 3; i++) {
      assert.throws(() => client.requireReviewSupport(), featureError);
      await client.call(status, request);
    }
    assert.equal(loads, 1);
    assert.equal(descriptors, 1);
    assert.equal(calls, 4);
  });
});

test('library integrity failures stay fatal and do not reach addon loading', async () => {
  const bytes = encode(schema());
  await diskRuntime(bytes, async ({ directory, options }) => {
    let loads = 0;
    writeFileSync(join(directory, 'libatomic.dylib'), 'tampered library');
    const client = createRuntimeClient({ methods: methodContracts(readContract(bytes)), load: () => loadRuntime({ ...options,
      load: () => { loads++; throw new Error('must not load'); } }) });
    assert.throws(() => client.requireReviewSupport(), (error) => error.code === 'ATOMIC_RUNTIME_INTEGRITY');
    await assert.rejects(client.call(status, request), (error) => error.code === 'ATOMIC_RUNTIME_INTEGRITY');
    assert.equal(loads, 0);
  });
});

test('loaded descriptor integrity and optional exact-contract loading remain enforced', async () => {
  const bytes = encode(schema());
  await diskRuntime(bytes, async ({ options }) => {
    const addon = { descriptor: () => bytes, call: async () => Buffer.alloc(0) };
    assert.equal(loadAddon({ ...options, load: () => addon, expectedDescriptorSha256: sha256(bytes) }), addon);
    assert.throws(() => loadAddon({ ...options, load: () => addon, expectedDescriptorSha256: 'f'.repeat(64) }), contractError);
    const changed = encode(noReviews(schema()));
    const client = createRuntimeClient({ methods: methodContracts(readContract(bytes)), load: () => loadRuntime({ ...options,
      load: () => ({ ...addon, descriptor: () => changed }) }) });
    assert.throws(() => client.requireReviewSupport(), (error) => contractError(error) && /manifest/.test(error.message));
  });
});

test('manifest/platform/load/export failures are not disguised as feature absence', async () => {
  for (const code of ['ATOMIC_RUNTIME_MANIFEST', 'ATOMIC_UNSUPPORTED_PLATFORM', 'ATOMIC_RUNTIME_LOAD', 'ATOMIC_RUNTIME_EXPORTS']) {
    const failure = Object.assign(new Error('original runtime failure'), { code });
    const f = fixture({ failure });
    assert.throws(() => f.client.requireReviewSupport(), (error) => error === failure);
    await assert.rejects(f.client.call(status, request), (error) => error === failure);
    assert.equal(f.calls.length, 0);
  }
});

function insertionSchema(withReviewEvidence) {
  return { file: [{ name: 'insertion.proto', package: 'atomic', syntax: 'proto3',
    messageType: [
      { name: 'InsertChangesRequest', field: [field('expected_snapshot', 1, 12)] },
      { name: 'InsertChangesResponse', field: [field('inserted', 1, 12, { label: 3 }),
        ...(withReviewEvidence ? [
          field('review_decision', 13, 11, { typeName: '.atomic.NativeReviewDecisionEvidence', proto3Optional: true, oneofIndex: 0 }),
          field('review_approval', 14, 11, { typeName: '.atomic.NativeReviewApprovalEvidence', proto3Optional: true, oneofIndex: 1 }),
        ] : [])],
        oneofDecl: withReviewEvidence ? [{ name: '_review_decision' }, { name: '_review_approval' }] : [] },
      { name: 'NativeReviewDecisionEvidence', field: [field('subject', 1, 12)] },
      { name: 'NativeReviewApprovalEvidence', field: [field('signature', 1, 12)] },
    ],
    service: [{ name: 'RepositoryMutationService', method: [method('InsertChanges', '.atomic.InsertChangesRequest', '.atomic.InsertChangesResponse')] }],
  }] };
}

const insert = '/atomic.RepositoryMutationService/InsertChanges';
const insertionReference = () => ({ ...publishedBaseline,
  insertionFingerprint: methodContracts(readContract(encode(insertionSchema(false))))[insert].fingerprint });

test('legacy insertion emits exactly the independently pinned baseline method', async () => {
  const current = readContract(encode(insertionSchema(true)));
  const reference = insertionReference();
  const alternatives = baselineInsertionContract(current, reference);
  assert.deepEqual(alternatives, { [insert]: [reference.insertionFingerprint] });
  let calls = 0;
  const client = createRuntimeClient({ methods: methodContracts(current), alternatives, load: () => ({
    descriptor: encode(insertionSchema(false)), addon: { call: async () => { calls++; return Buffer.alloc(0); } },
  }) });
  await client.call(insert, request);
  assert.equal(calls, 1);
  assert.throws(() => baselineInsertionContract(current, { ...reference, insertionFingerprint: 'f'.repeat(64) }));
  assert.throws(() => baselineInsertionContract(current), 'fixture must not match the production baseline pin');
});

for (const [label, mutate] of [
  ['request fence', (s) => { message(s, 'InsertChangesRequest').field[0].number = 99; }],
  ['request addition', (s) => { message(s, 'InsertChangesRequest').field.push(field('new_fence', 2, 12)); }],
  ['retained response field', (s) => { message(s, 'InsertChangesResponse').field[0].type = 9; }],
  ['retained response option', (s) => { message(s, 'InsertChangesResponse').field[0].options = { deprecated: true }; }],
  ['additional optional output', (s) => { message(s, 'InsertChangesResponse').field.push(field('future', 15, 12)); }],
  ['method options', (s) => { service(s, 'RepositoryMutationService').method[0].options = { idempotencyLevel: 1 }; }],
  ['required review evidence', (s) => { message(s, 'InsertChangesResponse').field[1].label = 2; }],
  ['review field number', (s) => { message(s, 'InsertChangesResponse').field[1].number = 15; }],
  ['review field type', (s) => { message(s, 'InsertChangesResponse').field[1].typeName = '.atomic.NativeReviewApprovalEvidence'; }],
  ['review optional presence', (s) => { delete message(s, 'InsertChangesResponse').field[1].proto3Optional; }],
]) {
  test(`legacy insertion projection rejects changed ${label}`, () => {
    const producer = insertionSchema(true);
    mutate(producer);
    assert.throws(() => baselineInsertionContract(readContract(encode(producer)), insertionReference()));
  });
}

test('a pinned alternate cannot authorize any other legacy response omission', async () => {
  const current = readContract(encode(insertionSchema(true)));
  const producer = insertionSchema(false);
  message(producer, 'InsertChangesResponse').field = [];
  let calls = 0;
  const client = createRuntimeClient({ methods: methodContracts(current),
    alternatives: baselineInsertionContract(current, insertionReference()), load: () => ({
      descriptor: encode(producer), addon: { call: async () => { calls++; return Buffer.alloc(0); } },
    }) });
  await assert.rejects(client.call(insert, request), contractError);
  assert.equal(calls, 0);
});

test('native errors are preserved without fallback, retries, or feature reinterpretation', async () => {
  const failure = Object.assign(new Error('native repository failure'), { code: 'GenericFailure' });
  let calls = 0;
  const client = createRuntimeClient({ methods: methodContracts(readContract(encode(schema()))), alternatives: {}, load: () => ({
    descriptor: encode(schema()), manifest: { version: '0.22.1' },
    addon: { call: async () => { calls++; throw failure; } },
  }) });
  await assert.rejects(client.call(status, request), (error) => error === failure);
  await assert.rejects(client.call(reviewMethod('GetReview'), request), (error) => error === failure);
  assert.equal(calls, 2);
});

test('invalid requests never load a runtime or call native code', async () => {
  const f = fixture();
  await assert.rejects(f.client.call(null, request), TypeError);
  await assert.rejects(f.client.call(status, []), TypeError);
  assert.equal(f.loads, 0);
  assert.equal(f.calls.length, 0);
});

test('unknown methods cannot reach native dispatch', async () => {
  const f = fixture();
  await assert.rejects(f.client.call('/atomic.Unknown/Unknown', request), contractError);
  assert.equal(f.calls.length, 0);
});

test('single-producer generation emits executable method tables and independent baseline provenance', async () => {
  const bytes = encode(insertionSchema(true));
  const reference = insertionReference();
  const generated = await import(`data:text/javascript;base64,${Buffer.from(
    generateContract({ descriptor: bytes }, reference)).toString('base64')}`);
  assert.equal(generated.descriptorSha256, sha256(bytes));
  assert.equal(generated.baselineDescriptorSha256, publishedBaseline.descriptorSha256);
  assert.deepEqual(generated.consumerMethods, methodContracts(readContract(bytes)));
  assert.deepEqual(generated.alternateMethodContracts, { [insert]: [reference.insertionFingerprint] });
  let calls = 0;
  const client = createRuntimeClient({ methods: generated.consumerMethods,
    alternatives: generated.alternateMethodContracts, load: () => ({
      descriptor: encode(insertionSchema(false)),
      addon: { call: async () => { calls++; return Buffer.alloc(0); } },
    }) });
  await client.call(insert, request);
  assert.equal(calls, 1);
});

const prepare = '/atomic.ReviewService/PrepareSourceReview';
function prepareSchema(withAdditions) {
  return { file: [{ name: 'prepare.proto', package: 'atomic', syntax: 'proto3',
    messageType: [
      { name: 'VersionedBytes', field: [field('schema', 1, 9), field('payload', 2, 12)] },
      { name: 'PrepareSourceReviewRequest', field: [field('source_intent', 1, 9),
        ...(withAdditions ? [field('fresh', 5, 8)] : [])] },
      { name: 'PrepareSourceReviewResponse', field: [field('subject', 1, 11, { typeName: '.atomic.VersionedBytes' }),
        ...(withAdditions ? [field('existing_review', 5, 11, { typeName: '.atomic.VersionedBytes', proto3Optional: true, oneofIndex: 0 })] : [])],
        oneofDecl: withAdditions ? [{ name: '_existing_review' }] : [] },
      { name: 'GenericReviewRequest', field: [field('pin', 1, 12)] },
      { name: 'GenericReviewResponse', field: [field('out', 1, 12)] },
    ],
    service: [{ name: 'ReviewService', method: reviews.map((name) => name === 'PrepareSourceReview'
      ? method('PrepareSourceReview', '.atomic.PrepareSourceReviewRequest', '.atomic.PrepareSourceReviewResponse')
      : method(name, '.atomic.GenericReviewRequest', '.atomic.GenericReviewResponse')) }],
  }] };
}
const prepareReference = () => ({ ...publishedPrepareReviewBaseline,
  prepareSourceFingerprint: methodContracts(readContract(encode(prepareSchema(false))))[prepare].fingerprint });

test('legacy source preparation emits exactly the pinned method and passes the complete review gate', async () => {
  const current = readContract(encode(prepareSchema(true)));
  const reference = prepareReference();
  const alternatives = prepareSourceLegacyContract(current, reference);
  assert.deepEqual(alternatives, { [prepare]: [reference.prepareSourceFingerprint] });
  assert.deepEqual(prepareSourceLegacyContract(readContract(encode(prepareSchema(false))), reference), {});
  let calls = 0;
  const client = createRuntimeClient({ methods: methodContracts(current), alternatives, load: () => ({
    descriptor: encode(prepareSchema(false)), manifest: { version: '0.24.0' },
    addon: { call: async () => { calls++; return Buffer.alloc(0); } },
  }) });
  client.requireReviewSupport();
  await client.call(prepare, request);
  assert.equal(calls, 1);
  assert.throws(() => prepareSourceLegacyContract(current, { ...reference, prepareSourceFingerprint: 'f'.repeat(64) }));
  assert.throws(() => prepareSourceLegacyContract(current), 'fixture must not match the production 0.24.0 pin');
});

for (const [label, mutate] of [
  ['fresh field type', (s) => { message(s, 'PrepareSourceReviewRequest').field[1].type = 9; }],
  ['fresh field number', (s) => { message(s, 'PrepareSourceReviewRequest').field[1].number = 6; }],
  ['fresh field optional presence', (s) => { Object.assign(message(s, 'PrepareSourceReviewRequest').field[1], { proto3Optional: true, oneofIndex: 0 }); message(s, 'PrepareSourceReviewRequest').oneofDecl = [{ name: '_fresh' }]; }],
  ['additional request field', (s) => { message(s, 'PrepareSourceReviewRequest').field.push(field('extra', 6, 12)); }],
  ['existing_review field type', (s) => { message(s, 'PrepareSourceReviewResponse').field[1].type = 12; }],
  ['existing_review message type', (s) => { message(s, 'PrepareSourceReviewResponse').field[1].typeName = '.atomic.GenericReviewResponse'; }],
  ['existing_review optional presence', (s) => { delete message(s, 'PrepareSourceReviewResponse').field[1].proto3Optional; }],
  ['non-trailing synthetic oneof', (s) => { message(s, 'PrepareSourceReviewResponse').oneofDecl.push({ name: '_later' }); }],
  ['retained subject field type', (s) => { message(s, 'PrepareSourceReviewResponse').field[0].type = 9; }],
  ['retained source_intent field type', (s) => { message(s, 'PrepareSourceReviewRequest').field[0].type = 12; }],
]) {
  test(`legacy source preparation projection rejects changed ${label}`, () => {
    const producer = prepareSchema(true);
    mutate(producer);
    assert.throws(() => prepareSourceLegacyContract(readContract(encode(producer)), prepareReference()));
  });
}

test('a pinned source preparation alternate cannot authorize another review contract mismatch', async () => {
  const current = readContract(encode(prepareSchema(true)));
  const producer = prepareSchema(false);
  message(producer, 'PrepareSourceReviewResponse').field[0].number = 99; // Renumber retained subject
  let calls = 0;
  const client = createRuntimeClient({ methods: methodContracts(current),
    alternatives: prepareSourceLegacyContract(current, prepareReference()), load: () => ({
      descriptor: encode(producer), manifest: { version: '0.24.0' },
      addon: { call: async () => { calls++; return Buffer.alloc(0); } },
    }) });
  assert.throws(() => client.requireReviewSupport(), (error) => error.code === 'ATOMIC_FEATURE_UNSUPPORTED');
  await assert.rejects(client.call(prepare, request), (error) => error.code === 'ATOMIC_FEATURE_UNSUPPORTED');
  assert.equal(calls, 0);
});
