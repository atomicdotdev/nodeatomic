import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { releasePlan, validateVersionBump } from '../scripts/release-plan.mjs';

const input = () => ({ version: '0.1.0', revision: 'a'.repeat(40), repository: 'atomicdotdev/nodeatomic',
  ref: 'refs/tags/v0.1.0', publish: true, runtime: { repository: 'atomicdotdev/atomic', tag: 'v0.23.0',
    revision: 'b'.repeat(40), checksumsSha256: 'c'.repeat(64), descriptorSha256: 'd'.repeat(64) } });

test('publication requires the exact SDK version tag in the canonical repository', () => {
  for (const change of [{ ref: 'refs/heads/release' }, { ref: 'refs/tags/v0.2.0' },
    { ref: 'refs/pull/7/merge' }, { repository: 'fork/nodeatomic' }]) {
    assert.throws(() => releasePlan({ ...input(), ...change }), /matching.*tag/);
  }
  assert.equal(releasePlan(input()).distTag, 'latest');
});

test('branch validation is allowed without implicitly authorizing publication', () => {
  const value = { ...input(), publish: false, ref: 'refs/heads/feat/release' };
  assert.equal(releasePlan(value).version, '0.1.0');
  delete value.publish;
  assert.equal(releasePlan(value).version, '0.1.0');
  assert.throws(() => releasePlan({ ...input(), publish: 'false' }), /boolean/);
});

test('prereleases never move the latest npm dist-tag', () => {
  assert.equal(releasePlan({ ...input(), version: '0.1.0-rc.1', ref: 'refs/tags/v0.1.0-rc.1' }).distTag, 'next');
});

test('versioned publication is only allowed from release in the canonical repository', () => {
  const value = { ...input(), version: '0.2.0-rc.1', baseVersion: '0.1.0', ref: 'refs/heads/release' };
  assert.equal(releasePlan(value).distTag, 'next');
  assert.equal(releasePlan({ ...value, version: '0.2.0' }).distTag, 'latest');
  for (const change of [{ ref: 'refs/heads/feat/release' }, { ref: 'refs/tags/v0.2.0-rc.1' },
    { repository: 'fork/nodeatomic' }, { publish: false }]) {
    assert.throws(() => releasePlan({ ...value, ...change }), /requires publish=true on the release branch/);
  }
});

test('version bumps require exact, increasing SemVer', () => {
  const options = { ...input(), ref: 'refs/heads/release' };
  for (const [current, version] of [['0.1.9', '0.1.10'], ['0.2.0-rc.2', '0.2.0-rc.10'],
    ['0.2.0-rc.10', '0.2.0'], ['0.2.0-rc', '0.2.0-rc.1'], ['0.2.0-9', '0.2.0-beta-1']]) {
    assert.doesNotThrow(() => validateVersionBump({ ...options, current, version }));
  }
  for (const version of ['v0.2.1', 'patch', '0.2.1+build', '0.2.1-rc.01', '0.2.1\n']) {
    assert.throws(() => validateVersionBump({ ...options, current: '0.2.0', version }), /canonical SDK/);
  }
  for (const [current, version] of [['0.2.0', '0.2.0'], ['0.2.0', '0.2.0-rc.1'],
    ['0.2.0', '0.1.99'], ['0.2.0-rc.10', '0.2.0-rc.2'], ['0.2.0-rc.1', '0.2.0-rc']]) {
    assert.throws(() => validateVersionBump({ ...options, current, version }), /must be newer/);
  }
});

test('ambiguous release identities and missing runtime pins cannot be planned', () => {
  for (const version of ['01.1.0', '0.1', '0.1.0-01', '0.1.0+local', '0.1.0\n', undefined]) {
    assert.throws(() => releasePlan({ ...input(), version }), /version/);
  }
  for (const revision of ['a'.repeat(12), 'HEAD', undefined]) {
    assert.throws(() => releasePlan({ ...input(), revision }), /revision/);
  }
  assert.throws(() => releasePlan({ ...input(), runtime: { ...input().runtime, checksumsSha256: '' } }));
});

test('release CLIs reject missing inputs when launched through symlinked paths', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'nodeatomic-linked-cli-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scripts = join(root, 'scripts');
  await symlink(fileURLToPath(new URL('../scripts/', import.meta.url)), scripts,
    process.platform === 'win32' ? 'junction' : 'dir');
  for (const name of ['release-runtime.mjs', 'release-discovery.mjs', 'release-package.mjs', 'release-plan.mjs']) {
    const result = spawnSync(process.execPath, [join(scripts, name)], {
      env: { ...process.env, SDK_REVISION: '', PUBLISH: 'false' }, encoding: 'utf8',
    });
    assert.equal(result.status, 1, `${name} must execute and reject missing inputs`);
  }
});
