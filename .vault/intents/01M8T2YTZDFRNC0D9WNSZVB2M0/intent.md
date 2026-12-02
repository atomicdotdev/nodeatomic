---
author: continuouslee
created_by: continuouslee <lee@atomic.dev>
goals: []
id: NODE::continuouslee::7
priority: medium
project: NODE
seq: 7
status: needs-review
title: Run and repair local consumer CI against a complete matching runtime
uid: 01M8T2YTZDFRNC0D9WNSZVB2M0
view: cool-cloud-4e65
entry_type: intent
content_hash: GMSX5YQAJZFXUN4NDX6JSUB624HYRMP47XBPINRUBD55C22BETEA
created_at: 2026-12-02T01:23:41.776506+00:00
updated_at: 2026-12-02T01:23:41.776506+00:00
---
:::why
The user requests a local CI-equivalent build/test run and repairs before push. Review-specific checks pass, but the complete consumer suite is red because the supplied producer omits its existing typed lifecycle dispatch route. Validate a complete matching runtime rather than accepting known failures, skipping tests, downgrading review bindings or adding a CLI fallback.
:::

:::acceptance-criterion{#01M8T2YTZDFRNC0D9WNSZVB2M0-ac-1 status=met verifiedBy="clean npm install, complete staged-runtime suite and audit" evidence="Clean npm ci succeeded. A targeted compatible lockfile-only update changed only markdown-it 14.3.2 to 14.3.3 and its registry URL/integrity, resolving the discovered high-severity transitive advisory; a second clean npm ci and explicit npm audit --audit-level=high report 0 vulnerabilities. Full npm test rebuilt the descriptor/codecs/fingerprint and passed strict tsc, then passed all 73 tests with 0 failures and 0 skips using the separately repaired/staged CLI/library/manifest. Both lifecycle/provenance cases and both previously skipped installed-runtime discovery cases execute and pass. No tests were weakened or suppressed, and no CLI fallback was added. Producer repair is separately validated and freshly attested under ATOM::continuouslee::185."}
A clean dependency install, descriptor/code generation, TypeScript build and complete nodeatomic test suite pass against an explicitly staged matching producer CLI/library/manifest, including lifecycle and installed-runtime discovery checks. Fix consumer defects found by those checks without suppressing or weakening tests. Native producer repairs are governed separately by the existing ATOM::continuouslee::185 intent.
:::

:::acceptance-criterion{#01M8T2YTZDFRNC0D9WNSZVB2M0-ac-2 status=met verifiedBy="package dry run, producer checks and documented local evidence" evidence="npm pack --dry-run validation passed: 17 files, 3883281 unpacked bytes, required built JS/types/codecs/loader/docs present and no native binaries, runtime manifest, node_modules, vault or database. README and runtime-rollout.md replace the outdated current-failure claim and record exact commands, hashes and local staging boundary. Host: macOS ARM64, Node26.7.0/npm11.19.0; producer Rust1.99.1. Producer checks passed 21 native lifecycle/service/health tests, 5 session-ID tests, 11 packaging tests, targeted strict Clippy/rustfmt, separate locked CLI and Node-feature builds; actual Node dispatch cases pass. Staged candidate: /private/var/folders/hl/fwbg_jc93tvgz43rj7t25x240000gn/T/opencode/nodeatomic-local-ci-WA923Z/runtime. There is no checked-in hosted CI workflow in this consumer; full producer workspace, other real platforms/minimum-toolchain/Electron/VSIX matrices were not run. No push, publication, installed runtime activation or shell profile change occurred. Upstream dependency deprecation notices and a non-fatal macOS CLI linker unwind-table warning remain documented, not treated as hidden passing tests."}
Package contents and documented local validation commands are checked; outdated known-failure statements are corrected only after successful tests. Preserve strict runtime/descriptor checks and native-only operations. No installed runtime activation, release publication or push occurs; report host/toolchain inputs and unavailable hosted/platform checks honestly.
:::

:::task{#01M8T2YTZDFRNC0D9WNSZVB2M0-1 status=done criteria=01M8T2YTZDFRNC0D9WNSZVB2M0-ac-1}
Establish local gates and reproduce failures; verify the separately repaired producer and fix any consumer regression revealed by clean-install full-suite testing.
::file-ref{path=package.json}
::file-ref{path=package-lock.json}
::file-ref{path=test/dispatch.test.mjs}
:::

:::task{#01M8T2YTZDFRNC0D9WNSZVB2M0-2 status=done criteria=01M8T2YTZDFRNC0D9WNSZVB2M0-ac-2}
Check package output and document the actual validated runtime/test result, preserving older rehearsal evidence as historical and all installation boundaries.
::file-ref{path=README.md}
::file-ref{path=docs/runtime-rollout.md}
:::

:::scope-in
Local nodeatomic CI-equivalent validation, related consumer fixes and documentation. Coordinate the minimal missing-producer-route repair under the existing producer intent and stage its build artifacts in a fresh approved temporary directory.
:::

:::scope-out
No hosted CI/deployment configuration invented where none exists, no release/push/installation activation, no VS Code UI changes, no test suppression, weakened provenance, automatic producer build from consumer scripts or hand-edited compatibility hashes.
:::

:::constraint
Use the same canonical native handlers and exact matching descriptor. Bind each repository's governing turn before modifying its files; do not bypass recording safeguards. Preserve unrelated work and existing signed history. Integration fixture credentials and runtime staging remain disposable and isolated from user installations.
:::
