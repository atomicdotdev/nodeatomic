---
intentId: NODE::continuouslee::6
sourceContentHash: blake3:f2cc1a50975c0db23636d091c1c921f6111567362619add79a75c861e4b78b8b
entry_type: attestation
content_hash: BXKIAV2X5RTAU4ENK6TPNHGWS4S5UOV7OGUR7V4XY6C22XC3ATYQ
created_at: 2026-12-01T21:52:02.607518+00:00
updated_at: 2026-12-01T21:52:02.607518+00:00
---
{
  "@context": "https://atomic.dev/ns/ctx.jsonld",
  "@id": "urn:atomic:intent:01M8SQV1SXB8CWTQGF3V0HG5E9",
  "@type": "Intent",
  "attributedTo": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q",
  "contentHash": "blake3:e871ea492615be8a0308c6da8608da32badde757f796fd2351883f3d3f0cdc06",
  "createdAt": "",
  "hasAcceptanceCriterion": [
    {
      "@id": "urn:atomic:ac:01M8SQV1SXB8CWTQGF3V0HG5E9-ac-1",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "npm run build regenerated canonical codecs/types and the full descriptor fingerprint from the explicitly supplied new libatomic addon, then passed strict tsc. ReviewService message/enum traversal requires all eight supported operations and imports their transitive closure. AtomicRepository and package exports now cover generateReview, renderReview, prepareSourceReview, openReview, getReview, approveReview, inspectReviews and cancelReviewJob. Frozen-input wire tests prove outer/nested client routing and source/review/job argument ownership; live tests confirm native client-scoped reads without database mutation.",
      "text": "The generator imports the full supported ReviewService message closure from an explicitly supplied producer descriptor and regenerates matching codecs/types/fingerprint. AtomicRepository and the public package export typed wrappers for generate, render, source preparation, pinned open/get, explicit approval, inspection and legacy cleanup. Repository routing belongs to the client, including nested render selections; supplied options are not mutated.",
      "verifiedBy": "descriptor reflection, TypeScript build, wire and live native tests"
    },
    {
      "@id": "urn:atomic:ac:01M8SQV1SXB8CWTQGF3V0HG5E9-ac-2",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "All 15 review-specific tests pass. Tests preserve byte envelopes including uint64 JSON above Number.MAX_SAFE_INTEGER and invalid UTF-8 for native admission; native errors keep identity and no extra requests/retries occur. Malformed JS rejects before native loading. Public types require caller-owned UUID metadata, literal confirm true, explicit identity and both revision pins for approval. Live native tests reject incomplete or stale judgments, approve only after fixture authoring/sync, reuse the signed approval on exact replay, refuse changed-input request-ID reuse and verify the completed implementation signature/source freshness. No JavaScript keys, CLI review fallback, automatic identity/consent or session inference was added.",
      "text": "Wrappers preserve schema-tagged payloads and native errors without JSON reconstruction, schema rewriting, semantic judgments, automatic retries or inferred session/identity/consent. Mutations require caller-owned request metadata; approval requires explicit identity, exact subject/review revision pins and literal human confirmation. Malformed JS input fails before native loading. Signing, source freshness, finding acceptance, leases and cleanup ownership remain native authority.",
      "verifiedBy": "review unit/type checks and isolated native approval workflow"
    },
    {
      "@id": "urn:atomic:ac:01M8SQV1SXB8CWTQGF3V0HG5E9-ac-3",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "npm test rebuilt successfully and ran 73 tests: 69 passed, 2 failed, 2 skipped. All 15 review tests passed (2 reflection/codegen, 9 unit/type/wire, 2 native generation, 2 native workflow). The two failures are the pre-existing unsupported /atomic.ProvenanceService/DispatchTurnEvent producer route, independently reproduced in dispatch.test.mjs before the full run; no test suppression, CLI fallback or producer edits were made. Two installed-runtime discovery tests skip because validation supplied LIBATOMIC_ADDON rather than a complete ATOMIC_RUNTIME_DIR installation. Tests used the new producer debug addon/CLI explicitly; no Cargo invocation, runtime installation/replacement, external project changes or VS Code UI changes. README and runtime-rollout docs cover the complete API, opaque subjects, stored/displayed pins, stable retry metadata, consent, compatibility, and remaining producer limitation. Cross-platform/Electron and installed-runtime rollout were not exercised.",
      "text": "Unit/wire and TypeScript consumer tests cover every new wrapper, routing, opaque bytes, unchanged inputs, mutation metadata, approval requirements and native error propagation. Real-addon tests exercise preparation/open/get/render/inspection and explicit approval/replay with isolated test credentials and stale-review refusal. The package build and available full suite pass, or limits are reported honestly. Documentation gives the complete editor-facing flow and compatibility requirements.",
      "verifiedBy": "full npm build/test run against explicit prebuilt producer artifacts"
    }
  ],
  "hasConstraint": [
    {
      "@id": "urn:atomic:constraint:01m8sqv1sxb8cwtqgf3v0hg5e9-constraint-1",
      "@type": "Constraint",
      "text": "Keep all workflow, signing and integrity enforcement in libatomic. Do not deserialize/reserialize authority-bearing subject bytes through JavaScript numbers or derive a passing judgment from analysis. Never generate request IDs or human consent implicitly; preserve exact retry inputs. Do not weaken runtime descriptor/integrity checks or alter unrelated user work."
    }
  ],
  "hasScopeIn": [
    {
      "@id": "urn:atomic:scope:01m8sqv1sxb8cwtqgf3v0hg5e9-scope-in-1",
      "@type": "ScopeItem",
      "text": "nodeatomic generation, TypeScript wrappers/exports, consumer tests and documentation. Use the explicitly built adjacent libatomic addon and CLI for code generation and disposable integration fixtures."
    }
  ],
  "hasScopeOut": [
    {
      "@id": "urn:atomic:scope:01m8sqv1sxb8cwtqgf3v0hg5e9-scope-out-1",
      "@type": "ScopeItem",
      "text": "No producer Rust changes or Cargo invocation from this consumer, no installed/native runtime replacement, no VS Code/Catalyst UI changes, no release publishing, credential/grant provisioning outside disposable test fixtures, or actual approval of the agent's own implementation."
    }
  ],
  "hasTask": [
    {
      "@id": "urn:atomic:task:01M8SQV1SXB8CWTQGF3V0HG5E9-1",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01M8SQV1SXB8CWTQGF3V0HG5E9-ac-1"
      ],
      "taskStatus": "done",
      "text": "Generate all supported review messages from the new producer descriptor and add thin canonical wrappers/public exports.",
      "touchesFile": [
        "scripts/generate-proto.mjs",
        "scripts/review-contract.mjs",
        "ts/repository.ts",
        "ts/index.ts"
      ]
    },
    {
      "@id": "urn:atomic:task:01M8SQV1SXB8CWTQGF3V0HG5E9-2",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01M8SQV1SXB8CWTQGF3V0HG5E9-ac-2"
      ],
      "taskStatus": "done",
      "text": "Add shape-only preflight, client-owned routing, exact byte forwarding and explicit mutation/approval contracts without reproducing native workflow policy.",
      "touchesFile": [
        "ts/repository.ts",
        "test/review-unit.test.mjs"
      ]
    },
    {
      "@id": "urn:atomic:task:01M8SQV1SXB8CWTQGF3V0HG5E9-3",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01M8SQV1SXB8CWTQGF3V0HG5E9-ac-3"
      ],
      "taskStatus": "done",
      "text": "Test mocked wire forwarding, public TypeScript types and real native review operations; document the VS Code-facing API and producer/runtime requirements.",
      "touchesFile": [
        "test/review-unit.test.mjs",
        "test/review.test.mjs",
        "test/review-contract.test.mjs",
        "test/review-workflow.test.mjs",
        "README.md"
      ]
    }
  ],
  "humanKey": "NODE::continuouslee::6",
  "priority": "medium",
  "proof": {
    "@type": "DataIntegrityProof",
    "cryptosuite": "eddsa-jcs-2022",
    "proofPurpose": "assertionMethod",
    "proofValue": "zMNs96mDqsiVEM3zFHzM5cUuWEcypf1BZD3Enpffvd38RyyQu3BeiBCPq9TYtwrAiE2SE7mGwHbrPF9jRHFc2ZeH",
    "verificationMethod": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q#key-1"
  },
  "status": "needs-review",
  "title": "Expose complete libatomic review workflow in typed Node bindings",
  "view": "cool-cloud-4e65",
  "why": "libatomic now exposes the complete review workflow, but nodeatomic generates only its earlier report-generation messages and wrapper. Editor consumers need thin, typed access to the full native surface without a CLI subprocess, duplicated workflow policy, JavaScript signing, or loss of pinned evidence bytes and explicit human consent."
}
