---
memoryId: 01m5js94ryqp59ja7vn9ka0my4
sourceContentHash: blake3:f5cbad22ffc05e6917ee9096a184b881c2a24d4b000555a1a29afa25512203a8
entry_type: attestation
content_hash: OK7H345FG7PMBNZAMW5IPHIRL2DHIZZ4XKP4LQQCGOF47F4LUA5Q
created_at: 2026-10-22T21:46:41.755063+00:00
updated_at: 2026-10-22T21:46:41.755063+00:00
---
{
  "@context": "https://atomic.dev/ns/ctx.jsonld",
  "@id": "urn:atomic:memory:01m5js94ryqp59ja7vn9ka0my4",
  "@type": "Memory",
  "attributedTo": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q",
  "contentHash": "blake3:73d30355e8f5d916157caf6b98088ebe86ba26efc7586a005b23eff95adc483b",
  "createdAt": "2026-10-22T21:46:38Z",
  "derivedFrom": [
    "urn:atomic:ac:01M5JRFFQ3Z7AMM02D5NVGFAWP-ac-2",
    "urn:atomic:intent:01M5JRFFQ3Z7AMM02D5NVGFAWP"
  ],
  "memoryKind": "context",
  "proof": {
    "@type": "DataIntegrityProof",
    "cryptosuite": "eddsa-jcs-2022",
    "proofPurpose": "assertionMethod",
    "proofValue": "zd1zobp3U7qhX6ojNvbzzoFMwaeUYLPiWLBDP8txr9vwmLf8HSxynGd2DJfyqK1XwrXkxFa3pivRV3iEUgwwqUwR",
    "verificationMethod": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q#key-1"
  },
  "status": "active",
  "text": "AtomicRepository.dispatchTurnEvent forwards native lifecycle semantics: session_start can select an agent view, but session_end deliberately leaves that view selected for review. Integrations must not infer parent-view restoration from session completion or from separate OpenCode hook behavior. This was verified against real native lifecycle recording; the consumer README and test now assert retained selection."
}
