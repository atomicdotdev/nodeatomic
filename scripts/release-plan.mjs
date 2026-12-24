import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateRuntimeLock } from './release-runtime.mjs';

function validateVersion(version) {
  if (typeof version !== 'string' || version.trim() !== version || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(version)
      || version.split('-').slice(1).join('-').split('.').some(part => /^\d+$/.test(part) && part.length > 1 && part.startsWith('0'))) {
    throw new Error('A canonical SDK release version is required (no build metadata).');
  }
}

export function validateVersionBump({ version, current, ref, repository, publish }) {
  if (publish !== true || ref !== 'refs/heads/release' || repository !== 'atomicdotdev/nodeatomic') {
    throw new Error('A version bump requires publish=true on the release branch in atomicdotdev/nodeatomic.');
  }
  validateVersion(version);
  validateVersion(current);
  const [nextCore, ...nextPre] = version.split('-');
  const [currentCore, ...currentPre] = current.split('-');
  const nextParts = nextCore.split('.').map(BigInt);
  const currentParts = currentCore.split('.').map(BigInt);
  const coreDifference = nextParts.findIndex((part, index) => part !== currentParts[index]);
  let greater;
  if (coreDifference !== -1) greater = nextParts[coreDifference] > currentParts[coreDifference];
  else if (!nextPre.length || !currentPre.length) greater = !nextPre.length && currentPre.length > 0;
  else {
    const nextIds = nextPre.join('-').split('.');
    const currentIds = currentPre.join('-').split('.');
    const difference = nextIds.findIndex((part, index) => part !== currentIds[index]);
    if (difference === -1) greater = false;
    else if (difference >= currentIds.length) greater = true;
    else {
      const next = nextIds[difference];
      const previous = currentIds[difference];
      const numeric = /^\d+$/;
      if (numeric.test(next) && numeric.test(previous)) greater = BigInt(next) > BigInt(previous);
      else if (numeric.test(next) !== numeric.test(previous)) greater = !numeric.test(next);
      else greater = next > previous;
    }
  }
  if (!greater) throw new Error(`Requested SDK version ${version} must be newer than ${current}.`);
}

export function releasePlan({ version, revision, ref, repository, publish = false, runtime, baseVersion }) {
  validateVersion(version);
  if (typeof revision !== 'string' || revision.length !== 40 || !/^[0-9a-f]{40}$/.test(revision)) throw new Error('A full SDK source revision is required.');
  if (typeof publish !== 'boolean') throw new Error('Publication must be explicitly enabled with a boolean.');
  if (baseVersion !== undefined) validateVersionBump({ version, current: baseVersion, ref, repository, publish });
  else checkTag({ version, ref, repository, publish });
  return { version, revision, distTag: version.includes('-') ? 'next' : 'latest', runtimeLock: validateRuntimeLock(runtime) };
}

function checkTag({ version, ref, repository, publish }) {
  if (publish && (repository !== 'atomicdotdev/nodeatomic' || ref !== `refs/tags/v${version}`)) {
    throw new Error('Publication requires the matching v<package.version> tag in atomicdotdev/nodeatomic.');
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const env = process.env;
  if (pkg.name !== '@atomicdotdev/nodeatomic' || pkg.private === true) throw new Error('Expected the public scoped SDK.');
  if (!['true', 'false'].includes(env.PUBLISH ?? 'false')) throw new Error('PUBLISH must be true or false.');
  const publish = env.PUBLISH === 'true';
  if (process.argv[2] === 'check-bump') {
    validateVersionBump({ version: env.SDK_VERSION, current: pkg.version, ref: env.GITHUB_REF,
      repository: env.GITHUB_REPOSITORY, publish });
  } else if (process.argv[2] === 'check-source') {
    validateVersion(pkg.version);
    checkTag({ version: pkg.version, ref: env.GITHUB_REF, repository: env.GITHUB_REPOSITORY, publish });
    // checkout fetches full history; release tags must point into reviewed release history.
    if (publish) execFileSync('git', ['merge-base', '--is-ancestor', 'HEAD', 'origin/release'], { stdio: 'inherit' });
  } else {
    const baseVersion = env.SDK_BASE_VERSION || undefined;
    const plan = releasePlan({ version: pkg.version, revision: env.SDK_REVISION, ref: env.GITHUB_REF,
      repository: env.GITHUB_REPOSITORY, publish, baseVersion,
      runtime: JSON.parse(readFileSync('runtime-lock.json', 'utf8')) });
    if (publish && baseVersion === undefined) {
      execFileSync('git', ['merge-base', '--is-ancestor', plan.revision, 'origin/release'], { stdio: 'inherit' });
    }
    if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT,
      `version=${plan.version}\nrevision=${plan.revision}\ndist_tag=${plan.distTag}\n`);
    console.log(`${pkg.name}@${plan.version}: ${publish ? 'publication requested' : 'validation only'}; npm tag ${plan.distTag}`);
  }
}
