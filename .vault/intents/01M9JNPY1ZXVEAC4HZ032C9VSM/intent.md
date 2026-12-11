---
author: continuouslee
created_by: continuouslee <lee@atomic.dev>
goals: []
id: NODE::continuouslee::8
priority: medium
project: NODE
seq: 8
status: backlog
title: Resolve Git stash conflicts while preserving runtime compatibility and sync identity preview
uid: 01M9JNPY1ZXVEAC4HZ032C9VSM
view: holy-creek-f8e9
entry_type: intent
content_hash: AJJHTXUKNYVBDBSX3JWMZK3UHZ3W5EKNHXAQRWTU4PQWB3XOSV4A
created_at: 2026-12-11T13:47:03.119368+00:00
updated_at: 2026-12-11T13:47:03.119368+00:00
---
:::why
Applying stashed sync identity changes onto release left three Git conflicts. The old exact-descriptor runtime code conflicts with upstream method-level compatibility, preventing a valid build.
:::

:::acceptance-criterion{#01M9JNPY1ZXVEAC4HZ032C9VSM-ac-1 status=unmet}
Git has no unmerged paths or conflict markers; generation, TypeScript compilation, runtime compatibility tests and sync identity preview unit tests pass while preserving method-level compatibility and no-RPC review capability checks.
:::

:::task{#01M9JNPY1ZXVEAC4HZ032C9VSM-1 status=open criteria=01M9JNPY1ZXVEAC4HZ032C9VSM-ac-1}
Resolve conflicting runtime imports and generation in favor of upstream compatibility, retain sync identity wrappers, reconcile stashed tests/documentation, verify and stage only resolution-related files.
::file-ref{path=scripts/generate-proto.mjs}
::file-ref{path=ts/native.ts}
::file-ref{path=ts/repository.ts}
::file-ref{path=test/runtime-capability.test.mjs}
::file-ref{path=test/sync-identity-unit.test.mjs}
::file-ref{path=README.md}
:::

:::scope-in
The three conflicted files and directly affected stashed tests and runtime documentation.
:::

:::scope-out
No commit, push, stash deletion, dependency updates, or unrelated working-tree changes.
:::

:::constraint
Preserve upstream lazy method-level runtime compatibility, review lifecycle gating without RPC, and stashed canonical sync identity request allowlisting. Do not restore exact-descriptor-only policy or discard user work.
:::
