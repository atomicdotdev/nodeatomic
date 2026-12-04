---
createdAt: 2026-11-30T19:51:21Z
derivedFrom: ["urn:atomic:ac:01M8PWBM31R526H7A834Y9XVRA-ac-1","urn:atomic:intent:01M8PWBM31R526H7A834Y9XVRA"]
memoryKind: context
status: active
uid: 01m8q0636rnsxrtxmbsh0zy31x
entry_type: memory
content_hash: USGMAENAYHXTZVUEN4Z6M63MZLS2LPY4AQGUN6MEKV4MKEWMWTVA
created_at: 2026-11-30T19:51:21.599482+00:00
updated_at: 2026-11-30T19:51:21.599482+00:00
---
A matching full protobuf descriptor proves wire-contract equality, not that every described method has LocalService dispatch. The Node-enabled Atomic v0.22.1 checkout at e55b6c0f0ff7e9eb2feb9911210a59e2c1452882 exposes GenerateReview successfully but rejects /atomic.ProvenanceService/DispatchTurnEvent as unsupported even though its lifecycle messages can be generated. NODE::continuouslee::4 review tests pass, while the unchanged two native lifecycle tests fail. Retain operation-specific native integration coverage and report this producer limitation rather than bypassing the fingerprint, silently skipping lifecycle tests or adding a client CLI fallback.
