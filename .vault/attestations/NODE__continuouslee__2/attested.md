---
intentId: NODE::continuouslee::2
sourceContentHash: blake3:d4c20e330bb4a9c290477b9cb75c427ff8fcd0178070fcace4315c057e6931a2
entry_type: attestation
content_hash: HX4ABN5ZUS2HZXWMQQ5ZEN5QL3ZKA6P5X5EDLA6QGDAT42WEXKYA
created_at: 2026-10-22T22:17:08.570506+00:00
updated_at: 2026-10-22T22:17:08.570506+00:00
---
{
  "@context": "https://atomic.dev/ns/ctx.jsonld",
  "@id": "urn:atomic:intent:01M5JRFFQ3Z7AMM02D5NVGFAWP",
  "@type": "Intent",
  "attributedTo": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q",
  "contentHash": "blake3:a6780f366f6c580730226d893b5051069bf1ce2a5a135cd5c2bddd6e436de006",
  "createdAt": "",
  "hasAcceptanceCriterion": [
    {
      "@id": "urn:atomic:ac:01M5JRFFQ3Z7AMM02D5NVGFAWP-ac-1",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "LIBATOMIC_ADDON=/Users/leefaus/Projects/atomic/target/debug/liblibatomic.dylib npm run build passed codegen and TypeScript; npm run build:ts passed after implementation. node --test test/dispatch-unit.test.mjs passed 3 tests covering invalid inputs, canonical routing/fields, unchanged response/error identity at a stubbed native boundary and public compile-time required/excluded fields. These are not live native dispatch verification.",
      "text": "The exported repository dispatchTurnEvent API requires agentId, validates malformed event inputs, forwards the canonical request/reference, and preserves native responses and errors. TypeScript build and isolated validation tests pass.",
      "verifiedBy": "TypeScript compiler and dispatch unit tests"
    },
    {
      "@id": "urn:atomic:ac:01M5JRFFQ3Z7AMM02D5NVGFAWP-ac-2",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "LIBATOMIC_ADDON=/Users/leefaus/Projects/atomic/target/debug/liblibatomic.dylib npm test rebuilds descriptor codecs/TypeScript and passes: 50 tests, 48 passed, 0 failed, 2 skipped (installation-directory discovery tests require ATOMIC_RUNTIME_DIR). Native dispatch tests exercise session_start/turn_start/pre_tool_use/post_tool_use/turn_end/session_end, real tool file recording/hash/view/files, already-active warnings, recorded bytes/history/metadata, explicit repository routing despite another resolved reference, unknown-agent error preservation and invalid repository errors. CLI provenance trace independently verifies the stored activity/session/agent/generated-change identities. session_end retains the agent view for review, as documented. Producer supplied by parent; no native build run here.",
      "text": "Native lifecycle tests exercise session/turn start, tool events, recording and session end, including provenance, view/change responses, warnings, explicit repository routing and native errors against the producer's Node-enabled runtime.\n\nThe earlier missing-dispatch gate was resolved by the parent's rebuilt producer for ATOM::continuouslee::185. Consumer integration tests were corrected to request the already-active warning during a turn, compare stored provenance through the installed CLI's provenance trace command, and expect session end to retain the session view rather than restore the parent. Full native verification now passes.",
      "verifiedBy": "Full native package suite with producer-supplied macOS ARM64 Node-enabled libatomic"
    },
    {
      "@id": "urn:atomic:ac:01M5JRFFQ3Z7AMM02D5NVGFAWP-ac-3",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "README Turn lifecycle and provenance section documents dispatchTurnEvent, DispatchTurnEventOptions, TurnEventBody, caller identity, required agent/session/event/timestamp, rawJson bytes, warnings/outcomes, no CLI/RPC fallback and producer requirement; supported-method list includes DispatchTurnEvent. Public consumer type test passes.",
      "text": "README documents the typed dispatch API and supported method, including runtime requirements and caller-supplied identity.",
      "verifiedBy": "API documentation review against compiled declarations"
    },
    {
      "@id": "urn:atomic:ac:01M5JRFFQ3Z7AMM02D5NVGFAWP-ac-4",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "LIBATOMIC_ADDON=/Users/leefaus/Projects/atomic/target/debug/liblibatomic.dylib npm test rebuilt dist/codecs/types and passed 51 tests: 49 passed, 0 failed, 2 ATOMIC_RUNTIME_DIR-dependent skips. The public helper test runs in an isolated child with PATH empty, all runtime overrides removed and process.dlopen trapped; valid/frozen events and decoded Long timestamps validate synchronously, encoded input bytes remain unchanged, malformed event/session/parent/timestamp/rawJson values throw TypeError and native load count remains zero. Existing dispatch method/native lifecycle/provenance/error tests still pass. Public type test verifies (event: TurnEventBody) => void. README documents preflight before durable acceptance and explicitly excludes authorization/reservation. Existing validator renamed/exported and dispatch reuses it; no second implementation or RPC added.",
      "text": "Public validateTurnEvent reuses the dispatch event validator as a synchronous, non-mutating no-runtime preflight so receivers can reject invalid event bodies before durable acceptance. It is documented as neither authorization nor reservation; no duplicate validator or RPC is introduced. No-native helper tests, existing method tests and the full native suite pass.",
      "verifiedBy": "Full package suite and isolated no-runtime helper test"
    }
  ],
  "hasConstraint": [
    {
      "@id": "urn:atomic:constraint:01m5jrffq3z7amm02d5nvgfawp-constraint-1",
      "@type": "Constraint",
      "text": "Preserve all pre-existing and untracked sources. Reuse this assigned intent and current view. Never add/record or execute CLI operations under test; CLI use in tests is restricted to temporary fixture initialization/history comparison. Select the runtime explicitly with LIBATOMIC_ADDON. Do not attest unmet native acceptance criteria."
    }
  ],
  "hasScopeIn": [
    {
      "@id": "urn:atomic:scope:01m5jrffq3z7amm02d5nvgfawp-scope-in-1",
      "@type": "ScopeItem",
      "text": "TypeScript wrapper/exports, descriptor-driven codec inclusion, consumer tests and README."
    }
  ],
  "hasScopeOut": [
    {
      "@id": "urn:atomic:scope:01m5jrffq3z7amm02d5nvgfawp-scope-out-1",
      "@type": "ScopeItem",
      "text": "Native code, Cargo builds, RPC transports/fallbacks, external repository edits and runtime source discovery."
    }
  ],
  "hasTask": [
    {
      "@id": "urn:atomic:task:01M5JRFFQ3Z7AMM02D5NVGFAWP-1",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01M5JRFFQ3Z7AMM02D5NVGFAWP-ac-1"
      ],
      "taskStatus": "done",
      "text": "Generate dispatch codecs from the producer descriptor and implement/export the typed wrapper and input tests.",
      "touchesFile": [
        "ts/repository.ts",
        "ts/index.ts",
        "scripts/generate-proto.mjs",
        "test/dispatch-unit.test.mjs"
      ]
    },
    {
      "@id": "urn:atomic:task:01M5JRFFQ3Z7AMM02D5NVGFAWP-2",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01M5JRFFQ3Z7AMM02D5NVGFAWP-ac-2"
      ],
      "taskStatus": "done",
      "text": "Exercise native lifecycle recording in temporary repositories after the producer artifact is ready; report a blocked gate rather than claim success with an old artifact.",
      "touchesFile": [
        "test/dispatch.test.mjs"
      ]
    },
    {
      "@id": "urn:atomic:task:01M5JRFFQ3Z7AMM02D5NVGFAWP-3",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01M5JRFFQ3Z7AMM02D5NVGFAWP-ac-3"
      ],
      "taskStatus": "done",
      "text": "Document the public API and supported-method list.",
      "touchesFile": [
        "README.md"
      ]
    },
    {
      "@id": "urn:atomic:task:01M5JRFFQ3Z7AMM02D5NVGFAWP-4",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01M5JRFFQ3Z7AMM02D5NVGFAWP-ac-4"
      ],
      "taskStatus": "done",
      "text": "Export the existing validator, reuse it from dispatchTurnEvent, document the preflight boundary, add no-runtime/non-mutation/type checks, rebuild dist and rerun the native package suite.",
      "touchesFile": [
        "ts/repository.ts",
        "ts/index.ts",
        "test/dispatch-unit.test.mjs",
        "README.md"
      ]
    }
  ],
  "humanKey": "NODE::continuouslee::2",
  "priority": "medium",
  "proof": {
    "@type": "DataIntegrityProof",
    "cryptosuite": "eddsa-jcs-2022",
    "proofPurpose": "assertionMethod",
    "proofValue": "z4bXbyxHkMnwepw81Mys4TcUFGVgq6wm3ZbeAfgb2c6JUsX5psE96hFsicPBafXdG4UdRgd3hFnWpv8dxcnmb7QZu",
    "verificationMethod": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q#key-1"
  },
  "status": "needs-review",
  "title": "Expose typed repository turn dispatch in nodeatomic",
  "view": "dev",
  "why": "Reactor needs typed, in-process turn lifecycle dispatch with the canonical Atomic provenance behavior, without CLI operations or a second transport."
}
