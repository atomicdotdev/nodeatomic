import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { visitReviewService } from './review-contract.mjs';

// Copied into a fresh consumer directory by release-package.mjs. No source-tree
// imports or builds are permitted here: every SDK byte comes from npm install.
const root = process.cwd();
const installed = join(root, 'node_modules/@atomicdotdev/nodeatomic');
const release = JSON.parse(await readFile(join(root, 'release.json'), 'utf8'));
const provenance = JSON.parse(await readFile(join(installed, 'dist/release-provenance.json'), 'utf8'));
assert.deepEqual(provenance, { schemaVersion: release.schemaVersion, sdk: release.sdk, runtime: release.runtime });
assert.equal(await realpath(join(root, 'dist')), await realpath(join(installed, 'dist')));
const run = (args, env = process.env, cwd = root) => {
  const result = spawnSync(process.execPath, args, { cwd, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `Installed consumer gate failed (${result.signal ?? result.status})`);
};
const withoutRuntime = { ...process.env };
for (const key of Object.keys(withoutRuntime)) {
  if (/^(?:ATOMIC_|LIBATOMIC|PATH$)/i.test(key)) delete withoutRuntime[key];
}
withoutRuntime.PATH = '';
run(['--input-type=module', '-e', `
  import assert from 'node:assert/strict';
  const sdk = await import('@atomicdotdev/nodeatomic');
  for (const name of ['call', 'openRepository', 'AtomicRepository', 'status', 'validateTurnEvent', 'AtomicRuntimeError']) {
    assert.equal(typeof sdk[name], 'function', 'Missing public export ' + name);
  }
  assert.ok(sdk.proto.StatusRequest.encode({}).finish() instanceof Uint8Array);
  await assert.rejects(sdk.call('/atomic.RepositoryQueryService/Status', new Uint8Array()),
    error => error instanceof sdk.AtomicRuntimeError && error.code === 'ATOMIC_RUNTIME_NOT_FOUND');
`], withoutRuntime);

await writeFile(join(root, 'consumer.mts'), `
import { openRepository, AtomicRepository, proto, status, validateTurnEvent,
  type TurnEventBody, type DispatchTurnEventOptions, type DispatchTurnEventResponse,
  type GenerateReviewOptions, type GenerateReviewResponse, type RenderReviewOptions,
  type PrepareSourceReviewOptions, type PrepareSourceReviewResponse,
  type OpenReviewOptions, type GetReviewResponse, type ApproveReviewOptions,
  type ApproveReviewResponse, type InspectReviewsResponse, type CancelReviewJobResponse,
  type FindSourceReviewsOptions, type FindSourceReviewsResponse,
  type ChangeMetadata, type ChangeGraphSummary } from '@atomicdotdev/nodeatomic';
declare const repo: AtomicRepository;
declare const turn: TurnEventBody;
declare const dispatch: DispatchTurnEventOptions;
declare const generate: GenerateReviewOptions;
declare const render: RenderReviewOptions;
declare const prepare: PrepareSourceReviewOptions;
declare const findReviews: FindSourceReviewsOptions;
declare const open: OpenReviewOptions;
declare const approve: ApproveReviewOptions;
validateTurnEvent(turn);
const freshPrepare: PrepareSourceReviewOptions = { fresh: true };
const lifecycle: Promise<DispatchTurnEventResponse> = repo.dispatchTurnEvent(turn, dispatch);
const generated: Promise<GenerateReviewResponse> = repo.generateReview(generate);
const prepared: Promise<PrepareSourceReviewResponse> = repo.prepareSourceReview('disposable-fixture', prepare);
const foundReviews: Promise<FindSourceReviewsResponse> = repo.findSourceReviews('disposable-fixture', findReviews);
const inspection: Promise<InspectReviewsResponse> = repo.inspectReviews();
const approval: Promise<ApproveReviewResponse> = repo.approveReview('disposable-fixture', approve);
const cancellation: Promise<CancelReviewJobResponse> = repo.cancelReviewJob('disposable-fixture', { meta: { requestId: 'disposable-fixture' } });
const detail: Promise<GetReviewResponse> = repo.getReview('disposable-fixture');
void [openRepository('.'), status('.'), proto.StatusRequest.encode({}).finish(), lifecycle,
  generated, prepared, foundReviews, freshPrepare, inspection, approval, cancellation, detail, render, open];
`);
run([join(root, 'node_modules/typescript/bin/tsc'), '--strict', '--module', 'NodeNext',
  '--moduleResolution', 'NodeNext', '--target', 'ES2022', '--noEmit', '--types', 'node', join(root, 'consumer.mts')], withoutRuntime);

// Independently bind native gates to the runtime pins carried inside the SDK.
const directory = process.env.ATOMIC_RUNTIME_DIR;
const manifest = JSON.parse(await readFile(join(directory, 'libatomic-runtime.json'), 'utf8'));
assert.equal(manifest.version, release.runtime.tag.slice(1), 'Selected runtime version differs from the package pin');
assert.equal(manifest.revision, release.runtime.revision, 'Selected runtime revision differs from the package pin');
assert.equal(manifest.descriptorSha256, release.runtime.descriptorSha256, 'Selected runtime descriptor differs from the package pin');
const { loadRuntime } = await import(pathToFileURL(join(installed, 'dist/runtime/loader.mjs')).href);
const runtime = loadRuntime({ env: { ATOMIC_RUNTIME_DIR: directory }, expectedDescriptorSha256: release.runtime.descriptorSha256 });
const require = createRequire(pathToFileURL(join(installed, 'package.json')));
const protobuf = require('protobufjs');
require('protobufjs/ext/descriptor');
visitReviewService(protobuf.Root.fromDescriptor(runtime.descriptor).resolveAll(), () => {});

// SCM, complete tool lifecycle, vault, review generation and pinned approval /
// durable replay run in child test processes with disposable identities/repos.
const tests = process.argv.slice(2);
assert.ok(tests.length > 0 && tests.every((name) => /^[a-z-]+\.test\.mjs$/.test(name)), 'Expected the explicit installed-consumer test selection');
// Fixture installations live under root/tmp; run from its sibling test directory
// so PATH discovery does not mistake them for workspace-controlled executables.
run(['--test', ...tests.map((name) => join(root, 'test', name))], process.env, join(root, 'test'));
