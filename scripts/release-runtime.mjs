import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  accessSync, appendFileSync, constants, createWriteStream, lstatSync, mkdirSync,
  mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, rmSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { loadRuntime, resolveRuntime } from '../ts/runtime/loader.mjs';
import { visitReviewService } from './review-contract.mjs';

const require = createRequire(import.meta.url);

// Unlike $, this end assertion cannot accept a trailing line terminator.
const digestPattern = /^[0-9a-f]{64}(?![\s\S])/;
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?![\s\S])/;
const filenamePattern = /^[A-Za-z0-9][A-Za-z0-9._-]*(?![\s\S])/;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function validateRuntimeLock(value) {
  const fields = ['repository', 'tag', 'revision', 'checksumsSha256', 'descriptorSha256'];
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).length !== fields.length || fields.some((key) => typeof value[key] !== 'string')
      || value.repository !== 'atomicdotdev/atomic' || !value.tag.startsWith('v')
      || !versionPattern.test(value.tag.slice(1)) || !/^[0-9a-f]{40}(?![\s\S])/.test(value.revision)
      || !digestPattern.test(value.checksumsSha256) || !digestPattern.test(value.descriptorSha256)) {
    throw new Error('Runtime lock must contain only repository atomicdotdev/atomic, an explicit v<semver> tag, a 40-character lowercase revision, and lowercase checksumsSha256/descriptorSha256 SHA-256 pins.');
  }
  return Object.fromEntries(fields.map((key) => [key, value[key]]));
}

export function selectRuntimeArchive(host = {
  platform: process.platform,
  arch: process.arch,
  libc: process.platform === 'linux'
    ? (process.report?.getReport().header.glibcVersionRuntime ? 'glibc' : 'musl') : undefined,
  nodeApiVersion: Number(process.versions.napi ?? 0),
}) {
  const specs = {
    'darwin/arm64': { target: 'aarch64-apple-darwin', library: 'libatomic.dylib', cli: 'atomic', extension: 'tar.gz' },
    'linux/x64': { target: 'x86_64-unknown-linux-gnu', library: 'libatomic.so', cli: 'atomic', extension: 'tar.gz' },
    'win32/x64': { target: 'x86_64-pc-windows-msvc', library: 'libatomic.dll', cli: 'atomic.exe', extension: 'zip' },
  };
  const spec = specs[`${host.platform}/${host.arch}`];
  if (!spec || (host.platform === 'linux' && host.libc !== 'glibc')) {
    throw new Error(`Unsupported release runtime host ${host.platform}/${host.arch}${host.platform === 'linux' ? `/${host.libc}` : ''}; supported: macOS ARM64, Linux x64 glibc, Windows x64.`);
  }
  return { ...host, ...spec, archive: `atomic-${spec.target}.${spec.extension}` };
}

/** Authenticate the producer's checksum file before trusting any row in it. */
export function checksumForArchive(bytes, expectedDigest, archive) {
  if (!digestPattern.test(expectedDigest) || sha256(bytes) !== expectedDigest) {
    throw new Error('Pinned checksums-sha256.txt SHA-256 mismatch.');
  }
  const matches = [];
  for (const line of bytes.toString('utf8').split(/\r?\n/)) {
    if (line === '') continue;
    const match = /^([0-9a-f]{64}) [ *](.+)$/.exec(line);
    const name = match?.[2].replace(/^\.\//, '');
    if (!match || !filenamePattern.test(name)) {
      throw new Error('Invalid or unsafe checksum row in checksums-sha256.txt.');
    }
    if (name === archive) matches.push(match[1]);
  }
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one checksum row for ${archive}; found ${matches.length}.`);
  }
  return matches[0];
}

/** One bounded download, with normal HTTP redirects but no retries or fallbacks. */
export async function downloadFile(url, destination, { maxBytes = 1024 ** 3, timeoutMs = 300_000 } = {}) {
  let created = false;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    if (Number(response.headers.get('content-length')) > maxBytes) {
      await response.body.cancel();
      throw new Error(`Download exceeds ${maxBytes} bytes`);
    }
    const hash = createHash('sha256');
    let size = 0;
    const meter = new Transform({
      transform(chunk, encoding, callback) {
        size += chunk.length;
        if (size > maxBytes) return callback(new Error(`Download exceeds ${maxBytes} bytes`));
        hash.update(chunk);
        callback(null, chunk);
      },
    });
    // Own the file before streaming: Node 18 can fail before the async open event.
    const output = createWriteStream(destination, { fd: openSync(destination, 'wx', 0o600), autoClose: true });
    created = true;
    await pipeline(Readable.fromWeb(response.body), meter, output);
    return hash.digest('hex');
  } catch (error) {
    if (created) rmSync(destination, { force: true });
    throw new Error(`Cannot download ${url}: ${error.message}`, { cause: error });
  }
}

export async function downloadPinnedFile(url, destination, expectedDigest, options) {
  if (!digestPattern.test(expectedDigest)) throw new Error('Download requires a lowercase SHA-256 pin.');
  const actual = await downloadFile(url, destination, options);
  if (actual !== expectedDigest) {
    rmSync(destination, { force: true });
    throw new Error(`Pinned archive SHA-256 mismatch for ${url}.`);
  }
}

function tar(args) {
  try {
    return execFileSync('tar', args, {
      encoding: 'utf8', maxBuffer: 16 * 1024 ** 2,
      env: { ...process.env, LC_ALL: 'C', LANG: 'C' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    throw new Error(`Release archive tar command failed: ${error.stderr?.toString().trim() || error.message}`, { cause: error });
  }
}

/** Producer archives are flat. Reject links/special files even when unselected. */
export function inspectArchive(archivePath, spec) {
  const listing = tar(['-tf', archivePath]);
  const verbose = tar(['-tvf', archivePath]);
  const lines = (text) => text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
  const names = lines(listing);
  const details = lines(verbose);
  if (details.length !== names.length) {
    throw new Error('Release archive listing is ambiguous.');
  }
  let rootMarker = false;
  for (let i = 0; i < names.length; i += 1) {
    if (names[i] === './' || names[i] === '.') {
      if (rootMarker || !details[i].startsWith('d')) throw new Error('Invalid release archive root directory marker.');
      rootMarker = true;
    } else if (!details[i].startsWith('-')) {
      throw new Error('Release archive must contain only regular files; links, nested directories, and special entries are forbidden.');
    }
  }
  const entries = new Map();
  const folded = new Set();
  for (const raw of names) {
    if (raw === './' || raw === '.') continue;
    const name = raw.replace(/^\.\//, '');
    if (!filenamePattern.test(name) || folded.has(name.toLowerCase())) {
      throw new Error(`Unsafe or duplicate release archive path: ${JSON.stringify(raw)}.`);
    }
    folded.add(name.toLowerCase());
    entries.set(name, raw);
  }
  return [spec.cli, spec.library, 'libatomic-runtime.json'].map((name) => {
    const entry = entries.get(name);
    if (!entry) throw new Error(`Release archive is missing canonical ${name}.`);
    return entry;
  });
}

export function extractArchive(archivePath, output, spec) {
  const entries = inspectArchive(archivePath, spec);
  if (!isAbsolute(output) || !lstatSync(output).isDirectory() || readdirSync(output).length !== 0) {
    throw new Error('Runtime extraction requires an absolute, empty, fresh directory.');
  }
  tar(['-xf', archivePath, '-C', output, '--no-same-owner', '--no-same-permissions', '--', ...entries]);
  const expected = [spec.cli, spec.library, 'libatomic-runtime.json'].sort();
  const actual = readdirSync(output).sort();
  if (actual.length !== expected.length || actual.some((name, i) => name !== expected[i])) {
    throw new Error('Release extraction produced unexpected files.');
  }
  for (const name of expected) {
    if (!lstatSync(join(output, name)).isFile()) throw new Error(`Extracted ${name} is not a regular file.`);
  }
}

/** Check pinned metadata and canonical files before any native code is loaded. */
export function validateRuntimeFiles(directory, pins, spec = selectRuntimeArchive()) {
  const lock = validateRuntimeLock(pins);
  if (!isAbsolute(directory) || !lstatSync(directory).isDirectory()) {
    throw new Error('Runtime directory must be an absolute real directory.');
  }
  for (const name of [spec.cli, spec.library, 'libatomic-runtime.json']) {
    if (!lstatSync(join(directory, name)).isFile()) throw new Error(`Canonical runtime ${name} is not a regular file.`);
  }
  const atomicBin = join(directory, spec.cli);
  accessSync(atomicBin, spec.platform === 'win32' ? constants.F_OK : constants.X_OK);
  const { manifest } = resolveRuntime({ env: { ATOMIC_RUNTIME_DIR: directory }, host: spec });
  if (manifest.version !== lock.tag.slice(1)) throw new Error(`Runtime manifest version ${manifest.version} does not match pinned tag ${lock.tag}.`);
  if (manifest.revision !== lock.revision) throw new Error('Runtime manifest revision does not match pinned revision.');
  if (manifest.descriptorSha256 !== lock.descriptorSha256) throw new Error('Runtime manifest descriptor does not match pinned descriptor SHA-256.');
  return { runtimeDir: directory, atomicBin };
}

export function validateReviewDescriptor(descriptor) {
  const protobuf = require('protobufjs');
  require('protobufjs/ext/descriptor');
  const root = protobuf.Root.fromDescriptor(descriptor).resolveAll();
  visitReviewService(root, () => {});
}

export async function installReleaseRuntime({ lock: suppliedLock, output, env = process.env }) {
  const lock = validateRuntimeLock(suppliedLock);
  const spec = selectRuntimeArchive();
  const requested = resolve(output);
  const runtimeDir = join(realpathSync(dirname(requested)), basename(requested));
  if (/[\r\n]/.test(runtimeDir)) throw new Error('Runtime output path cannot contain line breaks.');
  // mkdir without recursive/exist-ok is the ownership boundary: never reuse or
  // remove a caller's existing directory, even when it happens to be empty.
  mkdirSync(runtimeDir, { mode: 0o700 });
  let scratch;
  try {
    scratch = mkdtempSync(join(dirname(runtimeDir), '.nodeatomic-release-download-'));
    const base = `https://github.com/${lock.repository}/releases/download/${encodeURIComponent(lock.tag)}`;
    const checksumsPath = join(scratch, 'checksums-sha256.txt');
    await downloadPinnedFile(`${base}/checksums-sha256.txt`, checksumsPath, lock.checksumsSha256, { maxBytes: 1024 ** 2 });
    const expectedArchive = checksumForArchive(readFileSync(checksumsPath), lock.checksumsSha256, spec.archive);
    const archivePath = join(scratch, spec.archive);
    await downloadPinnedFile(`${base}/${spec.archive}`, archivePath, expectedArchive);
    extractArchive(archivePath, runtimeDir, spec);
    const paths = validateRuntimeFiles(runtimeDir, lock, spec);
    const runtime = loadRuntime({ env: { ATOMIC_RUNTIME_DIR: paths.runtimeDir }, expectedDescriptorSha256: lock.descriptorSha256 });
    validateReviewDescriptor(runtime.descriptor);
    if (env.GITHUB_ENV) {
      appendFileSync(env.GITHUB_ENV, `ATOMIC_RUNTIME_DIR=${paths.runtimeDir}\nATOMIC_BIN=${paths.atomicBin}\n`);
    }
    console.log(`ATOMIC_RUNTIME_DIR=${paths.runtimeDir}\nATOMIC_BIN=${paths.atomicBin}`);
    return paths;
  } catch (error) {
    rmSync(runtimeDir, { recursive: true, force: true });
    throw error;
  } finally {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  }
}

export async function main(args = process.argv.slice(2)) {
  const options = new Map();
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    if (!['--lock', '--output'].includes(flag) || options.has(flag) || !args[i + 1] || args[i + 1].startsWith('--')) {
      throw new Error('Usage: node scripts/release-runtime.mjs --lock FILE --output DIR');
    }
    options.set(flag, args[i + 1]);
  }
  if (options.size !== 2) throw new Error('Usage: node scripts/release-runtime.mjs --lock FILE --output DIR');
  const lock = JSON.parse(readFileSync(resolve(options.get('--lock')), 'utf8'));
  return installReleaseRuntime({ lock, output: options.get('--output') });
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`release-runtime: ${error.message}`);
    process.exitCode = 1;
  });
}
