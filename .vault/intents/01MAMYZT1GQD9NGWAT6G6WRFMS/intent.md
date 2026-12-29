---
author: continuouslee
created_by: continuouslee <lee@atomic.dev>
goals: []
id: NODE::continuouslee::9
priority: medium
project: NODE
seq: 9
status: needs-review
title: Expose FindSourceReviews and fresh PrepareSourceReview fields in nodeatomic
uid: 01MAMYZT1GQD9NGWAT6G6WRFMS
view: holy-creek-f8e9
entry_type: intent
content_hash: 4XGRZOVRZ7W35IES3PK2A6YREQYNZR7XW7DBMDV3OPVBPIXJH76A
created_at: 2026-12-24T21:25:47.577877+00:00
updated_at: 2026-12-24T21:25:47.577877+00:00
---
:::why
`libatomic` now exposes `/atomic.ReviewService/FindSourceReviews` and additive `PrepareSourceReview` fields (`fresh` on the request and `existing_review` on the response) so editor clients can share Atomic's retained-review lookup and post-drift fresh-review contract. `nodeatomic` must regenerate its codecs and runtime contract from the rebuilt Node addon and expose typed wrappers for `findSourceReviews` and the updated `prepareSourceReview` surface.
:::

:::acceptance-criterion{#01MAMYZT1GQD9NGWAT6G6WRFMS-ac-1 status=met verifiedBy="npm run build && npm run test:unit" evidence="generate:proto + tsc passed; 263/263 unit & compatibility tests including review-contract and runtime-compatibility passed with FindSourceReviews required"}
Code generation from the rebuilt `libatomic` Node addon imports `FindSourceReviewsRequest`/`FindSourceReviewsResponse` and the updated `PrepareSourceReviewRequest.fresh` and `PrepareSourceReviewResponse.existingReview` fields into `ts/generated/`, and `requireReviewSupport` / `visitReviewService` require `FindSourceReviews` as part of the complete review service.
:::

:::acceptance-criterion{#01MAMYZT1GQD9NGWAT6G6WRFMS-ac-2 status=met verifiedBy="node --test test/review-unit.test.mjs test/review-workflow.test.mjs test/review.test.mjs" evidence="13/13 review unit, type, and native workflow tests passed covering findSourceReviews, prepareSourceReview({ fresh }), existingReview, client routing, and opaque VersionedBytes"}
`AtomicRepository.findSourceReviews(sourceIntent, options)` and exported types (`FindSourceReviewsOptions`, `FindSourceReviewsResponse`, plus regenerated `PrepareSourceReviewOptions` and `PrepareSourceReviewResponse`) validate JS inputs, enforce client-owned repository routing, preserve opaque `VersionedBytes` payloads, and pass unit, compatibility, and native review workflow tests.
:::

:::task{#01MAMYZT1GQD9NGWAT6G6WRFMS-1 status=done criteria=01MAMYZT1GQD9NGWAT6G6WRFMS-ac-1}
Update `scripts/review-contract.mjs` and `ts/runtime/compatibility.mjs` to include `FindSourceReviews`, install the rebuilt `libatomic` addon, and regenerate protobuf codecs and runtime contract metadata.
::file-ref{path=scripts/review-contract.mjs}
::file-ref{path=ts/runtime/compatibility.mjs}
::file-ref{path=ts/generated/proto.cjs}
::file-ref{path=ts/generated/proto.d.cts}
::file-ref{path=ts/generated/runtime-contract.ts}
:::

:::task{#01MAMYZT1GQD9NGWAT6G6WRFMS-2 status=done criteria=01MAMYZT1GQD9NGWAT6G6WRFMS-ac-2}
Add `AtomicRepository.findSourceReviews`, export its types from `ts/index.ts`, and extend unit, compatibility, and native workflow tests.
::file-ref{path=ts/repository.ts}
::file-ref{path=ts/index.ts}
::file-ref{path=test/review-unit.test.mjs}
::file-ref{path=test/review-workflow.test.mjs}
::file-ref{path=test/runtime-compatibility.test.mjs}
:::

:::scope-in
Protobuf codec/contract regeneration, `ReviewService` contract gating, `AtomicRepository.findSourceReviews` wrapper and exported types, and review/compatibility test coverage in `nodeatomic`.
:::

:::scope-out
Publishing npm packages or release tarballs, modifying unrelated pre-existing working-copy edits (`scripts/release-plan.mjs`, `test/release-plan.test.mjs`, `test/sync-identity-unit.test.mjs`, `README.md`, `package.json`, `package-lock.json`), or changing non-review RPC methods.
:::

:::constraint
Preserve opaque `VersionedBytes` forwarding without parsing/re-encoding authority-bearing JSON through JS numbers, preserve lazy per-method runtime compatibility and no-RPC `requireReviewSupport()`, and keep client-owned repository routing on every request.
:::
