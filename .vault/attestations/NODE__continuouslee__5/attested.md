---
intentId: NODE::continuouslee::5
sourceContentHash: blake3:4b3d80cbd6dd17dd79e1cbaa71e148fa46c982085fc8639324bb49be682be43d
entry_type: attestation
content_hash: WVE2QN3GWCVJSGEGBTGWUELEPUH5LNOD7NMM4WQL7LVZTBZDRDNQ
created_at: 2026-11-30T20:44:59.009966+00:00
updated_at: 2026-11-30T20:44:59.009966+00:00
---
{
  "@context": "https://atomic.dev/ns/ctx.jsonld",
  "@id": "urn:atomic:intent:01M8Q2G98MB3JG1KK60C1M3AZE",
  "@type": "Intent",
  "attributedTo": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q",
  "contentHash": "blake3:5d7f579298a0fbd6ec1315cef73353dc1fccc21ae680cb51c340aebec6befebc",
  "createdAt": "",
  "hasAcceptanceCriterion": [
    {
      "@id": "urn:atomic:ac:01M8Q2G98MB3JG1KK60C1M3AZE-ac-1",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "Separate cargo build --locked --release commands for atomic-cli and libatomic --features node passed; producer package-runtime.mjs staged complete candidate with matching full descriptor 57dcfea85171b61fa59b772fe7b2b93a669e3b21d25ec14d44ce9a6cc6b9e7d2; 9 review/loading tests passed; exact atomic-sherpa-0.0.2.vsix universal and native smoke passed; docs/runtime-rollout.md records checksums and public-release limitation",
      "text": "A side-by-side complete native runtime candidate is packaged using Atomic's producer tooling, includes a CLI from the same checkout, matches nodeatomic's full descriptor, and passes extracted VSIX/runtime smoke checks without consumer regeneration or a native binary in the VSIX. Evidence distinguishes local candidate testing from published-release availability.",
      "verifiedBy": "producer packager and Node review/loading/VSIX tests"
    },
    {
      "@id": "urn:atomic:ac:01M8Q2G98MB3JG1KK60C1M3AZE-ac-2",
      "@type": "AcceptanceCriterion",
      "acStatus": "met",
      "evidence": "User selected Activate after validation; previous registration/profile backups compared identical before approved activation; local-development registration installed and stale profile override removed; registered library loaded with all runtime overrides removed and PATH empty; 6 review tests and exact extracted VSIX real read-only review passed without overrides; human Catalyst restart/host check and public release prerequisites documented, not claimed complete",
      "text": "After explicit activation approval, the previous registration and stale shell override are preserved for rollback, the candidate is registered truthfully as a local build, and no-override runtime discovery plus a real native review succeed. A documented handoff covers restarting Catalyst, human verification of the actual extension host, and the matching producer release prerequisite for external distribution.",
      "verifiedBy": "user activation approval and no-override Node/VSIX validation"
    }
  ],
  "hasConstraint": [
    {
      "@id": "urn:atomic:constraint:01m8q2g98mb3jg1kk60c1m3aze-constraint-1",
      "@type": "Constraint",
      "text": "Keep exact descriptor verification and the artifact-only consumer build boundary. Use a fresh side-by-side runtime directory, retain all old installation files and configuration backups, never label a local candidate an official published release, and do not claim Node smoke establishes Catalyst/Electron compatibility or cross-platform support. Global activation requires explicit approval; pending human host checks remain unmet."
    }
  ],
  "hasScopeIn": [
    {
      "@id": "urn:atomic:scope:01m8q2g98mb3jg1kk60c1m3aze-scope-in-1",
      "@type": "ScopeItem",
      "text": "Local native candidate packaging, producer and extracted VSIX smoke validation, rollout documentation and evidence. User-level runtime registration and removal of the stale ATOMIC_RUNTIME_DIR shell override only after explicit activation approval."
    }
  ],
  "hasScopeOut": [
    {
      "@id": "urn:atomic:scope:01m8q2g98mb3jg1kk60c1m3aze-scope-out-1",
      "@type": "ScopeItem",
      "text": "Intent 4's signed revision; producer Rust source or dispatch fixes; consumer compatibility bypasses; bundling native libraries in the VSIX; publishing releases or tags; external systems; changing Catalyst source or automatically restarting applications; overwriting or deleting previously installed runtimes or system CLI binaries."
    }
  ],
  "hasTask": [
    {
      "@id": "urn:atomic:task:01M8Q2G98MB3JG1KK60C1M3AZE-1",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01M8Q2G98MB3JG1KK60C1M3AZE-ac-1"
      ],
      "taskStatus": "done",
      "text": "Build CLI and Node-enabled libatomic separately in the explicitly selected /Users/leefaus/Projects/atomic checkout; stage a unique side-by-side candidate with the existing producer package-runtime tool; test its descriptor and VSIX boundary.",
      "touchesFile": [
        "README.md"
      ]
    },
    {
      "@id": "urn:atomic:task:01M8Q2G98MB3JG1KK60C1M3AZE-2",
      "@type": "Task",
      "satisfies": [
        "urn:atomic:ac:01M8Q2G98MB3JG1KK60C1M3AZE-ac-2"
      ],
      "taskStatus": "done",
      "text": "Obtain explicit approval before changing /Users/leefaus/.local/state/atomic/install.json or /Users/leefaus/.zprofile; preserve rollback copies and older runtime files, activate only the staged candidate, verify no-override discovery and native review, and document remaining host and release gates.",
      "touchesFile": [
        "README.md"
      ]
    }
  ],
  "humanKey": "NODE::continuouslee::5",
  "priority": "medium",
  "proof": {
    "@type": "DataIntegrityProof",
    "cryptosuite": "eddsa-jcs-2022",
    "proofPurpose": "assertionMethod",
    "proofValue": "ziiJqouZ3tzbPPaauJASGEPGw7r2AUzvfrgFvy9ELtaK92r7oUofy5pZxZ2DXNn1XtqdEFReLWcg9FJw1Lg19UJ5",
    "verificationMethod": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q#key-1"
  },
  "status": "needs-review",
  "title": "Validate review-enabled VSIX with a registered installed runtime",
  "view": "calm-butterfly-0462",
  "why": "Keep NODE::continuouslee::4 and validate how the universal Sherpa VSIX discovers a separately installed review-enabled Atomic runtime in Catalyst. Packaging with LIBATOMIC_ADDON proved only a development override; it did not update the installed runtime or exercise normal editor discovery."
}
