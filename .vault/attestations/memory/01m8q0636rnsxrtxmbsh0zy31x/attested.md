---
memoryId: 01m8q0636rnsxrtxmbsh0zy31x
sourceContentHash: blake3:8173ad2f64e1337d507972fbda9e162f75b38386d6c8e6f08d607b7f35dc5e9a
entry_type: attestation
content_hash: JT6WSNJATLYVSMQGJRTTDSJIULGD7FTENWLOPOYYZHDGPI4K5NAA
created_at: 2026-11-30T19:51:24.703077+00:00
updated_at: 2026-11-30T19:51:24.703077+00:00
---
{
  "@context": "https://atomic.dev/ns/ctx.jsonld",
  "@id": "urn:atomic:memory:01m8q0636rnsxrtxmbsh0zy31x",
  "@type": "Memory",
  "attributedTo": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q",
  "contentHash": "blake3:558081275b28cecdd58c48d927d61d76e2b5492908e6ef700fc4c15e9c3a8aa2",
  "createdAt": "2026-11-30T19:51:21Z",
  "derivedFrom": [
    "urn:atomic:ac:01M8PWBM31R526H7A834Y9XVRA-ac-1",
    "urn:atomic:intent:01M8PWBM31R526H7A834Y9XVRA"
  ],
  "memoryKind": "context",
  "proof": {
    "@type": "DataIntegrityProof",
    "cryptosuite": "eddsa-jcs-2022",
    "proofPurpose": "assertionMethod",
    "proofValue": "z4VeKts9t95HVW5zVnweBt7HLafnzw2ztu9UGEhkzE3Fs2F2rnDPiiqoMPnhetbtNhZQrxAWmQ2dvcPBDPgtPQUac",
    "verificationMethod": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q#key-1"
  },
  "status": "active",
  "text": "A matching full protobuf descriptor proves wire-contract equality, not that every described method has LocalService dispatch. The Node-enabled Atomic v0.22.1 checkout at e55b6c0f0ff7e9eb2feb9911210a59e2c1452882 exposes GenerateReview successfully but rejects /atomic.ProvenanceService/DispatchTurnEvent as unsupported even though its lifecycle messages can be generated. NODE::continuouslee::4 review tests pass, while the unchanged two native lifecycle tests fail. Retain operation-specific native integration coverage and report this producer limitation rather than bypassing the fingerprint, silently skipping lifecycle tests or adding a client CLI fallback."
}
