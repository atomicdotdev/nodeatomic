---
author: continuouslee
created_by: continuouslee <lee@atomic.dev>
goals: []
id: NODE::continuouslee::6
priority: medium
project: NODE
seq: 6
status: needs-review
title: Expose complete libatomic review workflow in typed Node bindings
uid: 01M8SQV1SXB8CWTQGF3V0HG5E9
view: cool-cloud-4e65
entry_type: intent
content_hash: BWEZPQCLWBFEF6RBGED6JM46WAZD74QX4FAVOEGPNNGOFH5EPTHQ
created_at: 2026-12-01T21:51:56.505780+00:00
updated_at: 2026-12-01T21:51:56.505780+00:00
---
:::why
libatomic now exposes the complete review workflow, but nodeatomic generates only its earlier report-generation messages and wrapper. Editor consumers need thin, typed access to the full native surface without a CLI subprocess, duplicated workflow policy, JavaScript signing, or loss of pinned evidence bytes and explicit human consent.
:::

:::acceptance-criterion{#01M8SQV1SXB8CWTQGF3V0HG5E9-ac-1 status=met verifiedBy="descriptor reflection, TypeScript build, wire and live native tests" evidence="npm run build regenerated canonical codecs/types and the full descriptor fingerprint from the explicitly supplied new libatomic addon, then passed strict tsc. ReviewService message/enum traversal requires all eight supported operations and imports their transitive closure. AtomicRepository and package exports now cover generateReview, renderReview, prepareSourceReview, openReview, getReview, approveReview, inspectReviews and cancelReviewJob. Frozen-input wire tests prove outer/nested client routing and source/review/job argument ownership; live tests confirm native client-scoped reads without database mutation."}
The generator imports the full supported ReviewService message closure from an explicitly supplied producer descriptor and regenerates matching codecs/types/fingerprint. AtomicRepository and the public package export typed wrappers for generate, render, source preparation, pinned open/get, explicit approval, inspection and legacy cleanup. Repository routing belongs to the client, including nested render selections; supplied options are not mutated.
:::

:::acceptance-criterion{#01M8SQV1SXB8CWTQGF3V0HG5E9-ac-2 status=met verifiedBy="review unit/type checks and isolated native approval workflow" evidence="All 15 review-specific tests pass. Tests preserve byte envelopes including uint64 JSON above Number.MAX_SAFE_INTEGER and invalid UTF-8 for native admission; native errors keep identity and no extra requests/retries occur. Malformed JS rejects before native loading. Public types require caller-owned UUID metadata, literal confirm true, explicit identity and both revision pins for approval. Live native tests reject incomplete or stale judgments, approve only after fixture authoring/sync, reuse the signed approval on exact replay, refuse changed-input request-ID reuse and verify the completed implementation signature/source freshness. No JavaScript keys, CLI review fallback, automatic identity/consent or session inference was added."}
Wrappers preserve schema-tagged payloads and native errors without JSON reconstruction, schema rewriting, semantic judgments, automatic retries or inferred session/identity/consent. Mutations require caller-owned request metadata; approval requires explicit identity, exact subject/review revision pins and literal human confirmation. Malformed JS input fails before native loading. Signing, source freshness, finding acceptance, leases and cleanup ownership remain native authority.
:::

:::acceptance-criterion{#01M8SQV1SXB8CWTQGF3V0HG5E9-ac-3 status=met verifiedBy="full npm build/test run against explicit prebuilt producer artifacts" evidence="npm test rebuilt successfully and ran 73 tests: 69 passed, 2 failed, 2 skipped. All 15 review tests passed (2 reflection/codegen, 9 unit/type/wire, 2 native generation, 2 native workflow). The two failures are the pre-existing unsupported /atomic.ProvenanceService/DispatchTurnEvent producer route, independently reproduced in dispatch.test.mjs before the full run; no test suppression, CLI fallback or producer edits were made. Two installed-runtime discovery tests skip because validation supplied LIBATOMIC_ADDON rather than a complete ATOMIC_RUNTIME_DIR installation. Tests used the new producer debug addon/CLI explicitly; no Cargo invocation, runtime installation/replacement, external project changes or VS Code UI changes. README and runtime-rollout docs cover the complete API, opaque subjects, stored/displayed pins, stable retry metadata, consent, compatibility, and remaining producer limitation. Cross-platform/Electron and installed-runtime rollout were not exercised."}
Unit/wire and TypeScript consumer tests cover every new wrapper, routing, opaque bytes, unchanged inputs, mutation metadata, approval requirements and native error propagation. Real-addon tests exercise preparation/open/get/render/inspection and explicit approval/replay with isolated test credentials and stale-review refusal. The package build and available full suite pass, or limits are reported honestly. Documentation gives the complete editor-facing flow and compatibility requirements.
:::

:::task{#01M8SQV1SXB8CWTQGF3V0HG5E9-1 status=done criteria=01M8SQV1SXB8CWTQGF3V0HG5E9-ac-1}
Generate all supported review messages from the new producer descriptor and add thin canonical wrappers/public exports.
::file-ref{path=scripts/generate-proto.mjs}
::file-ref{path=scripts/review-contract.mjs}
::file-ref{path=ts/repository.ts}
::file-ref{path=ts/index.ts}
:::

:::task{#01M8SQV1SXB8CWTQGF3V0HG5E9-2 status=done criteria=01M8SQV1SXB8CWTQGF3V0HG5E9-ac-2}
Add shape-only preflight, client-owned routing, exact byte forwarding and explicit mutation/approval contracts without reproducing native workflow policy.
::file-ref{path=ts/repository.ts}
::file-ref{path=test/review-unit.test.mjs}
:::

:::task{#01M8SQV1SXB8CWTQGF3V0HG5E9-3 status=done criteria=01M8SQV1SXB8CWTQGF3V0HG5E9-ac-3}
Test mocked wire forwarding, public TypeScript types and real native review operations; document the VS Code-facing API and producer/runtime requirements.
::file-ref{path=test/review-unit.test.mjs}
::file-ref{path=test/review.test.mjs}
::file-ref{path=test/review-contract.test.mjs}
::file-ref{path=test/review-workflow.test.mjs}
::file-ref{path=README.md}
:::

:::scope-in
nodeatomic generation, TypeScript wrappers/exports, consumer tests and documentation. Use the explicitly built adjacent libatomic addon and CLI for code generation and disposable integration fixtures.
:::

:::scope-out
No producer Rust changes or Cargo invocation from this consumer, no installed/native runtime replacement, no VS Code/Catalyst UI changes, no release publishing, credential/grant provisioning outside disposable test fixtures, or actual approval of the agent's own implementation.
:::

:::constraint
Keep all workflow, signing and integrity enforcement in libatomic. Do not deserialize/reserialize authority-bearing subject bytes through JavaScript numbers or derive a passing judgment from analysis. Never generate request IDs or human consent implicitly; preserve exact retry inputs. Do not weaken runtime descriptor/integrity checks or alter unrelated user work.
:::
