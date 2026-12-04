import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateRuntimeLock } from './release-runtime.mjs';

export function releasePlan({ version, revision, ref, repository, publish = false, runtime }) {
  if (typeof version !== 'string' || version.trim() !== version || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(version)
      || version.split('-').slice(1).join('-').split('.').some(part => /^\d+$/.test(part) && part.length > 1 && part.startsWith('0'))) {
    throw new Error('A canonical SDK release version is required (no build metadata).');
  }
  if (typeof revision !== 'string' || revision.length !== 40 || !/^[0-9a-f]{40}$/.test(revision)) throw new Error('A full SDK source revision is required.');
  if (typeof publish !== 'boolean') throw new Error('Publication must be explicitly enabled with a boolean.');
  const runtimeLock = validateRuntimeLock(runtime);
  if (publish && (repository !== 'atomicdotdev/nodeatomic' || ref !== `refs/tags/v${version}`)) {
    throw new Error('Publication requires the matching v<package.version> tag in atomicdotdev/nodeatomic.');
  }
  return { version, revision, distTag: version.includes('-') ? 'next' : 'latest', runtimeLock };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const env = process.env;
  if (pkg.name !== '@atomicdotdev/nodeatomic' || pkg.private === true) throw new Error('Expected the public scoped SDK.');
  if (!['true', 'false'].includes(env.PUBLISH ?? 'false')) throw new Error('PUBLISH must be true or false.');
  const publish = env.PUBLISH === 'true';
  const plan = releasePlan({ version: pkg.version, revision: env.SDK_REVISION, ref: env.GITHUB_REF,
    repository: env.GITHUB_REPOSITORY, publish, runtime: {
      repository: 'atomicdotdev/atomic', tag: env.RUNTIME_TAG, revision: env.RUNTIME_REVISION,
      checksumsSha256: env.RUNTIME_CHECKSUMS_SHA256, descriptorSha256: env.RUNTIME_DESCRIPTOR_SHA256,
    } });
  if (publish) {
    // checkout fetches full history; release tags must point into reviewed release history.
    execFileSync('git', ['merge-base', '--is-ancestor', plan.revision, 'origin/release'], { stdio: 'inherit' });
  }
  writeFileSync('runtime-lock.json', `${JSON.stringify(plan.runtimeLock, null, 2)}\n`, { flag: 'wx' });
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT,
    `version=${plan.version}\nrevision=${plan.revision}\ndist_tag=${plan.distTag}\n`);
  console.log(`${pkg.name}@${plan.version}: ${publish ? 'publication requested' : 'validation only'}; npm tag ${plan.distTag}`);
}
