---
memoryId: 01m8t5h5fp7580hza1mh44tmhr
sourceContentHash: blake3:288397f46fb4ad5bb53a82599a76884593cc9c727668ab1695f16a5457e7c447
entry_type: attestation
content_hash: JXLHYIG5XMHIVJ6JGX43KRH6723RFSFTEL7LOHOGESKLP3VO5LMQ
created_at: 2026-12-02T01:22:37.768187+00:00
updated_at: 2026-12-02T01:22:37.768187+00:00
---
{
  "@context": "https://atomic.dev/ns/ctx.jsonld",
  "@id": "urn:atomic:memory:01m8t5h5fp7580hza1mh44tmhr",
  "@type": "Memory",
  "attributedTo": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q",
  "contentHash": "blake3:f7772a64fc05b31d7d153681a3db67939e5e5342621d38dae94b0b54b6612506",
  "createdAt": "2026-12-02T01:22:30Z",
  "derivedFrom": [
    "urn:atomic:ac:01M8T2YTZDFRNC0D9WNSZVB2M0-ac-1",
    "urn:atomic:intent:01M8T2YTZDFRNC0D9WNSZVB2M0"
  ],
  "memoryKind": "lesson",
  "proof": {
    "@type": "DataIntegrityProof",
    "cryptosuite": "eddsa-jcs-2022",
    "proofPurpose": "assertionMethod",
    "proofValue": "z3XBj3yQusPNJw2TEr13g7c7ce4wmFjnSFRNTQ1pvWt5tVzHAc49LKuhoErhnsAvp3wyZsTL3yT9GtKg6WzoMpmfZ",
    "verificationMethod": "did:atomic:U4NNGFTE7KZZKRML6TQDBJJMOMKDCEHZO64IKHGACVRYGZOQSH5Q#key-1"
  },
  "status": "active",
  "text": "A successful npm ci exit is not an audit gate: the initial clean install completed while reporting a high-severity transitive markdown-it 14.3.2 advisory through jsdoc/protobufjs-cli. Use an explicit npm audit --audit-level=high in local/pre-push validation. A targeted compatible lockfile update to 14.3.3, followed by clean npm ci and the complete native test suite, removed the finding without a forced/direct-dependency upgrade; audit reports zero vulnerabilities and all 73 tests pass against the staged complete runtime."
}
