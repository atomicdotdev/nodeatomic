---
createdAt: 2026-12-01T21:50:21Z
derivedFrom: ["urn:atomic:ac:01M8SQV1SXB8CWTQGF3V0HG5E9-ac-1","urn:atomic:intent:01M8SQV1SXB8CWTQGF3V0HG5E9"]
memoryKind: decision
status: active
uid: 01m8sscq0mz9stfwajjkd9xff6
entry_type: memory
content_hash: 7ZHMRHUGS7X2QDBO57U7ESNIOYWJTFY4CF7W337FSPZ7EUGR44VQ
created_at: 2026-12-01T21:50:21.757858+00:00
updated_at: 2026-12-01T21:50:21.757858+00:00
---
Review code generation now gates on the eight supported ReviewService operations before writing generated output, then traverses the reflected service's full request/response/message/enum closure instead of maintaining a second list of DTO names. Generation-only and complete-review producer builds can both be labelled v0.22.1, so version labels or updating a fingerprint alone are not compatibility evidence. Missing-method controls reject partial producers before output writes, while closure tests include future reflected message dependencies; the existing exact full-descriptor runtime check remains unchanged.
