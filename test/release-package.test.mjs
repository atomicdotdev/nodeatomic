import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { inspectTarball, sha256, verifyArtifact } from '../scripts/release-package.mjs';

const runtime = () => ({
  repository: 'atomicdotdev/atomic', tag: 'v1.2.3', revision: 'a'.repeat(40),
  checksumsSha256: 'b'.repeat(64), descriptorSha256: 'c'.repeat(64),
});
const provenance = () => ({
  schemaVersion: 1, sdk: { name: '@atomicdotdev/nodeatomic', version: '0.1.0', revision: 'd'.repeat(40) },
  runtime: runtime(),
});
const metadata = () => ({
  name: '@atomicdotdev/nodeatomic', version: '0.1.0', type: 'module', license: 'MIT OR Apache-2.0',
  exports: { '.': { types: './dist/index.d.ts', import: './dist/index.js' } },
});
function inventory() {
  const files = new Map([
    ['package.json', JSON.stringify(metadata())], ['README.md', '# Installed SDK\n'],
    ['LICENSE-MIT', 'Permission is hereby granted, free of charge'],
    ['LICENSE-APACHE', 'Apache License\nVersion 2.0'],
    ['docs/runtime-rollout.md', 'The native runtime is installed separately.'],
    ['dist/release-provenance.json', JSON.stringify(provenance())],
  ]);
  for (const name of ['index', 'native', 'repository', 'knowledge']) {
    files.set(`dist/${name}.js`, 'export {};\n');
    files.set(`dist/${name}.d.ts`, 'export {};\n');
  }
  for (const name of ['loader', 'contract', 'compatibility']) {
    files.set(`dist/runtime/${name}.mjs`, 'export {};\n');
    files.set(`dist/runtime/${name}.d.mts`, 'export {};\n');
  }
  files.set('dist/generated/proto.cjs', 'module.exports = {};\n');
  files.set('dist/generated/proto.d.cts', 'export {};\n');
  files.set('dist/generated/runtime-contract.js', 'export {};\n');
  files.set('dist/generated/runtime-contract.d.ts', 'export {};\n');
  return files;
}
function tar(entries) {
  const blocks = [];
  for (const { name, content = '', type = '0', link = '', mode = 0o644 } of entries) {
    const bytes = Buffer.from(content);
    const header = Buffer.alloc(512);
    const number = (offset, length, value) => header.write(`${value.toString(8).padStart(length - 1, '0')}\0`, offset, length, 'ascii');
    header.write(name, 0, 100, 'utf8');
    number(100, 8, mode);
    number(108, 8, 0);
    number(116, 8, 0);
    number(124, 12, bytes.length);
    number(136, 12, 0);
    header.fill(32, 148, 156);
    header.write(type, 156, 1, 'ascii');
    header.write(link, 157, 100, 'utf8');
    header.write('ustar\0', 257, 6, 'ascii');
    header.write('00', 263, 2, 'ascii');
    const sum = header.reduce((total, byte) => total + byte, 0);
    header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii');
    blocks.push(header, bytes, Buffer.alloc((512 - bytes.length % 512) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks));
}
function archive(files = inventory(), extras = []) {
  return tar([...files].map(([path, content]) => ({ name: `package/${path}`, content })).concat(extras));
}
async function artifact(t, files = inventory(), release = provenance(), extras = []) {
  const directory = await mkdtemp(join(tmpdir(), 'nodeatomic-package-boundary-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const bytes = archive(files, extras);
  const hash = sha256(bytes);
  await writeFile(join(directory, 'nodeatomic.tgz'), bytes);
  await writeFile(join(directory, 'release.json'), JSON.stringify({ ...release, tarball: { file: 'nodeatomic.tgz', sha256: hash } }));
  return { directory, hash, bytes };
}

test('independently authenticated JavaScript-only inventory carries SDK and exact runtime provenance', async (t) => {
  const { directory, hash } = await artifact(t);
  const result = await verifyArtifact(directory, hash);
  assert.equal(result.sdk.name, '@atomicdotdev/nodeatomic');
  assert.equal(result.sdk.version, '0.1.0');
  assert.deepEqual(result.runtime, runtime());
  assert.deepEqual([...inspectTarball(result.bytes).keys()].sort(), [...inventory().keys()].sort());
});

test('an adjacent manifest cannot authenticate its own tarball or replace the independent hash', async (t) => {
  const { directory, hash } = await artifact(t);
  await assert.rejects(verifyArtifact(directory), /independent build-job SHA256/);
  await assert.rejects(verifyArtifact(directory, 'A'.repeat(64)), /independent build-job SHA256/);
  const changed = inventory();
  changed.set('dist/index.js', 'export const tampered = true;\n');
  const bytes = archive(changed);
  await writeFile(join(directory, 'nodeatomic.tgz'), bytes);
  await writeFile(join(directory, 'release.json'), JSON.stringify({ ...provenance(), tarball: { file: 'nodeatomic.tgz', sha256: sha256(bytes) } }));
  await assert.rejects(verifyArtifact(directory, hash), /independent build-job output/);
});

test('external provenance cannot silently change pinned source or runtime identity', async (t) => {
  const { directory, hash } = await artifact(t);
  const path = join(directory, 'release.json');
  const release = JSON.parse(await readFile(path, 'utf8'));
  release.runtime.revision = 'e'.repeat(40);
  await writeFile(path, JSON.stringify(release));
  await assert.rejects(verifyArtifact(directory, hash), /External and embedded provenance differ/);
});

test('package identity, version and lifecycle-install hooks are checked inside the actual tarball', async (t) => {
  for (const change of [
    { name: 'nodeatomic' }, { version: '9.9.9' }, { private: true },
    { exports: { '.': { import: './dist/index.js' } } },
    { bin: { atomic: './dist/index.js' } }, { gypfile: true },
    { scripts: { preinstall: 'node malicious.js' } }, { scripts: { install: '' } },
    { scripts: { postinstall: 'download-native-runtime' } }, { scripts: { prepare: 'build-native' } },
  ]) {
    const files = inventory();
    files.set('package.json', JSON.stringify({ ...metadata(), ...change }));
    const { directory, hash } = await artifact(t, files);
    await assert.rejects(verifyArtifact(directory, hash));
  }
});

test('embedded SDK identity, source revision and runtime pins are validated even with matching manifest', async (t) => {
  for (const change of [
    { sdk: { ...provenance().sdk, name: '@untrusted/nodeatomic' } },
    { sdk: { ...provenance().sdk, version: '0.1' } },
    { sdk: { ...provenance().sdk, revision: 'release' } },
    { runtime: { ...runtime(), tag: 'latest' } }, { schemaVersion: 2 },
  ]) {
    const release = { ...provenance(), ...change };
    const files = inventory();
    files.set('dist/release-provenance.json', JSON.stringify(release));
    const { directory, hash } = await artifact(t, files, release);
    await assert.rejects(verifyArtifact(directory, hash));
  }
});

test('native artifacts, runtime metadata, credentials and source/test trees cannot leak into npm', () => {
  for (const path of [
    'libatomic.so', 'dist/libatomic.dylib', 'dist/atomic.exe', 'dist/libatomic.node',
    'dist/libatomic-runtime.json', 'dist/generated/descriptor.pb',
    '.vault/identity.json', '.git/config', 'test/native.test.mjs', 'ts/index.ts',
    'dist/index.ts', 'dist/index.js.map', 'node_modules/protobufjs/index.js',
  ]) assert.throws(() => inspectTarball(archive(inventory(), [{ name: `package/${path}`, content: 'must not ship' }])));
  const binary = inventory();
  binary.set('dist/index.js', Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0]));
  assert.throws(() => inspectTarball(archive(binary)), /binary package file/);
});

test('all compiled public declarations/codecs/runtime matcher and both license texts are mandatory', async (t) => {
  for (const path of inventory().keys()) {
    const files = inventory();
    files.delete(path);
    assert.throws(() => inspectTarball(archive(files)), /Missing public package file/);
  }
  const files = inventory();
  files.set('LICENSE-APACHE', 'Not an Apache license');
  const { directory, hash } = await artifact(t, files);
  await assert.rejects(verifyArtifact(directory, hash));
});

test('traversal, case collisions, duplicate files, links and tar metadata overrides are rejected', () => {
  for (const extra of [
    { name: 'package/../escape', content: 'x' }, { name: '/package/dist/escape.js', content: 'x' },
    { name: 'package\\dist\\escape.js', content: 'x' },
    { name: 'package/README.md', content: 'duplicate' }, { name: 'package/readme.md', content: 'case collision' },
    { name: 'package/dist/index.js', type: '2', link: '/etc/passwd' },
    { name: 'package/dist/linked.js', type: '1', link: 'package/README.md' },
    { name: 'package/dist/device.js', type: '3' }, { name: 'package/pax', type: 'x', content: 'path=../../escape' },
    { name: 'package/longname', type: 'L', content: '../../escape' },
    { name: 'package/rogue/', type: '5' },
  ]) assert.throws(() => inspectTarball(archive(inventory(), [extra])));
});

test('malformed checksums, truncated streams, executable modes and appended archives are rejected', () => {
  const good = archive();
  assert.throws(() => inspectTarball(good.subarray(0, good.length - 4)));
  assert.throws(() => inspectTarball(Buffer.concat([good, good])));
  const entries = [...inventory()].map(([path, content]) => ({ name: `package/${path}`, content }));
  entries[0].mode = 0o755;
  assert.throws(() => inspectTarball(tar(entries)), /Executable or privileged/);
  // A malformed header must not reach inventory validation/extraction.
  const invalidHeader = Buffer.alloc(1536);
  invalidHeader.write('package/package.json');
  assert.throws(() => inspectTarball(gzipSync(invalidHeader)), /Invalid tar numeric field/);
});
