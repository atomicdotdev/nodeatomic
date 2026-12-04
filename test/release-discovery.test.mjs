import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveRelease } from '../scripts/release-discovery.mjs';

const api = 'https://api.github.com/repos/atomicdotdev/atomic';
const tag = 'v1.2.3';
const commit = 'a'.repeat(40);
const otherCommit = 'b'.repeat(40);
const annotation = 'c'.repeat(40);
const checksumDigest = 'd'.repeat(64);
const archiveNames = [
  'atomic-aarch64-apple-darwin.tar.gz',
  'atomic-x86_64-unknown-linux-gnu.tar.gz',
  'atomic-x86_64-pc-windows-msvc.zip',
];
const archiveDigests = ['1'.repeat(64), '2'.repeat(64), '3'.repeat(64)];
const tagPath = (name) => `/releases/tags/${encodeURIComponent(name)}`;
const refPath = (name) => `/git/ref/tags/${encodeURIComponent(name)}`;

function release(name = tag) {
  return {
    id: 1234,
    tag_name: name,
    name: `Atomic ${name}`,
    draft: false,
    prerelease: false,
    target_commitish: 'main',
    assets: ['checksums-sha256.txt', ...archiveNames].map((assetName, index) => ({
      id: 2000 + index,
      name: assetName,
      state: 'uploaded',
      size: 1024,
      digest: `sha256:${index === 0 ? checksumDigest : archiveDigests[index - 1]}`,
      url: `${api}/releases/assets/${2000 + index}`,
      browser_download_url: `https://github.com/atomicdotdev/atomic/releases/download/${name}/${assetName}`,
    })),
  };
}

function ref(name = tag, type = 'commit', sha = commit) {
  return {
    ref: `refs/tags/${name}`,
    url: `${api}${refPath(name)}`,
    object: { type, sha, url: `${api}/git/${type}s/${sha}` },
  };
}

function annotated(sha, type, target) {
  return {
    sha,
    tag: tag,
    message: 'Atomic release',
    tagger: { name: 'Atomic release bot', email: 'release@example.com', date: '2026-01-01T00:00:00Z' },
    object: { type, sha: target, url: `${api}/git/${type}s/${target}` },
  };
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

// Responses are fresh for every request, as real fetch bodies are single-use.
// The budget makes cycle regressions fail instead of hanging the test process.
function transport(routes) {
  const calls = [];
  const request = async (input) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    calls.push(url.href);
    if (calls.length > 100) throw new Error('Fixture exhausted its request budget');
    assert.equal(url.origin, 'https://api.github.com');
    assert.ok(url.pathname.startsWith('/repos/atomicdotdev/atomic/'));
    const path = url.pathname.slice('/repos/atomicdotdev/atomic'.length);
    assert.ok(Object.hasOwn(routes, path), `Unexpected API resource: ${path}`);
    const response = typeof routes[path] === 'function' ? await routes[path]() : routes[path];
    return response instanceof Response ? response : json(response);
  };
  return { request, calls };
}

function fixture(metadata = release(), additionalRoutes = {}) {
  return transport({
    '/releases/latest': metadata,
    [tagPath(metadata?.tag_name ?? tag)]: metadata,
    [refPath(metadata?.tag_name ?? tag)]: ref(metadata?.tag_name ?? tag),
    ...additionalRoutes,
  });
}

function assertPins(actual, name = tag, revision = commit) {
  assert.deepEqual({
    ...actual,
    archives: [...actual.archives].sort((a, b) => a.name.localeCompare(b.name)),
  }, {
    tag: name,
    revision,
    checksumsSha256: checksumDigest,
    archives: archiveNames.map((name, index) => ({ name, sha256: archiveDigests[index] }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  });
}

test('latest discovery pins one stable release snapshot even if latest changes during resolution', async () => {
  let latestReads = 0;
  const nextTag = 'v1.2.4';
  const { request, calls } = fixture(release(), {
    '/releases/latest': () => release(latestReads++ === 0 ? tag : nextTag),
    [refPath(nextTag)]: ref(nextTag, 'commit', otherCommit),
  });
  assertPins(await resolveRelease({ fetch: request }));
  assert.equal(latestReads, 1);
  assert.equal(calls.filter((url) => url.endsWith('/releases/latest')).length, 1);
});

test('an explicit prerelease selects its own immutable pins instead of the latest stable release', async () => {
  const prerelease = 'v2.0.0-rc.1+build.7';
  const metadata = { ...release(prerelease), prerelease: true };
  const { request, calls } = fixture(metadata, {
    '/releases/latest': release(),
    [refPath(prerelease)]: ref(prerelease, 'commit', otherCommit),
  });
  assertPins(await resolveRelease({ tag: prerelease, fetch: request }), prerelease, otherCommit);
  assert.ok(calls.every((url) => !url.endsWith('/releases/latest')));
});

test('a lightweight tag commit wins over a misleading target_commitish', async () => {
  const { request } = fixture({ ...release(), target_commitish: otherCommit });
  assertPins(await resolveRelease({ tag, fetch: request }));
});

test('annotated tags are peeled through multiple tag objects to the actual commit', async () => {
  const nestedAnnotation = 'e'.repeat(40);
  const { request } = fixture({ ...release(), target_commitish: otherCommit }, {
    [refPath(tag)]: ref(tag, 'tag', annotation),
    [`/git/tags/${annotation}`]: annotated(annotation, 'tag', nestedAnnotation),
    [`/git/tags/${nestedAnnotation}`]: annotated(nestedAnnotation, 'commit', commit),
  });
  assertPins(await resolveRelease({ fetch: request }));
});

test('asset order and unrelated release attachments do not change the authenticated archive pins', async () => {
  const metadata = release();
  metadata.assets.reverse();
  metadata.assets.push({ name: 'release-notes.txt', state: 'uploaded', digest: null });
  const { request } = fixture(metadata);
  assertPins(await resolveRelease({ fetch: request }));
});

test('every required checksum and archive asset must exist exactly once and be uploaded', async (t) => {
  for (const assetName of ['checksums-sha256.txt', ...archiveNames]) {
    for (const mutation of ['missing', 'duplicate', 'unuploaded']) {
      await t.test(`${assetName}: ${mutation}`, async () => {
        const metadata = release();
        const asset = metadata.assets.find((entry) => entry.name === assetName);
        if (mutation === 'missing') metadata.assets = metadata.assets.filter((entry) => entry !== asset);
        if (mutation === 'duplicate') metadata.assets.push({ ...asset, id: 9999 });
        if (mutation === 'unuploaded') asset.state = 'new';
        const { request } = fixture(metadata);
        await assert.rejects(resolveRelease({ fetch: request }));
      });
    }
  }
});

test('every required asset rejects absent or noncanonical SHA-256 digests', async (t) => {
  const invalidDigests = [
    undefined, null, '', 42, 'f'.repeat(64), `sha512:${'f'.repeat(64)}`,
    `sha256:${'F'.repeat(64)}`, `sha256:${'f'.repeat(63)}`,
    `sha256:${'f'.repeat(65)}`, `sha256:${'f'.repeat(64)}\n`,
  ];
  for (const assetName of ['checksums-sha256.txt', ...archiveNames]) {
    for (const [index, digest] of invalidDigests.entries()) {
      await t.test(`${assetName}: invalid digest ${index}`, async () => {
        const metadata = release();
        const asset = metadata.assets.find((entry) => entry.name === assetName);
        if (digest === undefined) delete asset.digest;
        else asset.digest = digest;
        const { request } = fixture(metadata);
        await assert.rejects(resolveRelease({ fetch: request }));
      });
    }
  }
});

test('latest discovery fails closed on unstable or incomplete release metadata', async (t) => {
  const cases = [
    { ...release(), draft: true },
    { ...release(), prerelease: true },
    { ...release(), draft: undefined },
    { ...release(), draft: 'false' },
    { ...release(), prerelease: undefined },
    { ...release(), prerelease: 'false' },
    { ...release(), tag_name: undefined },
    { ...release(), tag_name: '' },
    { ...release(), tag_name: 123 },
    { ...release(), assets: undefined },
    { ...release(), assets: {} },
    null,
    [],
  ];
  for (const [index, metadata] of cases.entries()) {
    await t.test(`invalid release ${index}`, async () => {
      const { request } = fixture(metadata);
      await assert.rejects(resolveRelease({ fetch: request }));
    });
  }
});

test('latest discovery rejects a prerelease version even when GitHub labels it stable', async () => {
  const metadata = release('v1.2.3-rc.1');
  assert.equal(metadata.draft, false);
  assert.equal(metadata.prerelease, false);
  const { request } = fixture(metadata);
  await assert.rejects(resolveRelease({ tag: '', fetch: request }));
});

test('a selected tag must be canonical semver rather than a mutable alias or malformed version', async (t) => {
  for (const name of ['latest', '1.2.3', 'v01.2.3', 'v1.2.3-01', 'v1.2.3\n', 'v1.2.3/other']) {
    await t.test(JSON.stringify(name), async () => {
      const { request } = fixture(release(name));
      await assert.rejects(resolveRelease({ fetch: request }));
    });
  }
});

test('explicit selection rejects drafts and mismatched API tags without falling back to latest', async (t) => {
  for (const metadata of [{ ...release(), draft: true }, release('v9.9.9')]) {
    await t.test(metadata.draft ? 'draft' : 'mismatched tag', async () => {
      const { request, calls } = fixture(release(), { [tagPath(tag)]: metadata });
      await assert.rejects(resolveRelease({ tag, fetch: request }));
      assert.ok(calls.every((url) => !url.endsWith('/releases/latest')));
    });
  }
});

test('tag overrides reject non-string values instead of silently choosing latest', async () => {
  for (const invalid of [null, 0, false, [], {}, new String(tag)]) {
    const { request } = fixture();
    await assert.rejects(resolveRelease({ tag: invalid, fetch: request }));
  }
});

test('HTTP failures at release, ref, and annotated-tag endpoints reject without fallback', async (t) => {
  for (const status of [401, 403, 404, 429, 500]) {
    for (const stage of ['release', 'ref', 'annotation']) {
      await t.test(`${stage}: HTTP ${status}`, async () => {
        const failedPath = stage === 'release' ? tagPath(tag)
          : stage === 'ref' ? refPath(tag) : `/git/tags/${annotation}`;
        const { request, calls } = fixture(release(), {
          [refPath(tag)]: ref(tag, 'tag', annotation),
          [failedPath]: () => json({ message: 'GitHub API request failed' }, status),
        });
        await assert.rejects(resolveRelease({ tag, fetch: request }));
        assert.equal(calls.filter((url) => url === `${api}${failedPath}`).length, 1);
        assert.ok(calls.every((url) => !url.endsWith('/releases/latest')));
      });
    }
  }
});

test('network errors and malformed successful JSON never produce release pins', async (t) => {
  for (const stage of ['release', 'ref', 'annotation']) {
    for (const failure of ['network', 'json']) {
      await t.test(`${stage}: ${failure}`, async () => {
        const failedPath = stage === 'release' ? '/releases/latest'
          : stage === 'ref' ? refPath(tag) : `/git/tags/${annotation}`;
        const { request } = fixture(release(), {
          [refPath(tag)]: ref(tag, 'tag', annotation),
          [failedPath]: () => {
            if (failure === 'network') throw new Error('Network is offline');
            return new Response('{ broken json', { headers: { 'content-type': 'application/json' } });
          },
        });
        await assert.rejects(resolveRelease({ fetch: request }));
      });
    }
  }
});

test('only a complete lowercase 40-hex commit object can become the revision pin', async (t) => {
  const invalidObjects = [
    undefined, null, {},
    { type: 'tree', sha: commit },
    { type: 'blob', sha: commit },
    { type: 'commit', sha: 'main' },
    { type: 'commit', sha: 'A'.repeat(40) },
    { type: 'commit', sha: 'a'.repeat(39) },
    { type: 'commit', sha: `${commit}\n` },
    { type: 'tag', sha: 'bad-tag-object' },
  ];
  for (const [index, object] of invalidObjects.entries()) {
    for (const stage of ['ref', 'annotation']) {
      await t.test(`${stage}: invalid object ${index}`, async () => {
        const routes = stage === 'ref'
          ? { [refPath(tag)]: { ...ref(), object } }
          : {
            [refPath(tag)]: ref(tag, 'tag', annotation),
            [`/git/tags/${annotation}`]: { ...annotated(annotation, 'commit', commit), object },
          };
        const { request } = fixture(release(), routes);
        await assert.rejects(resolveRelease({ fetch: request }));
      });
    }
  }
});

test('self-referential and cyclic annotated tags terminate without a commit pin', async (t) => {
  const secondAnnotation = 'e'.repeat(40);
  for (const selfReference of [true, false]) {
    await t.test(selfReference ? 'self reference' : 'two-object cycle', async () => {
      const { request, calls } = fixture(release(), {
        [refPath(tag)]: ref(tag, 'tag', annotation),
        [`/git/tags/${annotation}`]: annotated(annotation, 'tag', selfReference ? annotation : secondAnnotation),
        [`/git/tags/${secondAnnotation}`]: annotated(secondAnnotation, 'tag', annotation),
      });
      await assert.rejects(resolveRelease({ fetch: request }));
      assert.ok(calls.length < 100, 'Discovery must terminate before exhausting the fixture budget');
    });
  }
});
