import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import {
  checksumForArchive, downloadFile, downloadPinnedFile, extractArchive,
  inspectArchive, installReleaseRuntime, main, selectRuntimeArchive,
  validateReviewDescriptor, validateRuntimeFiles, validateRuntimeLock,
} from '../scripts/release-runtime.mjs';
import { requiredReviewMethods } from '../scripts/review-contract.mjs';

const require = createRequire(import.meta.url);
const protobuf = require('protobufjs');
const descriptor = require('protobufjs/ext/descriptor');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const pins = {
  repository: 'atomicdotdev/atomic', tag: 'v1.2.3', revision: 'a'.repeat(40),
  checksumsSha256: 'b'.repeat(64), descriptorSha256: 'c'.repeat(64),
};
const linux = selectRuntimeArchive({ platform: 'linux', arch: 'x64', libc: 'glibc', nodeApiVersion: 8 });

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'nodeatomic-release-runtime-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

// Minimal ustar fixture writer, not a production archive reader/extractor. This
// lets tests represent malicious paths without a host-specific tar transform.
function archive(t, entries) {
  const chunks = [];
  for (const { name, type = '0', contents = '', link = '', mode = 0o755 } of entries) {
    const bytes = Buffer.from(contents);
    const header = Buffer.alloc(512);
    const text = (offset, size, value) => header.write(value, offset, size, 'ascii');
    const octal = (offset, size, value) => text(offset, size, `${value.toString(8).padStart(size - 1, '0')}\0`);
    text(0, 100, name);
    octal(100, 8, mode);
    octal(108, 8, 0);
    octal(116, 8, 0);
    octal(124, 12, bytes.length);
    octal(136, 12, 0);
    header.fill(0x20, 148, 156);
    text(156, 1, type);
    text(157, 100, link);
    text(257, 6, 'ustar\0');
    text(263, 2, '00');
    const checksum = header.reduce((sum, byte) => sum + byte, 0);
    text(148, 8, `${checksum.toString(8).padStart(6, '0')}\0 `);
    chunks.push(header, bytes, Buffer.alloc((512 - bytes.length % 512) % 512));
  }
  chunks.push(Buffer.alloc(1024));
  const path = join(fixture(t), 'release.tar.gz');
  writeFileSync(path, gzipSync(Buffer.concat(chunks)));
  return path;
}

function canonicalEntries(prefix = '') {
  return [
    { name: `${prefix}atomic`, contents: 'not an executable used by a test' },
    { name: `${prefix}libatomic.so`, contents: 'not a native library' },
    { name: `${prefix}libatomic-runtime.json`, contents: '{}' },
  ];
}

function manifestFixture(t) {
  const directory = fixture(t);
  writeFileSync(join(directory, linux.cli), 'never executed');
  chmodSync(join(directory, linux.cli), 0o755);
  writeFileSync(join(directory, linux.library), 'never loaded');
  const manifest = {
    schemaVersion: 1, version: '1.2.3', revision: pins.revision,
    platform: linux.platform, arch: linux.arch, target: linux.target,
    library: linux.library, nodeApiVersion: 8,
    librarySha256: hash('never loaded'), descriptorSha256: pins.descriptorSha256,
  };
  const path = join(directory, 'libatomic-runtime.json');
  const save = () => writeFileSync(path, JSON.stringify(manifest));
  save();
  return { directory, manifest, save };
}

function reviewDescriptor(methods) {
  const root = new protobuf.Root();
  const ns = root.define('atomic');
  ns.add(new protobuf.Type('Request'));
  ns.add(new protobuf.Type('Response'));
  const service = new protobuf.Service('ReviewService');
  ns.add(service);
  for (const name of methods) service.add(new protobuf.Method(name, 'rpc', 'Request', 'Response'));
  root.resolveAll();
  return Buffer.from(descriptor.FileDescriptorSet.encode(root.toDescriptor('proto3')).finish());
}

test('requires complete immutable pins and canonical repository', () => {
  assert.deepEqual(validateRuntimeLock(pins), pins);
  assert.deepEqual(validateRuntimeLock({ ...pins, tag: 'v1.2.3-rc.1+build.7' }).tag, 'v1.2.3-rc.1+build.7');
  for (const invalid of [
    undefined, null, [], {},
    { ...pins, repository: 'other/atomic' }, { ...pins, repository: 'atomicdotdev/atomic/../other' },
    { ...pins, tag: 'latest' }, { ...pins, tag: 'release' }, { ...pins, tag: 'v01.2.3' },
    { ...pins, tag: 'v1.2.3-01' }, { ...pins, tag: 'v1.2.3/' },
    { ...pins, revision: 'A'.repeat(40) }, { ...pins, revision: 'a'.repeat(39) },
    { ...pins, checksumsSha256: 'latest' }, { ...pins, descriptorSha256: 'C'.repeat(64) },
    { ...pins, tag: 'v1.2.3\n' }, { ...pins, tag: 'v1.2.3\r\n' },
    { ...pins, tag: 'v1.2.3-rc.α' }, { ...pins, revision: `${'a'.repeat(40)}\n` },
    { ...pins, checksumsSha256: `${'b'.repeat(64)}\n` },
    { ...pins, descriptorSha256: `${'c'.repeat(64)}\r\n` },
    { ...pins, fallback: true },
  ]) assert.throws(() => validateRuntimeLock(invalid), /Runtime lock/);
  for (const field of Object.keys(pins)) {
    const incomplete = { ...pins };
    delete incomplete[field];
    assert.throws(() => validateRuntimeLock(incomplete), /Runtime lock/);
  }
});

test('selects only the exact supported host archive', () => {
  assert.equal(selectRuntimeArchive({ platform: 'darwin', arch: 'arm64' }).archive, 'atomic-aarch64-apple-darwin.tar.gz');
  assert.equal(linux.archive, 'atomic-x86_64-unknown-linux-gnu.tar.gz');
  const windows = selectRuntimeArchive({ platform: 'win32', arch: 'x64' });
  assert.equal(windows.archive, 'atomic-x86_64-pc-windows-msvc.zip');
  assert.equal(windows.cli, 'atomic.exe');
  for (const host of [
    { platform: 'linux', arch: 'x64', libc: 'musl' }, { platform: 'linux', arch: 'x64' },
    { platform: 'linux', arch: 'arm64', libc: 'glibc' }, { platform: 'darwin', arch: 'x64' },
    { platform: 'win32', arch: 'arm64' },
  ]) assert.throws(() => selectRuntimeArchive(host), /Unsupported/);
});

test('authenticates checksum bytes and accepts the producer ./ checksum prefix', () => {
  for (const prefix of ['', './']) {
    const bytes = Buffer.from(`${'d'.repeat(64)}  ${prefix}${linux.archive}\n${'e'.repeat(64)} *atomic-aarch64-apple-darwin.tar.gz\n`);
    assert.equal(checksumForArchive(bytes, hash(bytes), linux.archive), 'd'.repeat(64));
    assert.throws(() => checksumForArchive(Buffer.concat([bytes, Buffer.from('\n')]), hash(bytes), linux.archive), /SHA-256 mismatch/);
    assert.throws(() => checksumForArchive(bytes, 'not-pinned', linux.archive), /SHA-256 mismatch/);
  }
});

test('rejects missing, ambiguous, malformed, and unsafe checksum rows', () => {
  for (const body of [
    `${'d'.repeat(64)}  atomic-other.tar.gz\n`,
    `${'d'.repeat(64)}  ${linux.archive}\n${'d'.repeat(64)}  ./${linux.archive}\n`,
    `${'d'.repeat(64)}  ${linux.archive}\n${'e'.repeat(64)}  ${linux.archive}\n`,
    `not-a-checksum  ${linux.archive}\n`,
    `${'d'.repeat(64)}  ../${linux.archive}\n`,
    `${'d'.repeat(64)}  /${linux.archive}\n`,
    `${'d'.repeat(64)}  .//${linux.archive}\n`,
    `${'d'.repeat(64)}  subdir/${linux.archive}\n`,
  ]) {
    const bytes = Buffer.from(body);
    assert.throws(() => checksumForArchive(bytes, hash(bytes), linux.archive), /checksum row|exactly one/);
  }
});

test('extracts only the canonical three root regular files, with optional ./ root marker', (t) => {
  for (const prefix of ['', './']) {
    const entries = canonicalEntries(prefix);
    if (prefix) entries.unshift({ name: './', type: '5', mode: 0o755 });
    entries.push({ name: `${prefix}README.md`, contents: 'not extracted' }, { name: `${prefix}LICENSE`, contents: 'not extracted' });
    const path = archive(t, entries);
    assert.deepEqual(inspectArchive(path, linux), canonicalEntries(prefix).map((entry) => entry.name));
    const output = join(fixture(t), 'empty output with spaces');
    mkdirSync(output);
    extractArchive(path, output, linux);
    assert.deepEqual(readdirSync(output).sort(), ['atomic', 'libatomic-runtime.json', 'libatomic.so']);
    assert.equal(readFileSync(join(output, 'atomic'), 'utf8'), entries.find((entry) => entry.name === `${prefix}atomic`).contents);
  }
});

test('rejects traversal, absolute, Windows, control-character, and nested archive paths before extraction', (t) => {
  for (const name of ['../escape', '/escape', '././atomic', './/atomic', 'nested/file', 'C:escape', 'C:\\escape', '..\\escape', 'bad\nname', 'bad\rname', '--checkpoint-action']) {
    const path = archive(t, [...canonicalEntries(), { name, contents: 'unsafe' }]);
    const output = join(fixture(t), 'output');
    mkdirSync(output);
    assert.throws(() => extractArchive(path, output, linux), /archive|tar command/);
    assert.deepEqual(readdirSync(output), []);
  }
});

test('rejects links, special files, nested directories, and duplicate names, including unused entries', (t) => {
  for (const entry of [
    { name: 'unused-link', type: '2', link: '/tmp/outside' },
    { name: 'unused-hardlink', type: '1', link: 'atomic' },
    { name: 'unused-pipe', type: '6' },
    { name: 'nested/', type: '5' },
    { name: 'atomic', contents: 'second copy' },
    { name: './atomic', contents: 'second spelling' },
    { name: 'ATOMIC', contents: 'case-fold alias' },
    { name: './', type: '2', link: '/tmp/outside' },
  ]) assert.throws(() => inspectArchive(archive(t, [...canonicalEntries(), entry]), linux), /archive|tar command/);
  assert.throws(() => inspectArchive(archive(t, canonicalEntries().slice(1)), linux), /missing canonical atomic/);
});

test('will not extract into nonempty directories or follow output symlinks', { skip: process.platform === 'win32' }, (t) => {
  const path = archive(t, canonicalEntries());
  const parent = fixture(t);
  const output = join(parent, 'existing');
  mkdirSync(output);
  writeFileSync(join(output, 'keep'), 'unchanged');
  assert.throws(() => extractArchive(path, output, linux), /fresh directory/);
  assert.equal(readFileSync(join(output, 'keep'), 'utf8'), 'unchanged');
  const target = join(parent, 'empty');
  mkdirSync(target);
  const link = join(parent, 'link');
  symlinkSync(target, link);
  assert.throws(() => extractArchive(path, link, linux), /fresh directory/);
  assert.deepEqual(readdirSync(target), []);
});

test('checks pinned runtime manifest version, revision, descriptor and canonical filenames without loading native code', (t) => {
  const f = manifestFixture(t);
  assert.deepEqual(validateRuntimeFiles(f.directory, pins, linux), { runtimeDir: f.directory, atomicBin: join(f.directory, 'atomic') });
  for (const [field, invalid, message] of [
    ['version', '1.2.4', /version/], ['revision', 'f'.repeat(40), /revision/],
    ['descriptorSha256', 'f'.repeat(64), /descriptor/], ['library', 'other.so', /manifest/],
    ['target', 'aarch64-unknown-linux-gnu', /manifest/], ['nodeApiVersion', 999, /manifest/],
  ]) {
    const original = f.manifest[field];
    f.manifest[field] = invalid;
    f.save();
    assert.throws(() => validateRuntimeFiles(f.directory, pins, linux), message);
    f.manifest[field] = original;
    f.save();
  }
  rmSync(join(f.directory, 'atomic'));
  assert.throws(() => validateRuntimeFiles(f.directory, pins, linux), /ENOENT/);
});

test('requires an executable CLI and rejects symlinked canonical runtime files', { skip: process.platform === 'win32' }, (t) => {
  const f = manifestFixture(t);
  chmodSync(join(f.directory, 'atomic'), 0o644);
  assert.throws(() => validateRuntimeFiles(f.directory, pins, linux), /EACCES/);
  chmodSync(join(f.directory, 'atomic'), 0o755);
  const outside = join(fixture(t), 'library');
  writeFileSync(outside, 'outside');
  rmSync(join(f.directory, linux.library));
  symlinkSync(outside, join(f.directory, linux.library));
  assert.throws(() => validateRuntimeFiles(f.directory, pins, linux), /not a regular file/);
});

test('requires all eight real descriptor ReviewService methods', () => {
  validateReviewDescriptor(reviewDescriptor(requiredReviewMethods));
  for (const missing of requiredReviewMethods) {
    assert.throws(() => validateReviewDescriptor(reviewDescriptor(requiredReviewMethods.filter((name) => name !== missing))), new RegExp(`missing ReviewService/${missing}`));
  }
  const empty = Buffer.from(descriptor.FileDescriptorSet.encode({ file: [] }).finish());
  assert.throws(() => validateReviewDescriptor(empty), /no ReviewService/);
});

test('does not reuse output directories or emit environment paths on an early failure', async (t) => {
  const root = fixture(t);
  const output = join(root, 'existing');
  mkdirSync(output);
  writeFileSync(join(output, 'keep'), 'untouched');
  const envFile = join(root, 'github-env');
  writeFileSync(envFile, 'ORIGINAL=value\n');
  await assert.rejects(installReleaseRuntime({ lock: pins, output, env: { GITHUB_ENV: envFile } }), /EEXIST/);
  assert.equal(readFileSync(join(output, 'keep'), 'utf8'), 'untouched');
  assert.equal(readFileSync(envFile, 'utf8'), 'ORIGINAL=value\n');
  await assert.rejects(installReleaseRuntime({ lock: { ...pins, tag: 'latest' }, output: join(root, 'new'), env: { GITHUB_ENV: envFile } }), /Runtime lock/);
  assert.equal(existsSync(join(root, 'new')), false);
  await assert.rejects(installReleaseRuntime({ lock: pins, output: join(root, 'bad\npath') }), /line breaks/);
});

test('CLI requires exactly the two explicit arguments', async () => {
  for (const args of [[], ['--lock', 'lock.json'], ['--output', 'dir'], ['--lock', 'a', '--lock', 'b'], ['--latest', 'true'], ['--lock', '--output']]) {
    await assert.rejects(main(args), /Usage:/);
  }
});

test('downloads once, authenticates HTTP bytes, and hard-fails errors, truncation, limits, or tampering', async (t) => {
  const bytes = Buffer.from('release archive bytes');
  const requests = new Map();
  const server = createServer((request, response) => {
    requests.set(request.url, (requests.get(request.url) ?? 0) + 1);
    if (request.url === '/redirect') {
      response.writeHead(302, { Location: '/ok' });
      response.end();
    } else if (request.url === '/ok') {
      response.end(bytes);
    } else if (request.url === '/tampered') {
      response.end('tampered bytes');
    } else if (request.url === '/large') {
      response.writeHead(200);
      response.write(Buffer.alloc(32));
      response.end(Buffer.alloc(32));
    } else if (request.url === '/truncated') {
      response.writeHead(200, { 'Content-Length': '100' });
      response.flushHeaders();
      response.write('short');
      response.destroy();
    } else {
      response.writeHead(404);
      response.end('missing');
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  }));
  const base = `http://127.0.0.1:${server.address().port}`;
  const directory = fixture(t);
  const good = join(directory, 'good');
  await downloadPinnedFile(`${base}/redirect`, good, hash(bytes));
  assert.deepEqual(readFileSync(good), bytes);
  for (const [route, expected, options, message] of [
    ['/tampered', hash(bytes), undefined, /SHA-256 mismatch/],
    ['/missing', hash(bytes), undefined, /HTTP 404/],
    ['/large', hash(bytes), { maxBytes: 8 }, /exceeds/],
    ['/truncated', hash(bytes), undefined, /Cannot download/],
  ]) {
    const destination = join(directory, route.slice(1));
    await assert.rejects(downloadPinnedFile(`${base}${route}`, destination, expected, options), message);
    assert.equal(existsSync(destination), false);
    assert.equal(requests.get(route), 1);
  }
  await assert.rejects(downloadFile(`${base}/ok`, good), /EEXIST/);
  assert.deepEqual(readFileSync(good), bytes);
});
