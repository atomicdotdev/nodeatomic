import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import descriptor from 'protobufjs/ext/descriptor/index.js';
import { methodContracts, readContract } from '../ts/runtime/contract.mjs';

test('compatible review capability check loads metadata without RPC and unknown methods never dispatch', async (t) => {
  const methods = ['GenerateReview', 'RenderReview', 'PrepareSourceReview', 'GetReview',
    'InspectReviews', 'OpenReview', 'ApproveReview', 'CancelReviewJob'];
  const method = (name) => ({ name, inputType: '.atomic.Request', outputType: '.atomic.Response' });
  const bytes = descriptor.FileDescriptorSet.encode(descriptor.FileDescriptorSet.fromObject({ file: [{
    name: 'capability.proto', package: 'atomic', syntax: 'proto3',
    messageType: [{ name: 'Request' }, { name: 'Response' }],
    service: [
      { name: 'ReviewService', method: methods.map(method) },
      { name: 'SyncService', method: [method('PreviewSyncIdentity')] },
    ],
  }] })).finish();
  const consumerMethods = methodContracts(readContract(bytes));
  const root = await mkdtemp(join(tmpdir(), 'nodeatomic-local-capability-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'generated'));
  await mkdir(join(root, 'runtime'));
  await writeFile(join(root, 'package.json'), '{"type":"module"}');
  await copyFile(new URL('../dist/native.js', import.meta.url), join(root, 'native.js'));
  await writeFile(join(root, 'generated/proto.cjs'), `module.exports = require(${JSON.stringify(new URL('../dist/generated/proto.cjs', import.meta.url).pathname)});`);
  await writeFile(join(root, 'generated/runtime-contract.js'), `
    export const consumerMethods = ${JSON.stringify(consumerMethods)};
    export const alternateMethodContracts = {};
  `);
  await copyFile(new URL('../dist/runtime/compatibility.mjs', import.meta.url), join(root, 'runtime/compatibility.mjs'));
  await writeFile(join(root, 'runtime/contract.mjs'), `export * from ${JSON.stringify(new URL('../dist/runtime/contract.mjs', import.meta.url).href)};`);
  await writeFile(join(root, 'runtime/loader.mjs'), `
    export class AtomicRuntimeError extends Error { constructor(code, message) { super(message); this.code = code; } }
    export const state = { loads: [], calls: [] };
    export function loadRuntime() {
      state.loads.push(true);
      return { descriptor: Uint8Array.from(${JSON.stringify(Array.from(bytes))}),
        addon: { call(method, bytes) { state.calls.push({method, bytes}); return bytes; } } };
    }
  `);
  const client = await import(pathToFileURL(join(root, 'native.js')).href);
  const { state } = await import(pathToFileURL(join(root, 'runtime/loader.mjs')).href);
  assert.equal(state.loads.length, 0, 'import must not load the runtime');
  client.requireReviewSupport();
  client.requireReviewSupport();
  assert.equal(state.loads.length, 1);
  assert.equal(state.calls.length, 0, 'capability check must not issue a service request');
  await assert.rejects(client.call('/atomic.Unknown/Unknown', new Uint8Array()), (error) => error.code === 'ATOMIC_RUNTIME_CONTRACT');
  assert.equal(state.calls.length, 0);
  await client.call('/atomic.SyncService/PreviewSyncIdentity', new Uint8Array([1]));
  assert.equal(state.calls.length, 1);
  assert.equal(state.calls[0].method, '/atomic.SyncService/PreviewSyncIdentity');
});
