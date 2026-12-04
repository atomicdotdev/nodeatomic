---
author: continuouslee
created_by: continuouslee <lee@atomic.dev>
goals: []
id: NODE::continuouslee::4
priority: medium
project: NODE
seq: 4
status: needs-review
title: Import libatomic review generation contract and native build
uid: 01M8PWBM31R526H7A834Y9XVRA
view: odd-cherry-ebc8
entry_type: intent
content_hash: LJZXC233VYQXGVV3OT3E4ZMLZH5HTQ3FZ2MXKI75QPTQUXTAKL6A
created_at: 2026-11-30T19:51:44.884182+00:00
updated_at: 2026-11-30T19:51:44.884182+00:00
---
:::why
The Atomic producer now exposes recorded-source review generation through ReviewService rather than the retired triage review endpoint. nodeatomic does not generate those messages or expose this read-only operation, preventing Node consumers from using the new review process.
:::

:::acceptance-criterion{#01M8PWBM31R526H7A834Y9XVRA-ac-1 status=met verifiedBy="cargo build and consumer build" evidence="cargo build --locked -p libatomic --features node in /Users/leefaus/Projects/atomic succeeded; env -u ATOMIC_RUNTIME_DIR LIBATOMIC_ADDON=/Users/leefaus/Projects/atomic/target/debug/liblibatomic.dylib npm run build regenerated codecs and descriptor SHA-256 57dcfea85171b61fa59b772fe7b2b93a669e3b21d25ec14d44ce9a6cc6b9e7d2 and compiled TypeScript"}
A Node-enabled libatomic artifact from the explicitly selected Atomic checkout regenerates the consumer codecs and full descriptor fingerprint together, and TypeScript builds successfully.
:::

:::acceptance-criterion{#01M8PWBM31R526H7A834Y9XVRA-ac-2 status=met verifiedBy="test/review-unit.test.mjs and test/review.test.mjs" evidence="env -u ATOMIC_RUNTIME_DIR LIBATOMIC_ADDON=/Users/leefaus/Projects/atomic/target/debug/liblibatomic.dylib node --test test/review-unit.test.mjs test/review.test.mjs: 6 passed, 0 failed; routing, canonical selectors/session, exact payload/schema and pins, optional empty bytes, type exports, unchanged native errors, recorded-source analysis and byte-identical databases verified"}
The public repository review wrapper calls GenerateReview in-process with client-owned repository routing, forwards canonical selectors, explicit session context and JSON bytes without mutation, and returns the native versioned report unchanged. Unit/type tests cover routing, optional empty bytes, errors and report pins; native integration verifies recorded-source generation and read-only behavior.
:::

:::task{#01M8PWBM31R526H7A834Y9XVRA-1 status=done criteria=01M8PWBM31R526H7A834Y9XVRA-ac-1}
Build the producer separately with its node feature and regenerate review messages alongside the descriptor fingerprint using the existing generator.
::file-ref{path=scripts/generate-proto.mjs}
:::

:::task{#01M8PWBM31R526H7A834Y9XVRA-2 status=done criteria=01M8PWBM31R526H7A834Y9XVRA-ac-2}
Expose generateReview and generated option/response types, document the producer requirement and envelope contract, and add unit, type and native integration coverage.
::file-ref{path=ts/repository.ts}
::file-ref{path=ts/index.ts}
::file-ref{path=test/review.test.mjs}
::file-ref{path=test/review-unit.test.mjs}
::file-ref{path=README.md}
:::

:::scope-in
Consumer review generation, public TypeScript exports, tests and documentation; explicitly selected local producer build artifacts for validation.
:::

:::scope-out
Producer Rust source changes, CLI fallback, network transports, review signing/approval/publication, reviewer grants, handwritten report ASTs, and unrelated native dispatch fixes. No global runtime installation changes.
:::

:::constraint
Keep the existing artifact-only consumer build boundary: no automatic Cargo or sibling-checkout discovery. Preserve missing versus empty JSON bytes, exact native errors and versioned report payloads including schema and source verification pins. Never infer session context from process environment in the wrapper. Generation must remain read-only; existing work must not be discarded.
:::

## Validation and handoff

Producer: explicitly built /Users/leefaus/Projects/atomic (v0.22.1 checkout at e55b6c0f0ff7e9eb2feb9911210a59e2c1452882), using cargo build --locked -p libatomic --features node. No producer Rust source or global runtime installation changes. Consumer codecs/types and full fingerprint were regenerated together; dist was rebuilt.

Focused review suite: 6 passed, 0 failed. Native coverage exercises latest/default and full/prefix change selectors, recorded view snapshots, source/destination comparisons, instance-owned routing across two repositories, report source/state/membership/conformance inventory pins, byte-identical database preservation, untouched dirty source and no created session store. Unit/type coverage exercises all canonical selector fields, explicit session context, absence versus empty JSON documents, opaque future schema/payload bytes and unchanged native error identity.

Full suite command: env -u ATOMIC_RUNTIME_DIR LIBATOMIC_ADDON=/Users/leefaus/Projects/atomic/target/debug/liblibatomic.dylib ATOMIC_BIN=/Users/leefaus/Projects/atomic/target/release/atomic npm test. Result: 64 tests, 60 passed, 2 failed, 2 skipped. Both failures are in test/dispatch.test.mjs: the selected producer rejects /atomic.ProvenanceService/DispatchTurnEvent as an unsupported local method. Those existing lifecycle tests remain unchanged; unrelated native dispatch fixes are explicitly outside this intent. The two loading tests require ATOMIC_RUNTIME_DIR and were skipped for this explicit development-addon run. Full-suite green status is NOT claimed.
