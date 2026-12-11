import assert from 'node:assert/strict';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { proto } from '../dist/index.js';

test('identity preview uses canonical codecs, binds repository, strips routing/credential extras and preserves native errors', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'nodeatomic-sync-identity-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await copyFile(new URL('../dist/repository.js', import.meta.url), join(root, 'repository.js'));
  await writeFile(join(root, 'package.json'), '{"type":"module"}');
  await writeFile(join(root, 'native.js'), `
    export { proto, requireReviewSupport } from ${JSON.stringify(new URL('../dist/native.js', import.meta.url).href)};
    export const requests = [];
    export const state = { response: new Uint8Array(), error: undefined };
    export async function call(method, bytes) {
      requests.push({ method, bytes });
      if (state.error) throw state.error;
      return state.response;
    }
  `);
  const { AtomicRepository } = await import(pathToFileURL(join(root, 'repository.js')).href);
  const { state, requests } = await import(pathToFileURL(join(root, 'native.js')).href);
  const reference = proto.RepositoryRef.create({ repositoryId: Buffer.from('repository'), workspaceId: 'workspace' });
  const client = new AtomicRepository(reference, undefined);
  const options = Object.freeze({ remote: 'origin', identity: 'reviewer', interactiveUser: true, repository: { authority: 'wrong' },
    authHeaders: { Authorization: 'must-not-travel' }, remoteUrl: 'https://wrong.invalid' });
  const expected = { remoteName: 'origin', identityName: 'user', identityType: 'user', source: 'default',
    sourceDetail: '', status: 'available', detail: 'Available locally.', interactiveUser: true,
    fallbackReason: 'server_identity_missing' };
  state.response = proto.PreviewSyncIdentityResponse.encode(expected).finish();
  assert.deepEqual(await client.previewSyncIdentity(options), proto.PreviewSyncIdentityResponse.decode(state.response));
  assert.equal(proto.PreviewSyncIdentityResponse.decode(state.response).fallbackReason, 'server_identity_missing');
  assert.equal(requests[0].method, '/atomic.SyncService/PreviewSyncIdentity');
  const request = proto.PreviewSyncIdentityRequest.decode(requests[0].bytes);
  assert.deepEqual(request.repository, reference);
  assert.equal(request.identity, 'reviewer');
  assert.equal(request.remote, 'origin');
  assert.equal(request.interactiveUser, true);
  assert.ok(!Buffer.from(requests[0].bytes).includes(Buffer.from('must-not-travel')));
  assert.ok(!Buffer.from(requests[0].bytes).includes(Buffer.from('wrong.invalid')));
  await client.previewSyncIdentity();
  const automatic = proto.PreviewSyncIdentityRequest.decode(requests[1].bytes);
  assert.ok(automatic.identity == null);
  assert.equal(automatic.remote, '');
  const failure = new Error('native resolver failed');
  state.error = failure;
  await assert.rejects(client.previewSyncIdentity(), (error) => error === failure);
});
