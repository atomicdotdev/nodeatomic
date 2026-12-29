---
intentId: NODE::continuouslee::9
sourceContentHash: blake3:7d5b5d566c42e253a9c59ad08471bd59e5adab3d1da2c276a28b49e76a7c2092
entry_type: attestation
content_hash: DHCQ5GEZOUZQH2423XO7LHROPHZB27JQ65XGYVYKOY32LRA252GA
created_at: 2026-12-24T21:25:47.669267+00:00
updated_at: 2026-12-24T21:25:47.669267+00:00
---
{
  "@context": "https://atomic.dev/ns/ctx.jsonld",
  "@id": "urn:atomic:intent:01MAMYZT1GQD9NGWAT6G6WRFMS",
  "@type": "Intent",
  "attributedTo": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q",
  "contentHash": "blake3:29a838169bccc0281bad446f73cfc90aec879450fa7eda787ae2d24ec83575ba",
  "createdAt": "",
  "hasAcceptanceCriterion": [
    {
      "@id": "urn:atomic:ac:01MAMYZT1GQD9NGWAT6G6WRFMS-ac-1",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "generate:proto + tsc passed; 263/263 unit & compatibility tests including review-contract and runtime-compatibility passed with FindSourceReviews required",
      "text": "Code generation from the rebuilt `libatomic` Node addon imports `FindSourceReviewsRequest`/`FindSourceReviewsResponse` and the updated `PrepareSourceReviewRequest.fresh` and `PrepareSourceReviewResponse.existingReview` fields into `ts/generated/`, and `requireReviewSupport` / `visitReviewService` require `FindSourceReviews` as part of the complete review service.",
      "verifiedBy": "npm run build && npm run test:unit"
    },
    {
      "@id": "urn:atomic:ac:01MAMYZT1GQD9NGWAT6G6WRFMS-ac-2",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "13/13 review unit, type, and native workflow tests passed covering findSourceReviews, prepareSourceReview({ fresh }), existingReview, client routing, and opaque VersionedBytes",
      "text": "`AtomicRepository.findSourceReviews(sourceIntent, options)` and exported types (`FindSourceReviewsOptions`, `FindSourceReviewsResponse`, plus regenerated `PrepareSourceReviewOptions` and `PrepareSourceReviewResponse`) validate JS inputs, enforce client-owned repository routing, preserve opaque `VersionedBytes` payloads, and pass unit, compatibility, and native review workflow tests.",
      "verifiedBy": "node --test test/review-unit.test.mjs test/review-workflow.test.mjs test/review.test.mjs"
    }
  ],
  "hasConstraint": [
    {
      "@id": "urn:atomic:constraint:01mamyzt1gqd9ngwat6g6wrfms-constraint-1",
      "@type": "Constraint",
      "text": "Preserve opaque `VersionedBytes` forwarding without parsing/re-encoding authority-bearing JSON through JS numbers, preserve lazy per-method runtime compatibility and no-RPC `requireReviewSupport()`, and keep client-owned repository routing on every request."
    }
  ],
  "hasScopeIn": [
    {
      "@id": "urn:atomic:scope:01mamyzt1gqd9ngwat6g6wrfms-scope-in-1",
      "@type": "ScopeItem",
      "text": "Protobuf codec/contract regeneration, `ReviewService` contract gating, `AtomicRepository.findSourceReviews` wrapper and exported types, and review/compatibility test coverage in `nodeatomic`."
    }
  ],
  "hasScopeOut": [
    {
      "@id": "urn:atomic:scope:01mamyzt1gqd9ngwat6g6wrfms-scope-out-1",
      "@type": "ScopeItem",
      "text": "Publishing npm packages or release tarballs, modifying unrelated pre-existing working-copy edits (`scripts/release-plan.mjs`, `test/release-plan.test.mjs`, `test/sync-identity-unit.test.mjs`, `README.md`, `package.json`, `package-lock.json`), or changing non-review RPC methods."
    }
  ],
  "hasTask": [
    {
      "@id": "urn:atomic:task:01MAMYZT1GQD9NGWAT6G6WRFMS-1",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01MAMYZT1GQD9NGWAT6G6WRFMS-ac-1"
      ],
      "taskStatus": "done",
      "text": "Update `scripts/review-contract.mjs` and `ts/runtime/compatibility.mjs` to include `FindSourceReviews`, install the rebuilt `libatomic` addon, and regenerate protobuf codecs and runtime contract metadata.",
      "touchesFile": [
        "scripts/review-contract.mjs",
        "ts/runtime/compatibility.mjs",
        "ts/generated/proto.cjs",
        "ts/generated/proto.d.cts",
        "ts/generated/runtime-contract.ts"
      ]
    },
    {
      "@id": "urn:atomic:task:01MAMYZT1GQD9NGWAT6G6WRFMS-2",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01MAMYZT1GQD9NGWAT6G6WRFMS-ac-2"
      ],
      "taskStatus": "done",
      "text": "Add `AtomicRepository.findSourceReviews`, export its types from `ts/index.ts`, and extend unit, compatibility, and native workflow tests.",
      "touchesFile": [
        "ts/repository.ts",
        "ts/index.ts",
        "test/review-unit.test.mjs",
        "test/review-workflow.test.mjs",
        "test/runtime-compatibility.test.mjs"
      ]
    }
  ],
  "humanKey": "NODE::continuouslee::9",
  "priority": "medium",
  "proof": {
    "@type": "DataIntegrityProof",
    "cryptosuite": "eddsa-jcs-2022",
    "proofPurpose": "assertionMethod",
    "proofValue": "z54TVhBaEbg7S5rPGbi9f5u8wULnXdRAYxCMXG9vEmVoy2kZ457qwaJDKUAQ1naC6HLtnaCjicPYDm6HaziEyxV5t",
    "verificationMethod": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q#key-1"
  },
  "status": "needs-review",
  "title": "Expose FindSourceReviews and fresh PrepareSourceReview fields in nodeatomic",
  "view": "holy-creek-f8e9",
  "why": "`libatomic` now exposes `/atomic.ReviewService/FindSourceReviews` and additive `PrepareSourceReview` fields (`fresh` on the request and `existing_review` on the response) so editor clients can share Atomic's retained-review lookup and post-drift fresh-review contract. `nodeatomic` must regenerate its codecs and runtime contract from the rebuilt Node addon and expose typed wrappers for `findSourceReviews` and the updated `prepareSourceReview` surface."
}
