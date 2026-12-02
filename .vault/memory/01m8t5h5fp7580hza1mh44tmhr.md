---
createdAt: 2026-12-02T01:22:30Z
derivedFrom: ["urn:atomic:ac:01M8T2YTZDFRNC0D9WNSZVB2M0-ac-1","urn:atomic:intent:01M8T2YTZDFRNC0D9WNSZVB2M0"]
memoryKind: lesson
status: active
uid: 01m8t5h5fp7580hza1mh44tmhr
entry_type: memory
content_hash: OHIDRLAQ5ZDYDQFTFBZI3HL6Y44P6SVE63JKBWOKUZJRV6DEFA3Q
created_at: 2026-12-02T01:22:30.561258+00:00
updated_at: 2026-12-02T01:22:30.561258+00:00
---
A successful npm ci exit is not an audit gate: the initial clean install completed while reporting a high-severity transitive markdown-it 14.3.2 advisory through jsdoc/protobufjs-cli. Use an explicit npm audit --audit-level=high in local/pre-push validation. A targeted compatible lockfile update to 14.3.3, followed by clean npm ci and the complete native test suite, removed the finding without a forced/direct-dependency upgrade; audit reports zero vulnerabilities and all 73 tests pass against the staged complete runtime.
