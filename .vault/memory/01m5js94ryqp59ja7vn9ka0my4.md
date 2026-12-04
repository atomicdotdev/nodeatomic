---
createdAt: 2026-10-22T21:46:38Z
derivedFrom: ["urn:atomic:ac:01M5JRFFQ3Z7AMM02D5NVGFAWP-ac-2","urn:atomic:intent:01M5JRFFQ3Z7AMM02D5NVGFAWP"]
memoryKind: context
status: active
uid: 01m5js94ryqp59ja7vn9ka0my4
entry_type: memory
content_hash: X3DGOPR3H27N4JWO4UKSI7BDHZD5AHXJORR2XIEMBNYW6HEU4JOA
created_at: 2026-10-22T21:46:38.273911+00:00
updated_at: 2026-10-22T21:46:38.273911+00:00
---
AtomicRepository.dispatchTurnEvent forwards native lifecycle semantics: session_start can select an agent view, but session_end deliberately leaves that view selected for review. Integrations must not infer parent-view restoration from session completion or from separate OpenCode hook behavior. This was verified against real native lifecycle recording; the consumer README and test now assert retained selection.
