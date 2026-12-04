import {
  appendFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadRuntime } from '../ts/runtime/loader.mjs';
import {
  checksumForArchive, downloadPinnedFile, extractArchive, selectRuntimeArchive,
  validateReviewDescriptor, validateRuntimeFiles, validateRuntimeLock,
} from './release-runtime.mjs';

const repository = 'atomicdotdev/atomic';
const apiBase = `https://api.github.com/repos/${repository}`;
const archiveNames = [
  'atomic-aarch64-apple-darwin.tar.gz',
  'atomic-x86_64-unknown-linux-gnu.tar.gz',
  'atomic-x86_64-pc-windows-msvc.zip',
];
const revisionPattern = /^[0-9a-f]{40}(?![\s\S])/;
const assetDigestPattern = /^sha256:([0-9a-f]{64})(?![\s\S])/;
const tagPattern = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?![\s\S])/;

/** Resolve one release and its actual source commit without loading native code. */
export async function resolveRelease({ tag = '', token = process.env.GH_TOKEN, fetch: request = globalThis.fetch } = {}) {
  if (typeof tag !== 'string') throw new Error('Runtime tag must be a string.');
  if (tag !== '' && !tagPattern.test(tag)) throw new Error('Runtime tag must be an explicit v<semver> tag or blank.');
  if (token !== undefined && typeof token !== 'string') throw new Error('GitHub token must be a string.');
  if (typeof request !== 'function') throw new Error('Release discovery requires fetch.');
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  async function api(path) {
    // Never forward credentials through a redirect or to a release asset host.
    const response = await request(`${apiBase}/${path}`, {
      headers, redirect: 'error', signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`GitHub release discovery failed: HTTP ${response.status}.`);
    }
    const value = await response.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('GitHub returned invalid release discovery metadata.');
    }
    return value;
  }

  const release = await api(tag === '' ? 'releases/latest' : `releases/tags/${encodeURIComponent(tag)}`);
  if (typeof release.tag_name !== 'string' || !tagPattern.test(release.tag_name)) {
    throw new Error('GitHub release must have an explicit v<semver> tag.');
  }
  if (release.draft !== false || typeof release.prerelease !== 'boolean'
      || (tag === '' && (release.prerelease || release.tag_name.split('+')[0].includes('-')))) {
    throw new Error('GitHub release must be published; latest must be stable.');
  }
  if (tag !== '' && release.tag_name !== tag) throw new Error('GitHub release tag does not match the requested tag.');
  if (!Array.isArray(release.assets)) throw new Error('GitHub release is missing its assets.');
  const assets = new Map();
  for (const name of ['checksums-sha256.txt', ...archiveNames]) {
    const matches = release.assets.filter((asset) => asset?.name === name);
    if (matches.length !== 1 || matches[0].state !== 'uploaded'
        || typeof matches[0].digest !== 'string' || !assetDigestPattern.test(matches[0].digest)) {
      throw new Error(`GitHub release requires exactly one uploaded ${name} with a lowercase SHA-256 digest.`);
    }
    assets.set(name, assetDigestPattern.exec(matches[0].digest)[1]);
  }

  const ref = await api(`git/ref/tags/${encodeURIComponent(release.tag_name)}`);
  let object = ref.object;
  const seen = new Set();
  for (let depth = 0; ; depth += 1) {
    if (!object || typeof object.sha !== 'string' || !revisionPattern.test(object.sha)
        || !['commit', 'tag'].includes(object.type)) {
      throw new Error('GitHub release tag must resolve to a lowercase 40-character commit.');
    }
    if (seen.has(object.sha)) throw new Error('GitHub release tag contains a cycle.');
    seen.add(object.sha);
    if (object.type === 'commit') break;
    if (depth >= 16) throw new Error('GitHub release tag nesting exceeds the discovery limit.');
    object = (await api(`git/tags/${object.sha}`)).object;
  }
  return {
    tag: release.tag_name,
    revision: object.sha,
    checksumsSha256: assets.get('checksums-sha256.txt'),
    archives: archiveNames.map((name) => ({ name, sha256: assets.get(name) })),
  };
}

/** Authenticate one host runtime and derive the lock from its real manifest. */
export async function discoverRuntime({ tag = '', runtimeDir: output, env = process.env }) {
  const spec = selectRuntimeArchive();
  const requested = resolve(output);
  const runtimeDir = join(realpathSync(dirname(requested)), basename(requested));
  if (/[\r\n]/.test(runtimeDir)) throw new Error('Runtime output path cannot contain line breaks.');
  // A successful exclusive mkdir is the only authority to remove this path.
  mkdirSync(runtimeDir, { mode: 0o700 });
  let scratch;
  try {
    const release = await resolveRelease({ tag, token: env.GH_TOKEN });
    scratch = mkdtempSync(join(dirname(runtimeDir), '.nodeatomic-release-download-'));
    const base = `https://github.com/${repository}/releases/download/${encodeURIComponent(release.tag)}`;
    const checksumsPath = join(scratch, 'checksums-sha256.txt');
    await downloadPinnedFile(`${base}/checksums-sha256.txt`, checksumsPath, release.checksumsSha256, { maxBytes: 1024 ** 2 });
    const checksums = readFileSync(checksumsPath);
    for (const archive of release.archives) {
      if (checksumForArchive(checksums, release.checksumsSha256, archive.name) !== archive.sha256) {
        throw new Error(`Checksum row does not match GitHub asset digest for ${archive.name}.`);
      }
    }
    const archive = release.archives.find(({ name }) => name === spec.archive);
    const archivePath = join(scratch, spec.archive);
    await downloadPinnedFile(`${base}/${spec.archive}`, archivePath, archive.sha256);
    extractArchive(archivePath, runtimeDir, spec);
    const manifest = JSON.parse(readFileSync(join(runtimeDir, 'libatomic-runtime.json'), 'utf8'));
    const lock = validateRuntimeLock({
      repository, tag: release.tag, revision: release.revision,
      checksumsSha256: release.checksumsSha256, descriptorSha256: manifest.descriptorSha256,
    });
    const paths = validateRuntimeFiles(runtimeDir, lock, spec);
    const runtime = loadRuntime({ env: { ATOMIC_RUNTIME_DIR: runtimeDir }, expectedDescriptorSha256: lock.descriptorSha256 });
    validateReviewDescriptor(runtime.descriptor);
    return { lock, ...paths };
  } catch (error) {
    rmSync(runtimeDir, { recursive: true, force: true });
    throw error;
  } finally {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  }
}

export async function main(args = process.argv.slice(2)) {
  const usage = 'Usage: node scripts/release-discovery.mjs --output FILE --runtime-dir DIR';
  const options = new Map();
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    if (!['--output', '--runtime-dir'].includes(flag) || options.has(flag)
        || !args[i + 1] || args[i + 1].startsWith('--')) {
      throw new Error(usage);
    }
    options.set(flag, args[i + 1]);
  }
  if (options.size !== 2) throw new Error(usage);
  const output = resolve(options.get('--output'));
  const result = await discoverRuntime({ tag: process.env.RUNTIME_TAG ?? '', runtimeDir: options.get('--runtime-dir') });
  try {
    writeFileSync(output, `${JSON.stringify(result.lock, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    if (process.env.GITHUB_ENV) {
      appendFileSync(process.env.GITHUB_ENV, `ATOMIC_RUNTIME_DIR=${result.runtimeDir}\nATOMIC_BIN=${result.atomicBin}\n`);
    }
  } catch (error) {
    rmSync(result.runtimeDir, { recursive: true, force: true });
    throw error;
  }
  console.log(`Resolved Atomic ${result.lock.tag} at ${result.lock.revision}\nchecksumsSha256=${result.lock.checksumsSha256}\ndescriptorSha256=${result.lock.descriptorSha256}\nRuntime lock=${output}\nATOMIC_RUNTIME_DIR=${result.runtimeDir}\nATOMIC_BIN=${result.atomicBin}`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`release-discovery: ${error.message}`);
    process.exitCode = 1;
  });
}
