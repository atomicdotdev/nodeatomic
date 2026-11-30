import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { AtomicRepository, call, openRepository, proto } from '../dist/index.js';

const atomic = process.env.ATOMIC_BIN ?? 'atomic';
const fixtureEnv = { ...process.env, ATOMIC_SERVICE: 'local', ATOMIC_RPC: '0' };
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'nodeatomic-dispatch-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  // CLI only initializes the fixture; lifecycle operations use the native API.
  execFileSync(atomic, ['init', '--no-vault', '--view', 'test', '.'], { cwd: root, env: fixtureEnv, encoding: 'utf8' });
  return { root, repo: await openRepository(root) };
}

const options = { agentId: 'opencode', agentDisplayName: 'OpenCode' };
function event(sessionId, eventType, fields = {}) {
  const now = Date.now();
  return { sessionId, eventType, timestamp: { seconds: Math.floor(now / 1000), nanos: (now % 1000) * 1_000_000 }, ...fields };
}

process.env.ATOMIC_SERVICE = 'reactor';
process.env.ATOMIC_DAEMON_SOCKET = '/nonexistent/nodeatomic-dispatch.sock';

test('native lifecycle records a tool edit with provenance and retains the session view for review', async (t) => {
  const { root, repo } = await fixture(t);
  // Resolving a second repository must not redirect the first reference.
  const other = await fixture(t);
  const otherBefore = await other.repo.log();
  const sessionId = 'node-lifecycle';
  const started = await repo.dispatchTurnEvent(event(sessionId, 'session_start', {
    rawJson: Buffer.from(JSON.stringify({ model: 'fixture-model', provider: 'openai' })),
  }), { ...options, meta: { requestId: 'node-session-start' }, repository: other.repo.reference });
  assert.equal(started.sessionId, sessionId);
  assert.equal(started.recorded, false);
  assert.equal(started.meta?.requestId, 'node-session-start');
  const view = (await repo.status()).view;
  assert.notEqual(view, 'test');
  assert.ok((await repo.views.list()).views.some((item) => item.name === view && item.current));
  assert.equal((await other.repo.status()).view, 'test');
  const turn = await repo.dispatchTurnEvent(event(sessionId, 'turn_start', { prompt: 'Implement native lifecycle fixture' }), options);
  assert.equal(turn.sessionId, sessionId);
  const duplicate = await repo.dispatchTurnEvent(event(sessionId, 'session_start'), options);
  assert.ok(duplicate.warnings.some((warning) => /already active|concurrent session/i.test(warning)), JSON.stringify(duplicate));
  assert.equal(duplicate.recorded, false);
  const file = join(root, 'turn.txt');
  const toolFields = { toolName: 'Write', toolUseId: 'write-fixture',
    rawJson: Buffer.from(JSON.stringify({ tool_input: { file_path: file, content: 'native lifecycle\n' },
      tool_response: { success: true } })) };
  const pre = await repo.dispatchTurnEvent(event(sessionId, 'pre_tool_use', toolFields), options);
  assert.equal(pre.recorded, false);
  await writeFile(file, 'native lifecycle\n');
  const post = await repo.dispatchTurnEvent(event(sessionId, 'post_tool_use', toolFields), options);
  assert.equal(post.recorded, false);
  const recorded = await repo.dispatchTurnEvent(event(sessionId, 'turn_end'), options);
  assert.equal(recorded.sessionId, sessionId);
  assert.equal(recorded.recorded, true, JSON.stringify(recorded));
  assert.equal(recorded.changeHash?.value?.length, 32);
  assert.equal(recorded.view, view);
  assert.ok(recorded.files.includes('turn.txt'), JSON.stringify(recorded.files));
  assert.ok(Array.isArray(recorded.warnings));
  const detail = await repo.change({ hash: recorded.changeHash.value }, { includes: { metadata: true } });
  assert.deepEqual(Buffer.from(detail.change.hash.value), Buffer.from(recorded.changeHash.value));
  assert.ok(detail.changeBundle?.payload?.length > 0);
  assert.ok(detail.metadata?.affectedPaths.includes('turn.txt'));
  assert.equal(Buffer.from((await repo.recordedFile('turn.txt')).content).toString(), 'native lifecycle\n');
  const history = await repo.log({ view });
  assert.ok(history.entries.some((entry) => Buffer.from(entry.hash.value).equals(Buffer.from(recorded.changeHash.value))));
  // CLI is permitted only as an independent history/provenance comparison.
  const bits = Array.from(recorded.changeHash.value, (byte) => byte.toString(2).padStart(8, '0')).join('');
  const hash = bits.match(/.{1,5}/g).map((group) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(group.padEnd(5, '0'), 2)]).join('');
  const provenance = execFileSync(atomic, ['provenance', 'trace', hash], { cwd: root,
    env: { ...fixtureEnv, NO_COLOR: '1', CLICOLOR: '0' }, encoding: 'utf8' }).replace(/\x1b\[[0-9;]*m/g, '');
  assert.match(provenance, /provenance|activity|turn/i);
  // The public PROV projection deliberately omits prompt/tool payloads. Verify
  // the stored activity's session, agent and generated change identities.
  assert.ok(provenance.includes(`urn:atomic:activity:${sessionId}#${hash}`), provenance);
  assert.ok(provenance.includes(`generated urn:atomic:change:${hash}`), provenance);
  assert.match(provenance, /agent urn:atomic:agent:opencode/);
  const ended = await repo.dispatchTurnEvent(event(sessionId, 'session_end'), options);
  assert.equal(ended.sessionId, sessionId);
  assert.equal(ended.recorded, false);
  assert.equal((await repo.status()).view, view);
  assert.deepEqual((await other.repo.log()).entries, otherBefore.entries);
});

test('native dispatch errors are preserved for unknown agents and explicit invalid references', async (t) => {
  const { repo } = await fixture(t);
  const body = event('native-error', 'session_start');
  const invalidOptions = { agentId: 'nodeatomic-unregistered-agent' };
  const nativeError = await call('/atomic.ProvenanceService/DispatchTurnEvent',
    proto.DispatchTurnEventRequest.encode({ ...invalidOptions, event: body, repository: repo.reference }).finish())
    .then(() => assert.fail('unknown agent unexpectedly succeeded'), (error) => error);
  assert.match(nativeError.message, /agent/i);
  await assert.rejects(repo.dispatchTurnEvent(body, invalidOptions), (error) => {
    assert.equal(error.message, nativeError.message);
    assert.equal(error.code, nativeError.code);
    return true;
  });
  const invalid = new AtomicRepository(proto.RepositoryRef.create({ authority: 'local', repositoryId: new Uint8Array(32).fill(255) }), undefined);
  await assert.rejects(invalid.dispatchTurnEvent(body, options), (error) => {
    assert.ok(!(error instanceof TypeError));
    assert.match(error.message, /repository|reference|registered|authority/i);
    return true;
  });
});
