---
intentId: NODE::continuouslee::4
sourceContentHash: blake3:ef81630748b16932c2ba611192ee48102e745ec3eb600d225d0eff8e6f65abbc
entry_type: attestation
content_hash: IGKFFPQ4GTNTV65JPAPG4SMIZ6DOWFZDJK6P5EZSOP4OE34EFIQA
created_at: 2026-11-30T19:51:49.937244+00:00
updated_at: 2026-11-30T19:51:49.937244+00:00
---
{
  "@context": "https://atomic.dev/ns/ctx.jsonld",
  "@id": "urn:atomic:intent:01M8PWBM31R526H7A834Y9XVRA",
  "@type": "Intent",
  "attributedTo": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q",
  "contentHash": "blake3:167407b6d0adcd3e564427eeb22db37a176cc0e8d1cabd472b0773ba031d26a9",
  "createdAt": "",
  "hasAcceptanceCriterion": [
    {
      "@id": "urn:atomic:ac:01M8PWBM31R526H7A834Y9XVRA-ac-1",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "cargo build --locked -p libatomic --features node in /Users/leefaus/Projects/atomic succeeded; env -u ATOMIC_RUNTIME_DIR LIBATOMIC_ADDON=/Users/leefaus/Projects/atomic/target/debug/liblibatomic.dylib npm run build regenerated codecs and descriptor SHA-256 57dcfea85171b61fa59b772fe7b2b93a669e3b21d25ec14d44ce9a6cc6b9e7d2 and compiled TypeScript",
      "text": "A Node-enabled libatomic artifact from the explicitly selected Atomic checkout regenerates the consumer codecs and full descriptor fingerprint together, and TypeScript builds successfully.",
      "verifiedBy": "cargo build and consumer build"
    },
    {
      "@id": "urn:atomic:ac:01M8PWBM31R526H7A834Y9XVRA-ac-2",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "env -u ATOMIC_RUNTIME_DIR LIBATOMIC_ADDON=/Users/leefaus/Projects/atomic/target/debug/liblibatomic.dylib node --test test/review-unit.test.mjs test/review.test.mjs: 6 passed, 0 failed; routing, canonical selectors/session, exact payload/schema and pins, optional empty bytes, type exports, unchanged native errors, recorded-source analysis and byte-identical databases verified",
      "text": "The public repository review wrapper calls GenerateReview in-process with client-owned repository routing, forwards canonical selectors, explicit session context and JSON bytes without mutation, and returns the native versioned report unchanged. Unit/type tests cover routing, optional empty bytes, errors and report pins; native integration verifies recorded-source generation and read-only behavior.",
      "verifiedBy": "test/review-unit.test.mjs and test/review.test.mjs"
    }
  ],
  "hasConstraint": [
    {
      "@id": "urn:atomic:constraint:01m8pwbm31r526h7a834y9xvra-constraint-1",
      "@type": "Constraint",
      "text": "Keep the existing artifact-only consumer build boundary: no automatic Cargo or sibling-checkout discovery. Preserve missing versus empty JSON bytes, exact native errors and versioned report payloads including schema and source verification pins. Never infer session context from process environment in the wrapper. Generation must remain read-only; existing work must not be discarded."
    }
  ],
  "hasScopeIn": [
    {
      "@id": "urn:atomic:scope:01m8pwbm31r526h7a834y9xvra-scope-in-1",
      "@type": "ScopeItem",
      "text": "Consumer review generation, public TypeScript exports, tests and documentation; explicitly selected local producer build artifacts for validation."
    }
  ],
  "hasScopeOut": [
    {
      "@id": "urn:atomic:scope:01m8pwbm31r526h7a834y9xvra-scope-out-1",
      "@type": "ScopeItem",
      "text": "Producer Rust source changes, CLI fallback, network transports, review signing/approval/publication, reviewer grants, handwritten report ASTs, and unrelated native dispatch fixes. No global runtime installation changes."
    }
  ],
  "hasTask": [
    {
      "@id": "urn:atomic:task:01M8PWBM31R526H7A834Y9XVRA-1",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01M8PWBM31R526H7A834Y9XVRA-ac-1"
      ],
      "taskStatus": "done",
      "text": "Build the producer separately with its node feature and regenerate review messages alongside the descriptor fingerprint using the existing generator.",
      "touchesFile": [
        "scripts/generate-proto.mjs"
      ]
    },
    {
      "@id": "urn:atomic:task:01M8PWBM31R526H7A834Y9XVRA-2",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01M8PWBM31R526H7A834Y9XVRA-ac-2"
      ],
      "taskStatus": "done",
      "text": "Expose generateReview and generated option/response types, document the producer requirement and envelope contract, and add unit, type and native integration coverage.",
      "touchesFile": [
        "ts/repository.ts",
        "ts/index.ts",
        "test/review.test.mjs",
        "test/review-unit.test.mjs",
        "README.md"
      ]
    }
  ],
  "humanKey": "NODE::continuouslee::4",
  "priority": "medium",
  "proof": {
    "@type": "DataIntegrityProof",
    "cryptosuite": "eddsa-jcs-2022",
    "proofPurpose": "assertionMethod",
    "proofValue": "z5HyT1qwSzt6jnheLichHzY9XoyhCZg65bSen4uex8scqDQzSyeeraLH8CJT1xH79vDKmDJGCJPLQTCcjtfuwkXUP",
    "verificationMethod": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q#key-1"
  },
  "status": "needs-review",
  "title": "Import libatomic review generation contract and native build",
  "view": "odd-cherry-ebc8",
  "why": "The Atomic producer now exposes recorded-source review generation through ReviewService rather than the retired triage review endpoint. nodeatomic does not generate those messages or expose this read-only operation, preventing Node consumers from using the new review process."
}
