import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { AtomicRepository, proto } from '../dist/index.js';

const event = () => ({ sessionId: 'unit-session', eventType: 'turn_start', timestamp: { seconds: 1, nanos: 2 } });
const options = { agentId: 'opencode' };
// No runtime is selected: malformed inputs must reject before loading native code.
const repo = new AtomicRepository(proto.RepositoryRef.create({}), undefined);

test('public validateTurnEvent is synchronous, non-mutating and needs no native runtime', () => {
  const env = { ...process.env, PATH: '' };
  for (const key of ['LIBATOMIC_ADDON', 'ATOMIC_RUNTIME_DIR', 'ATOMIC_BIN']) delete env[key];
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    let loads = 0;
    process.dlopen = () => { loads++; throw new Error('preflight must not load native code'); };
    const { validateTurnEvent, proto } = await import(${JSON.stringify(new URL('../dist/index.js', import.meta.url).href)});
    const body = Object.freeze({ sessionId: 'preflight', eventType: 'turn_start',
      timestamp: Object.freeze({ seconds: 1, nanos: 2 }), parentSessionId: 'parent',
      rawJson: Buffer.from(JSON.stringify({ context: true })) });
    const before = proto.TurnEventBody.encode(body).finish();
    assert.equal(validateTurnEvent(body), undefined);
    assert.deepEqual(proto.TurnEventBody.encode(body).finish(), before);
    const invalid = [undefined, null, {}, { ...body, sessionId: '../escape' },
      { ...body, parentSessionId: 'bad/path' }, { ...body, eventType: 'unknown' },
      { ...body, timestamp: undefined }, { ...body, timestamp: { seconds: 253402300800 } },
      { ...body, timestamp: { nanos: -1 } }, { ...body, rawJson: Buffer.from('{') }];
    for (const value of invalid) assert.throws(() => validateTurnEvent(value), TypeError);
    const longTimestamp = proto.TurnEventBody.decode(proto.TurnEventBody.encode({
      timestamp: { seconds: -62135596800, nanos: 999999999 }
    }).finish()).timestamp;
    assert.equal(validateTurnEvent({ ...body, timestamp: longTimestamp }), undefined);
    assert.equal(loads, 0);
  `], { env, encoding: 'utf8', timeout: 10_000 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('dispatch rejects missing or malformed agent/event/session/timestamp/rawJson inputs', async () => {
  for (const invalid of [undefined, null, {}, [], { agentId: null }, { agentId: '' }, { agentId: '  ' }, { agentId: 4 }]) {
    await assert.rejects(repo.dispatchTurnEvent(event(), invalid), TypeError);
  }
  for (const invalid of [undefined, null, [], {}, { ...event(), eventType: '' }, { ...event(), eventType: 'unknown' }]) {
    await assert.rejects(repo.dispatchTurnEvent(invalid, options), TypeError);
  }
  for (const id of [undefined, null, '', ' ', 12, '..', 'a..b', '../escape', 'a/b', 'a\\b', 'a\0b', 'a'.repeat(256), 'é'.repeat(128)]) {
    await assert.rejects(repo.dispatchTurnEvent({ ...event(), sessionId: id }, options), TypeError);
    if (id != null) await assert.rejects(repo.dispatchTurnEvent({ ...event(), parentSessionId: id }, options), TypeError);
  }
  for (const timestamp of [undefined, null, [], 1, 'now', new Date(), { seconds: NaN }, { seconds: Infinity },
    { seconds: 1.5 }, { seconds: '1' }, { seconds: {} }, { seconds: -62135596801 }, { seconds: 253402300800 },
    { nanos: -1 }, { nanos: 1_000_000_000 }, { nanos: 0.5 }, { nanos: '1' }]) {
    await assert.rejects(repo.dispatchTurnEvent({ ...event(), timestamp }, options), TypeError);
  }
  for (const rawJson of [{}, [], '{}', 4, new Uint8Array(), Buffer.from('{'), Buffer.from([0xff]), Buffer.from('undefined')]) {
    await assert.rejects(repo.dispatchTurnEvent({ ...event(), rawJson }, options), TypeError);
  }
  await assert.rejects(repo.dispatchTurnEvent({ ...event(), prompt: 12 }, options), TypeError);
  await assert.rejects(repo.dispatchTurnEvent(event(), { ...options, agentIdentity: 12 }), TypeError);
  await assert.rejects(repo.dispatchTurnEvent(event(), { ...options, meta: { requestId: 12 } }), TypeError);
});

test('dispatch forwards canonical fields and explicit repository without mutating caller objects', async (t) => {
  // Exercise the built wrapper with only its native boundary substituted. No
  // production test seam, subprocess operation, RPC or native runtime is used.
  const root = await mkdtemp(join(tmpdir(), 'nodeatomic-dispatch-unit-'));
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
  const { requests, state } = await import(pathToFileURL(join(root, 'native.js')).href);
  const reference = proto.RepositoryRef.create({ authority: 'local', repositoryId: Buffer.from('explicit-repository'), workspaceId: 'workspace' });
  const client = new MockRepository(reference, undefined);
  const requestOptions = { ...options, agentDisplayName: 'OpenCode', agentIdentity: 'did:key:caller',
    meta: { requestId: 'request-123' }, repository: { authority: 'wrong' }, event: { sessionId: 'wrong' } };
  const body = { ...event(), parentSessionId: 'parent', prompt: 'Implement work', toolName: 'write', toolUseId: 'tool-123',
    rawJson: Buffer.from('{"context":true}') };
  const expected = { sessionId: body.sessionId, recorded: true, changeHash: { value: new Uint8Array(32).fill(7) },
    view: 'session-view', files: ['src/work.ts'], warnings: ['native warning'], meta: { requestId: 'request-123' } };
  state.response = proto.DispatchTurnEventResponse.encode(expected).finish();
  const result = await client.dispatchTurnEvent(body, requestOptions);
  assert.ok(result instanceof proto.DispatchTurnEventResponse);
  assert.deepEqual(result, proto.DispatchTurnEventResponse.decode(state.response));
  assert.equal(requests[0].method, '/atomic.ProvenanceService/DispatchTurnEvent');
  const sent = proto.DispatchTurnEventRequest.decode(requests[0].bytes);
  assert.deepEqual(sent.repository, reference);
  assert.deepEqual(sent.event, proto.TurnEventBody.decode(proto.TurnEventBody.encode(body).finish()));
  assert.equal(sent.agentId, 'opencode');
  assert.equal(sent.agentDisplayName, 'OpenCode');
  assert.equal(sent.agentIdentity, 'did:key:caller');
  assert.equal(sent.meta.requestId, 'request-123');
  assert.equal(requestOptions.repository.authority, 'wrong');
  assert.equal(requestOptions.event.sessionId, 'wrong');
  assert.equal(body.timestamp.nanos, 2);
  const failure = new Error('native dispatch failure');
  failure.code = 'native-code';
  state.error = failure;
  await assert.rejects(client.dispatchTurnEvent(body, options), (error) => error === failure);
  state.error = undefined;
  state.response = proto.DispatchTurnEventResponse.encode({ sessionId: body.sessionId, warnings: ['no record'] }).finish();
  for (const eventType of ['session_start', 'turn_start', 'pre_tool_use', 'post_tool_use', 'turn_end', 'session_end']) {
    const response = await client.dispatchTurnEvent({ ...event(), eventType, timestamp: {}, rawJson: Buffer.from('null') }, options);
    assert.equal(response.recorded, false);
    assert.ok(response.changeHash == null);
    assert.ok(response.view == null);
    assert.deepEqual(response.warnings, ['no record']);
  }
  for (const seconds of [-62135596800, 253402300799]) {
    const timestamp = proto.TurnEventBody.decode(proto.TurnEventBody.encode({ timestamp: { seconds, nanos: 999999999 } }).finish()).timestamp;
    await client.dispatchTurnEvent({ ...event(), timestamp }, options);
  }
});

test('public dispatch types require agentId and exclude repository/event options', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'nodeatomic-dispatch-types-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, 'consumer.mts');
  await writeFile(source, `
    import { AtomicRepository, proto, validateTurnEvent, type DispatchTurnEventOptions, type TurnEventBody,
      type DispatchTurnEventResponse } from ${JSON.stringify(fileURLToPath(new URL('../dist/index.js', import.meta.url)))};
    declare const repo: AtomicRepository;
    const event: TurnEventBody = { sessionId: 'session', eventType: 'turn_start', timestamp: { seconds: 1 } };
    const options: DispatchTurnEventOptions = { agentId: 'opencode', agentDisplayName: 'OpenCode',
      agentIdentity: 'did:key:caller', meta: { requestId: 'request' } };
    const response: Promise<DispatchTurnEventResponse> = repo.dispatchTurnEvent(event, options);
    const canonical = proto.TurnEventBody.create(event);
    const validator: (event: TurnEventBody) => void = validateTurnEvent;
    const validated: void = validator(event);
    // @ts-expect-error options are required
    repo.dispatchTurnEvent(event);
    // @ts-expect-error agentId is required
    repo.dispatchTurnEvent(event, {});
    // @ts-expect-error agentId cannot be null
    repo.dispatchTurnEvent(event, { agentId: null });
    // @ts-expect-error repository is owned by the client
    repo.dispatchTurnEvent(event, { agentId: 'opencode', repository: {} });
    // @ts-expect-error event is a separate argument
    repo.dispatchTurnEvent(event, { agentId: 'opencode', event });
  `);
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url)),
    '--strict', '--module', 'NodeNext', '--target', 'ES2022', '--noEmit', '--skipLibCheck', source], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
