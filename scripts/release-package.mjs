import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { appendFile, copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { validateRuntimeLock } from './release-runtime.mjs';

const checkout = fileURLToPath(new URL('../', import.meta.url));
const packageName = '@atomicdotdev/nodeatomic';
const digestPattern = /^[0-9a-f]{64}(?![\s\S])/;
const revisionPattern = /^[0-9a-f]{40}(?![\s\S])/;
const numeric = '(?:0|[1-9][0-9]*)';
const prerelease = '(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)';
const semverPattern = new RegExp(`^${numeric}\\.${numeric}\\.${numeric}(?:-${prerelease}(?:\\.${prerelease})*)?(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?(?![\\s\\S])`);
const maximumArchiveBytes = 64 * 1024 * 1024;
const publicFiles = [
  'package.json', 'README.md', 'LICENSE-MIT', 'LICENSE-APACHE', 'docs/runtime-rollout.md',
  ...['index', 'native', 'repository', 'knowledge'].flatMap((name) => [`dist/${name}.js`, `dist/${name}.d.ts`]),
  'dist/generated/proto.cjs', 'dist/generated/proto.d.cts',
  'dist/generated/runtime-contract.js', 'dist/generated/runtime-contract.d.ts',
  ...['loader', 'contract', 'compatibility'].flatMap((name) => [`dist/runtime/${name}.mjs`, `dist/runtime/${name}.d.mts`]),
  'dist/release-provenance.json',
];
const allowedFiles = new Set(publicFiles);
const allowedDirectories = new Set(['package', 'package/dist', 'package/dist/generated', 'package/dist/runtime', 'package/docs']);

// These suites use only ../dist and Node built-ins. The two wrapper suites also
// use ../node_modules/typescript, installed as consumer-only test tooling.
export const consumerTests = Object.freeze([
  'loading.test.mjs', 'status.test.mjs', 'bridge.test.mjs', 'dispatch.test.mjs',
  'vault.test.mjs', 'review.test.mjs', 'review-workflow.test.mjs',
  'dispatch-unit.test.mjs', 'review-unit.test.mjs',
]);

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
function object(value, label) {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), `${label} must be an object`);
}
function keys(value, expected, label) {
  object(value, label);
  assert.deepEqual(Object.keys(value).sort(), [...expected].sort(), `Unexpected ${label} fields`);
}
function validateProvenance(provenance) {
  keys(provenance, ['schemaVersion', 'sdk', 'runtime'], 'embedded provenance');
  assert.equal(provenance.schemaVersion, 1, 'Unknown provenance schema');
  keys(provenance.sdk, ['name', 'version', 'revision'], 'SDK provenance');
  assert.equal(provenance.sdk.name, packageName, 'Wrong SDK package identity');
  assert.ok(typeof provenance.sdk.version === 'string' && semverPattern.test(provenance.sdk.version), 'Invalid SDK version');
  assert.ok(typeof provenance.sdk.revision === 'string' && revisionPattern.test(provenance.sdk.revision), 'Invalid SDK revision');
  validateRuntimeLock(provenance.runtime);
}
function validatePackage(metadata, provenance) {
  assert.equal(metadata.name, packageName, 'Wrong npm package name');
  assert.equal(metadata.version, provenance.sdk.version, 'npm version does not match provenance');
  assert.equal(metadata.type, 'module', 'Public package must be ESM');
  assert.notEqual(metadata.private, true, 'Public package cannot be private');
  assert.equal(metadata.license, 'MIT OR Apache-2.0', 'Dual license declaration is required');
  assert.equal(metadata.exports?.['.']?.import, './dist/index.js', 'Missing public JavaScript export');
  assert.equal(metadata.exports?.['.']?.types, './dist/index.d.ts', 'Missing public declaration export');
  assert.ok(!metadata.bin && !metadata.gypfile && !metadata.bundledDependencies && !metadata.bundleDependencies,
    'Binaries, node-gyp and bundled dependencies are forbidden');
  object(metadata.scripts ?? {}, 'package scripts');
  for (const hook of ['preinstall', 'install', 'postinstall', 'prepare', 'prepublish']) {
    assert.ok(!Object.hasOwn(metadata.scripts ?? {}, hook), `Lifecycle hook ${hook} is forbidden`);
  }
}
function field(block, start, length) {
  const bytes = block.subarray(start, start + length);
  const end = bytes.indexOf(0);
  return new TextDecoder('utf-8', { fatal: true }).decode(end === -1 ? bytes : bytes.subarray(0, end));
}
function octal(block, start, length) {
  const text = field(block, start, length).trim();
  assert.match(text, /^[0-7]+$/, 'Invalid tar numeric field');
  const number = Number.parseInt(text, 8);
  assert.ok(Number.isSafeInteger(number), 'Oversized tar numeric field');
  return number;
}

/** Inspect actual gzip/tar bytes, never npm's advisory --json file listing.
 * npm's short, portable package paths need only regular USTAR files/directories;
 * reject links, PAX/GNU path overrides and devices instead of extracting them.
 */
export function inspectTarball(bytes) {
  assert.ok(bytes.length <= maximumArchiveBytes, 'Compressed npm archive is too large');
  const archive = gunzipSync(bytes, { maxOutputLength: maximumArchiveBytes });
  assert.ok(archive.length % 512 === 0, 'Truncated tar archive');
  const files = new Map();
  const seen = new Set();
  let offset = 0;
  let ended = false;
  while (offset + 512 <= archive.length) {
    const block = archive.subarray(offset, offset + 512);
    if (block.every((byte) => byte === 0)) {
      assert.ok(offset + 1024 <= archive.length, 'Tar archive lacks end markers');
      assert.ok(archive.subarray(offset).every((byte) => byte === 0), 'Trailing tar data is forbidden');
      ended = true;
      break;
    }
    const checksum = octal(block, 148, 8);
    let actualChecksum = 0;
    for (let index = 0; index < 512; index++) actualChecksum += index >= 148 && index < 156 ? 32 : block[index];
    assert.equal(checksum, actualChecksum, 'Invalid tar header checksum');
    assert.equal(field(block, 257, 6), 'ustar', 'Expected a portable USTAR npm archive');
    const prefix = field(block, 345, 155);
    const name = `${prefix ? `${prefix}/` : ''}${field(block, 0, 100)}`;
    const type = block[156];
    const directory = type === 53;
    const path = directory && name.endsWith('/') ? name.slice(0, -1) : name;
    assert.ok(!seen.has(path.toLowerCase()), `Duplicate tar entry: ${path}`);
    seen.add(path.toLowerCase());
    const size = octal(block, 124, 12);
    const end = offset + 512 + size;
    assert.ok(end <= archive.length, `Truncated tar entry: ${path}`);
    assert.equal(field(block, 157, 100), '', 'Tar link targets are forbidden');
    if (directory) {
      assert.ok(allowedDirectories.has(path), `Unexpected package directory: ${path}`);
      assert.equal(size, 0, 'Directory with content is forbidden');
    } else {
      assert.ok(type === 0 || type === 48, `Tar links, extensions and special files are forbidden: ${path}`);
      assert.ok(path.startsWith('package/') && allowedFiles.has(path.slice(8)), `Unexpected package file: ${path}`);
      assert.equal(octal(block, 100, 8) & 0o7111, 0, `Executable or privileged package file: ${path}`);
      const content = archive.subarray(offset + 512, end);
      assert.ok(content.length > 0 && !content.includes(0), `Empty or binary package file: ${path}`);
      new TextDecoder('utf-8', { fatal: true }).decode(content);
      files.set(path.slice(8), content);
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  assert.ok(ended, 'Tar archive lacks end markers');
  for (const path of publicFiles) assert.ok(files.has(path), `Missing public package file: ${path}`);
  return files;
}
function parseJSON(bytes, label) {
  try { return JSON.parse(bytes.toString('utf8')); }
  catch (error) { throw new Error(`Invalid ${label}: ${error.message}`, { cause: error }); }
}
function inspectPackage(bytes) {
  const files = inspectTarball(bytes);
  const provenance = parseJSON(files.get('dist/release-provenance.json'), 'embedded provenance');
  validateProvenance(provenance);
  validatePackage(parseJSON(files.get('package.json'), 'package.json'), provenance);
  assert.match(files.get('LICENSE-MIT').toString('utf8'), /Permission is hereby granted, free of charge/);
  assert.match(files.get('LICENSE-APACHE').toString('utf8'), /Apache License[\s\S]*Version 2\.0/);
  return provenance;
}
export async function verifyArtifact(directory, expectedSha256) {
  assert.ok(typeof expectedSha256 === 'string' && digestPattern.test(expectedSha256), '--sha256 requires the independent build-job SHA256');
  const bytes = await readFile(join(directory, 'nodeatomic.tgz'));
  assert.equal(sha256(bytes), expectedSha256, 'Tarball SHA256 differs from independent build-job output');
  const provenance = inspectPackage(bytes);
  const release = parseJSON(await readFile(join(directory, 'release.json')), 'release.json');
  keys(release, ['schemaVersion', 'sdk', 'runtime', 'tarball'], 'release manifest');
  keys(release.tarball, ['file', 'sha256'], 'tarball manifest');
  assert.equal(release.tarball.file, 'nodeatomic.tgz', 'Unexpected release tarball filename');
  assert.equal(release.tarball.sha256, expectedSha256, 'Release manifest SHA256 mismatch');
  const { tarball: ignored, ...embedded } = release;
  validateProvenance(embedded);
  assert.deepEqual(embedded, provenance, 'External and embedded provenance differ');
  return { ...release, bytes };
}
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, `${command} failed (${result.signal ?? result.status})`);
  return result;
}
function npm(args, options) {
  // Never execute .cmd through a shell: artifact paths can contain shell syntax.
  if (process.platform !== 'win32') return run('npm', args, options);
  const candidates = [
    process.env.npm_execpath,
    join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'),
    ...(process.env.PATH ?? process.env.Path ?? '').split(delimiter).map((entry) => join(entry.replace(/^"|"$/g, ''), 'node_modules/npm/bin/npm-cli.js')),
  ];
  const cli = candidates.find((path) => path && isAbsolute(path) && path.endsWith('npm-cli.js') && existsSync(path));
  assert.ok(cli, 'Cannot locate npm-cli.js beside Node/npm on Windows');
  return run(process.execPath, [cli, ...args], options);
}
export async function packArtifact({ output, runtimeLock, revision, root = checkout }) {
  assert.ok(typeof revision === 'string' && revisionPattern.test(revision), '--revision requires a full lowercase Git commit SHA');
  const runtime = validateRuntimeLock(parseJSON(await readFile(runtimeLock), 'runtime lock'));
  const metadata = parseJSON(await readFile(join(root, 'package.json')), 'package.json');
  const provenance = { schemaVersion: 1, sdk: { name: packageName, version: metadata.version, revision }, runtime };
  validateProvenance(provenance);
  validatePackage(metadata, provenance);
  assert.ok((await stat(join(root, 'dist/index.js'))).isFile(), 'Build the public SDK before packing');
  await writeFile(join(root, 'dist/release-provenance.json'), `${JSON.stringify(provenance, null, 2)}\n`);
  const scratch = await mkdtemp(join(tmpdir(), 'nodeatomic-pack-'));
  try {
    npm(['pack', '--ignore-scripts', '--pack-destination', scratch], { cwd: root });
    const entries = await readdir(scratch);
    assert.ok(entries.length === 1 && entries[0].endsWith('.tgz'), 'npm pack must produce exactly one archive');
    const bytes = await readFile(join(scratch, entries[0]));
    assert.deepEqual(inspectPackage(bytes), provenance, 'Packed provenance changed');
    const hash = sha256(bytes);
    const release = { ...provenance, tarball: { file: 'nodeatomic.tgz', sha256: hash } };
    await mkdir(output, { recursive: true });
    await writeFile(join(output, 'nodeatomic.tgz'), bytes);
    await writeFile(join(output, 'release.json'), `${JSON.stringify(release, null, 2)}\n`);
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `sha256=${hash}\nversion=${metadata.version}\n`);
    console.log(`Packed ${packageName}@${metadata.version}\nSHA256 ${hash}\n${resolve(output, 'nodeatomic.tgz')}`);
    return release;
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
export function isolatedEnvironment(directory, selectedRuntime = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(?:ATOMIC_|LIBATOMIC|OPENCODE_|CLAUDE_|CODEX_|NODE_OPTIONS$|NODE_PATH$|NPM_|NODE_AUTH_TOKEN$)/i.test(key)
    && !/(?:SESSION|AGENT|TOKEN|SECRET|PASSWORD|CREDENTIAL)/i.test(key)));
  for (const key of Object.keys(env)) {
    if (/^(?:HOME|USERPROFILE|XDG_STATE_HOME|XDG_CONFIG_HOME|XDG_DATA_HOME|TMPDIR|TMP|TEMP)$/i.test(key)) delete env[key];
  }
  return {
    ...env,
    HOME: join(directory, 'home'), USERPROFILE: join(directory, 'home'),
    XDG_STATE_HOME: join(directory, 'state'), XDG_CONFIG_HOME: join(directory, 'config'), XDG_DATA_HOME: join(directory, 'data'),
    ATOMIC_CONFIG_DIR: join(directory, 'atomic-config'),
    TMPDIR: join(directory, 'tmp'), TMP: join(directory, 'tmp'), TEMP: join(directory, 'tmp'),
    npm_config_cache: join(directory, 'npm-cache'), npm_config_userconfig: join(directory, 'npmrc'),
    npm_config_globalconfig: join(directory, 'global-npmrc'), npm_config_registry: 'https://registry.npmjs.org/',
    npm_config_ignore_scripts: 'true', ...selectedRuntime,
  };
}
export async function testArtifact(directory, expectedSha256) {
  const release = await verifyArtifact(directory, expectedSha256);
  assert.ok(process.env.ATOMIC_RUNTIME_DIR && isAbsolute(process.env.ATOMIC_RUNTIME_DIR), 'Installed-consumer native gates require an absolute ATOMIC_RUNTIME_DIR');
  const runtimeDirectory = await realpath(process.env.ATOMIC_RUNTIME_DIR);
  const executable = join(runtimeDirectory, process.platform === 'win32' ? 'atomic.exe' : 'atomic');
  assert.ok((await stat(executable)).isFile(), 'Selected runtime must include the matching Atomic executable');
  if (process.env.ATOMIC_BIN) assert.equal(await realpath(process.env.ATOMIC_BIN), await realpath(executable), 'ATOMIC_BIN does not belong to the selected runtime');
  const scratch = await mkdtemp(join(tmpdir(), 'nodeatomic-consumer-'));
  try {
    const actualScratch = await realpath(scratch);
    const relativePath = relative(await realpath(checkout), actualScratch);
    assert.ok(relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath), 'Consumer must run outside the checkout');
    const env = isolatedEnvironment(scratch, { ATOMIC_RUNTIME_DIR: runtimeDirectory, ATOMIC_BIN: executable });
    for (const name of ['home', 'state', 'config', 'data', 'atomic-config', 'tmp']) await mkdir(join(scratch, name));
    for (const name of ['npmrc', 'global-npmrc']) await writeFile(join(scratch, name), '');
    await writeFile(join(scratch, 'package.json'), '{"name":"nodeatomic-release-consumer","private":true,"type":"module"}\n');
    // Install a private authenticated copy, not a mutable artifact-directory path.
    const tarball = join(scratch, 'nodeatomic.tgz');
    await writeFile(tarball, release.bytes);
    npm(['install', '--ignore-scripts', '--no-audit', '--no-fund', tarball], { cwd: scratch, env });
    const lock = parseJSON(await readFile(join(checkout, 'package-lock.json')), 'SDK package lock');
    const tooling = ['typescript', '@types/node'].map((name) => {
      const version = lock.packages?.[`node_modules/${name}`]?.version;
      assert.ok(typeof version === 'string' && semverPattern.test(version), `Missing locked ${name} consumer tooling`);
      return `${name}@${version}`;
    });
    npm(['install', '--save-dev', '--ignore-scripts', '--no-audit', '--no-fund', ...tooling], { cwd: scratch, env });
    await copyFile(new URL('./release-consumer.mjs', import.meta.url), join(scratch, 'release-consumer.mjs'));
    await copyFile(new URL('./review-contract.mjs', import.meta.url), join(scratch, 'review-contract.mjs'));
    const { bytes: installedBytes, ...manifest } = release;
    await writeFile(join(scratch, 'release.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    await mkdir(join(scratch, 'test'));
    for (const name of consumerTests) await copyFile(new URL(`../test/${name}`, import.meta.url), join(scratch, 'test', name));
    await symlink(join(scratch, 'node_modules/@atomicdotdev/nodeatomic/dist'), join(scratch, 'dist'), process.platform === 'win32' ? 'junction' : 'dir');
    run(process.execPath, [join(scratch, 'release-consumer.mjs'), ...consumerTests], { cwd: scratch, env });
    console.log(`Installed-consumer gates passed for ${packageName}@${release.sdk.version}`);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
function argumentsFor(argv) {
  const [mode, ...args] = argv;
  assert.ok(['pack', 'verify', 'test'].includes(mode), 'Usage: release-package.mjs pack --output DIR --runtime-lock FILE --revision SHA | verify|test --artifact DIR --sha256 SHA256');
  const allowed = mode === 'pack' ? ['output', 'runtime-lock', 'revision'] : ['artifact', 'sha256'];
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index].startsWith('--') ? args[index].slice(2) : '';
    assert.ok(allowed.includes(key) && !Object.hasOwn(options, key), `Unknown or repeated option ${args[index]}`);
    const value = args[index + 1];
    assert.ok(value && !value.startsWith('--'), `Missing value for --${key}`);
    options[key] = value;
  }
  for (const key of allowed) assert.ok(options[key], `Missing required --${key}`);
  return { mode, options };
}
if (process.argv[1] && pathToFileURL(await realpath(process.argv[1])).href === import.meta.url) {
  try {
    const { mode, options } = argumentsFor(process.argv.slice(2));
    if (mode === 'pack') await packArtifact({ output: resolve(options.output), runtimeLock: resolve(options['runtime-lock']), revision: options.revision });
    else if (mode === 'test') await testArtifact(resolve(options.artifact), options.sha256);
    else {
      const release = await verifyArtifact(resolve(options.artifact), options.sha256);
      console.log(`Verified ${release.sdk.name}@${release.sdk.version}: ${release.tarball.sha256}`);
    }
  } catch (error) {
    console.error(`Release package gate failed: ${error.message}`);
    process.exitCode = 1;
  }
}
