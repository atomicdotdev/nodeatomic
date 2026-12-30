# Feature-scoped runtime compatibility and rollout

The universal Sherpa VSIX carries JavaScript and protobuf codecs, not Atomic's
CLI or native library. A build, package, vendor refresh or VSIX installation does
not install or activate a host runtime. This source change does not register an
installation, publish a release or change a loaded editor process.

## Canonical compatibility policy

The independent SCM baseline is published **Atomic 0.22.0**. The public
review minimum is **0.23.0**. Reviews require all eight compatible unary native
methods: `GenerateReview`, `RenderReview`, `PrepareSourceReview`, `GetReview`,
`InspectReviews`, `OpenReview`, `ApproveReview`, and `CancelReviewJob`. A compatible
development **0.22.1** producer can satisfy that capability. Neither a higher
version label nor a generation-only review descriptor is sufficient. Builds generated
from Atomic 0.25.0 also carry one narrow, hash-pinned alternate for published Atomic
0.24.0's `PrepareSourceReview` (only `fresh` and `existing_review` absent); the new
`FindSourceReviews` RPC and `fresh` semantics require native Atomic 0.25.0.

Runtime manifest, OS/CPU/Node-API, library integrity, native exports and loaded
descriptor-versus-manifest checks remain enforced. Consumer compatibility uses
canonical per-method request/response dependency fingerprints, including custom
option bytes and their extension/enum semantics. Unrelated additions or changes
do not invalidate unchanged SCM methods. Unknown, streaming or incompatible calls
are rejected before dispatch; missing/partial/incompatible reviews report
`ATOMIC_FEATURE_UNSUPPORTED` with the public minimum and installed version when
known. Failed review checks do not invalidate successful loader/method caches.
The low-level loader's exact full-descriptor check remains an explicit opt-in.
There is no CLI fallback, semver-only gate, automatic install or automatic retry.

## Source build and pinned baseline

`ts/runtime` is the canonical matcher/loader source. `npm run test:unit` exercises
runtime, build-boundary, review-codegen and compatibility tests directly before
generated artifacts or native codegen exist. Normal generation/build selects
**one current producer** with the full review contract; it never needs a second
baseline native installation. For example, with `LIBATOMIC_ADDON` unset:

```sh
npm ci
npm run test:unit
ATOMIC_RUNTIME_DIR=/absolute/path/to/current-runtime npm run build
ATOMIC_RUNTIME_DIR=/absolute/path/to/current-runtime \
  ATOMIC_BIN=/absolute/path/to/current-runtime/atomic npm test
npm pack --dry-run
```

Codecs/types, current full descriptor provenance and canonical method contracts
are regenerated together from the selected library's embedded descriptor. No
handwritten production schema or native binary belongs in the consumer package.
The SDK release workflow packs this generated output once; downstream consumers
can pin the public package without runtime patches. Sherpa's migration from its
vendored consumer is separate work. Do not change a compatibility hash to force acceptance.

The audited published baseline reference is committed independently of the
current producer:

- Baseline: **0.22.0**.
- Full descriptor SHA-256:
  `7f20692aca8ff40b81361a190672cbd4aa0d1388420c0b5e9f6fc86b8018e8dd`.
- `InsertChanges` method fingerprint:
  `2abf7f8d99ae524cdda46766d68ac5bc6574daaa940b98492098e693c185e588`.
- Current complete-review descriptor SHA-256:
  `c9e38c199c8f7aa3bd2533346c3202498ecd2e407f024437940945afef704985`.
  This identifies the supplied development contract, not a published release or
  an assertion that an editor has loaded it. The historical producer record below
  preserves the earlier provenance associated with this descriptor.

The sole insertion alternate projects away only optional response fields **13
`review_decision`** and **14 `review_approval`**, then requires the resulting method
fingerprint to equal the committed baseline pin. Requests, fences, all retained
fields and options must be identical. No arbitrary optional omission is allowed.
Both the projection guard and reference comparison must pass before emission.

Native descriptors prove a schema, not implementation coverage. Earlier local
artifacts omitted lifecycle dispatch despite advertising it. Keep real native
lifecycle, review approval/replay/lease and repository tests enabled; do not
suppress native failures or substitute mock echoes. Current validation results
must be recorded separately after the actual selected artifact has been tested.

## SDK release pipeline

`publish.yml` accepts an optional `runtime_tag`: blank selects GitHub's latest
stable Atomic release; an exact published tag can select a stable or prerelease
producer. Discovery resolves one build-time snapshot and saves the five-field
`runtime-lock.json`. Every native job consumes that lock without querying latest.
The SDK tarball embeds the same pins alongside its source revision in
`dist/release-provenance.json`; the workflow artifact also carries the lock.

Discovery trusts GitHub's authenticated release API and release-asset digests,
not manually reviewed hash inputs or release-note text. It resolves the actual
Git tag commit (peeling annotated tags), never a mutable `target_commitish` branch.
The authenticated host archive supplies the descriptor hash from its manifest;
the loaded binary must match that hash and expose all eight review methods.
Missing/duplicate/unuploaded assets, absent digests, drafts, incomplete runtimes
and metadata mismatches fail closed. Default selection rejects prereleases even
when their GitHub prerelease flag is incorrect. No older-release fallback occurs.

The workflow authenticates the checksum file and each host archive before
extraction, then validates manifest identity, binary/descriptor integrity and
the complete ReviewService. It builds once and tests the same npm tarball in
fresh consumer installations on Node 18/22 across all three supported native
platforms. The installed-consumer gate covers SCM, lifecycle, vault, generation,
pinned review opening/approval, durable replay and failure boundaries. The
credential-bearing publisher rechecks the independent tarball hash and inventory
without installing dependencies or rebuilding.

Validation-only is the default. Publication requires an exact SDK version tag
on reviewed `release` history, explicit `publish=true`, protected GitHub `npm`
environment approval and npm trusted publishing. Configure required reviewers
and tag restrictions on that environment before enabling publication. See the
[release and bootstrap instructions](../README.md#ci-and-npm-releases).

Each build that invokes discovery can resolve a newer latest release, including
a full workflow rerun. Re-running only downstream jobs uses the saved artifact
lock. To reproduce a prior runtime's exact inputs locally, use the saved lock:

```sh
node scripts/release-runtime.mjs --lock /path/to/runtime-lock.json --output /absolute/new/runtime-directory
```

An explicit tag prevents selecting a newer version but does not replace the
saved checksum pins if upstream assets or tags are later changed. API credentials
are scoped to discovery; the publishing job still installs no dependencies and
does not run discovery or rebuild the artifact.

Local discovery uses `node scripts/release-discovery.mjs --output runtime-lock.json
--runtime-dir /absolute/new/runtime-directory` (one command). Set `RUNTIME_TAG`
for an explicit tag; otherwise it selects latest stable. Existing locks and
runtime directories are never overwritten.

### Dynamic discovery verification

On macOS ARM64 with Node v22.23.5, the real CLI resolved latest stable to
`v0.23.0`; an explicit-tag discovery produced the same five-field lock. The
release planner consumed that file without manual pins, and the downstream
fixed-lock installer authenticated and loaded the selected runtime. An existing
runtime directory remained untouched; unsupported `v0.22.1` left no lock,
runtime directory or GitHub environment output.

- Source/release-boundary suite: **260 passed on each of Node 18 and Node 22**.
- Code generation, TypeScript build and full source/native suite from the
  dynamically discovered producer: **304 passed, 0 failed, 0 skipped**.
- Workflow lint passed. The mislabeled-prerelease regression failed before the
  default-stable guard was tightened and passed afterward.

These are local macOS checks, not hosted Linux/Windows native or Electron proof.

### Published v0.23.0 producer

The published [Atomic v0.23.0 release](https://github.com/atomicdotdev/atomic/releases/tag/v0.23.0)
provides the complete ReviewService. The tag API resolves directly to the commit
below. These pins were checked against GitHub's release-asset digests, the actual
downloaded checksum file and all three supported platform archives:

```json
{
  "repository": "atomicdotdev/atomic",
  "tag": "v0.23.0",
  "revision": "e3814047b81e2f5130dd7bf0f8a4da5aaef25ad6",
  "checksumsSha256": "5fd4986dbae6653b824280870559427d3ed9b63065f9f00790a833ef4beae6f9",
  "descriptorSha256": "411197638394595f6bb02f2309c55162e73fa165b33202ecb6acdd464d494a69"
}
```

macOS ARM64, Linux x64 glibc and Windows x64 manifests agree on the release,
revision and descriptor hash. Each archive and library checksum was verified.
The macOS release downloader also loaded the actual library, authenticated its
embedded descriptor and verified all eight review methods. Foreign-platform
archive/manifest checks are not native execution evidence.

Local validation on macOS ARM64 with Node v24.14.1 regenerated codecs and
contracts from this published library, compiled TypeScript and passed the full
suite: **172 passed, 0 failed, 0 skipped**. The production dependency audit
reported **0 vulnerabilities**. No runtime compatibility code changes were needed.

After this workflow reaches the default branch, dispatch `publish.yml` with
`runtime_tag=v0.23.0` (or blank for latest stable), leaving `publish=false`.
The revision and both checksum pins above are discovered automatically. Require all six installed-package
OS/Node jobs to pass before using its exact `nodeatomic-release` tarball for
bootstrap. The SDK remains version 0.1.0, independent of the runtime version.
No hosted native/Electron support or npm publication is implied by these pins.

The earlier public macOS ARM64 **0.22.1** rejection remains valid: that release
has no ReviewService. Historical development-runtime evidence below is not
evidence about this published producer.


## Earlier local source-cutover validation

On macOS ARM64 with Node v24.14.1, the canonical source cutover passed:

- `npm run test:unit`: **100 passed**, without native code generation.
- Code generation and TypeScript build using one manifest-bearing producer.
- Full native suite: **144 passed, 0 failed, 0 skipped**, including lifecycle
  provenance, exact review preparation/open/get, fixture approval, replay/leases,
  actual installed-library discovery, and read-only database checks.
- `npm audit --omit=dev --audit-level=low`: **0 vulnerabilities**.
- `npm pack --dry-run`: **21 files**, including matcher/loader modules and
  declarations; no native library, runtime manifest, vault or database.

The selected unmodified Atomic producer is
`95a6fb1a001da8fb8fb46cc0ead87830c357db69` (development **0.22.1**), with the
complete-review descriptor above and library SHA-256
`34165ac2096760979d37d0a8937001fc5e4d92e80afb7c5ddb8b6feb1a186390`.
Fixtures use isolated repositories and signing identities, not production approval.
The CI matrix checks source-level contracts on Node 18/22 across macOS, Linux and
Windows; it is not a cross-platform native/Electron lifecycle claim. This work
does not activate a runtime, merge a PR or publish a release.

## Historical evidence (not current validation)

The following records describe earlier workstations, artifacts and approved
actions. They do not attest this compatibility cutover, the current package/VSIX,
or current runtime activation. Historical release observations are not current
installation recommendations.

### Historical local pre-push validation — 2026-12-02 UTC

`NODE::continuouslee::7` validates a fresh **local candidate**, not an activated
installation or published release. On macOS ARM64, Node v26.7.0/npm 11.19.0:

- Clean `npm ci`, descriptor/code generation and strict TypeScript build passed.
- Full `npm test`: **73 passed, 0 failed, 0 skipped**, including actual lifecycle
  recording/provenance, review approval/replay and both manifest-bearing runtime
  discovery checks that were previously skipped with a raw addon override.
- The only dependency lock change updates transitive dev dependency `markdown-it`
  from 14.3.2 to compatible 14.3.3; `npm audit --audit-level=high` reports **0
  vulnerabilities**. Existing upstream `inflight`/`glob` deprecation notices
  remain warnings, not suppressed tests or audit findings.
- `npm pack --dry-run` contains 17 files, including built JS/types/codecs/runtime
  loader and docs, and no native binaries, runtime manifest, vault or database.

The matching producer was built separately with locked CLI and Node-feature
commands, then staged with the official packaging tool. Producer validation
passed 21 lifecycle/routing/health/embedded-service cases, 5 session-ID cases,
11 packaging cases, targeted strict Clippy and formatting checks. The session-ID
repair also prevents a UTF-8 boundary panic while reporting oversized IDs.
Producer Rust was 1.99.1; the full producer workspace, minimum-toolchain matrix,
other real host platforms and Catalyst/Electron UI were not run in this check.
The CLI linker emitted a non-fatal large-unwind-table warning.

Retained candidate directory for this run:
`/private/var/folders/hl/fwbg_jc93tvgz43rj7t25x240000gn/T/opencode/nodeatomic-local-ci-WA923Z/runtime`.
It contains the separately built `atomic`, `libatomic.dylib` and generated
`libatomic-runtime.json`. Manifest inputs:

- Version label: `0.22.1`; target: `aarch64-apple-darwin`; Node-API: 8.
- Producer base Git revision: `c2e046d398b4ad15cf9d94fea59918d94712111a`.
- Library SHA-256: `dd0c1497fb1df6e4948d561f57b997c86dcd2a4e2e6df097deedaa4dbd4f76c6`.
- Descriptor SHA-256: `c9e38c199c8f7aa3bd2533346c3202498ecd2e407f024437940945afef704985`.

The producer repair was a local Atomic working-copy change during compilation;
the base Git revision and version label do **not** identify a published artifact
containing that repair. Preserve the binary/descriptor evidence and include the
producer change when preparing the matching release or CI input.

To repeat against an explicitly supplied complete candidate, with
`LIBATOMIC_ADDON` unset:

```sh
npm ci
npm audit --audit-level=high
ATOMIC_RUNTIME_DIR=/absolute/path/to/candidate \
  ATOMIC_BIN=/absolute/path/to/candidate/atomic npm test
npm pack --dry-run --json
```

Integration tests should run without the outer coding session's
`ATOMIC_SESSION_ID`/`OPENCODE_SESSION_ID`/`ATOMIC_AGENT_IDENTITY`, and with a
disposable `ATOMIC_CONFIG_DIR`, so fixture operations cannot capture a real
session or use user credentials. At the time of this historical run there was no
checked-in hosted CI workflow; these results describe its local gates, not the
current CI definition. No push, installation registration, shell configuration,
release publication or VSIX activation was performed in that run.

## Distribution contract

Distribute a tested producer and compatible consumer:

1. **Atomic producer:** a complete platform archive containing `atomic`
   (`atomic.exe` on Windows), the Node-enabled platform library, and
   `libatomic-runtime.json`. Build the CLI and library separately from the same
   pinned revision. The existing producer packaging tool calculates the library
   and full descriptor SHA-256 values; do not hand-edit those checksums.
2. **Consumer/VSIX:** generate nodeatomic's codecs, descriptor provenance and
   method contracts together from the selected current producer, vendor that
   committed-source build into Sherpa, and package the universal VSIX. Compatibility
   with baseline SCM remains independent of the optional review capability.

Install the complete native archive outside the extension using Atomic's
installer. Its `runtime_dir` registration lets an editor launched normally find
the installation without a project checkout, a shell launcher, or a special PATH.
Retain older versioned installations; never overwrite a library an editor may
have mapped. Restart the actual editor/extension host after changing runtimes.

The supported Node release matrix is macOS ARM64, Linux x64 glibc, and Windows
x64. A universal VSIX is not proof that other native hosts are supported.

## Discovery and overrides

nodeatomic selects, in order:

1. `ATOMIC_RUNTIME_DIR` (complete manifest-bearing installation).
2. `LIBATOMIC_ADDON` (explicit development artifact; cannot be combined with the
   first variable).
3. `ATOMIC_BIN` (runtime adjacent to the resolved executable).
4. `runtime_dir` in `${XDG_STATE_HOME:-$HOME/.local/state}/atomic/install.json`.
5. The first trusted Atomic executable on PATH and its adjacent runtime.

An invalid selected installation fails closed. Registration cannot override a
stale environment variable. Inspect the **extension host's** environment, not
only a build terminal. Remote extension hosts need their own installed runtime.
The registration is discovery metadata, not a signature or authenticity proof.

In the historical rehearsal, `/Users/leefaus/.zprofile` exported a development
`ATOMIC_RUNTIME_DIR` ending in `local-0.20.0-20261025`. The existing install record
was CLI-only and had no `runtime_dir`. Clearing the override alone fell through
to a development CLI on PATH without adjacent runtime metadata. Neither path
represented the required review-enabled complete installation.

## Local rehearsal versus a public release

Use the producer's existing `libatomic/scripts/package-runtime.mjs` to stage a
fresh directory. Copy in the separately built CLI from the same checkout, then
validate the descriptor against the already-built consumer **before** activating.
A local build must be labelled local in its registration and evidence; staging
it does not publish a release or prove the matching artifact is available to
external users.

Activation requires approval and should preserve the old install record and any
stale shell override for rollback. Register the staged candidate by absolute path,
keep its CLI/library/manifest together, and leave old runtime files untouched.
Do not change a system CLI binary or edit compatibility hashes as a shortcut.

The published latest release observed during this rehearsal was v0.22.1 at
`bf9893adb57dccbaa8f7e14277e02d060d74bf53`, while the local review-enabled
producer checkout was `e55b6c0f0ff7e9eb2feb9911210a59e2c1452882`, also identifying
as v0.22.1. **The same version label is not evidence of a matching contract.**
Do not tell users to install an arbitrary v0.22.1 archive as a guaranteed fix;
publish and verify the matching producer release before external VSIX rollout.
The historical Sherpa installation guide recommended v0.22.0; it remains the SCM
baseline, not a promise that its runtime exposes the optional review capability.

## Validation gates

- Resolve and load the registered runtime with all three overrides removed.
- Verify the selected manifest, library and loaded descriptor integrity, then
  verify per-method consumer compatibility (not whole-consumer hash equality).
- Run a real `generateReview` against a temporary recorded repository, not just
  an import or unknown-method error smoke.
- Extract the exact VSIX and exercise its bundled consumer against the registered
  runtime, explicitly enabling native smoke even without an environment override.
  Also verify that the archive contains no native binaries or target metadata.
- Launch Catalyst normally after fully exiting the prior process. Verify Atomic
  History & Views refresh and a real review. Preserve the exact backend error from
  the Atomic Version Control output if either fails. A Node test cannot establish
  Catalyst/Electron-host compatibility.
- Repeat the runtime and actual extension-host gates on every supported platform
  before claiming distributed support. No cross-platform claim follows from this
  local macOS rehearsal.

In the earlier recorded rehearsal, the selected producer rejected the existing
local `/atomic.ProvenanceService/DispatchTurnEvent` method: review-generation
tests passed but two lifecycle tests failed. The historical local CI candidate
included the producer repair and passed those cases; a different installed
artifact does not acquire that fix merely because this source was updated. Never
suppress those tests or infer cross-platform/extension-host release readiness
from a local consumer pass alone.

## Rollback

Restore the preserved previous install record and shell profile, then fully
restart Catalyst. This restores prior runtime selection, not arbitrary method
compatibility. Baseline SCM and review support must be assessed separately; for
an older consumer pairing, also restore the tested VSIX. Keep versioned native
installations until the relevant host checks have passed.

### Historical November 30 local activation evidence

Follow-up intent: `NODE::continuouslee::5` (intent 4 remains unchanged).

- Candidate installation:
  `/Users/leefaus/.local/share/atomic/runtimes/0.22.1-review-e55b6c0f-20261130`.
- Contents: optimized CLI, optimized Node-enabled `libatomic.dylib`, and
  producer-generated `libatomic-runtime.json`. The CLI identifies itself as
  `atomic 0.22.1 (dev e55b6c0f0ff7-dirty)`; this is not an official release.
- Descriptor SHA-256:
  `57dcfea85171b61fa59b772fe7b2b93a669e3b21d25ec14d44ce9a6cc6b9e7d2`.
- Library SHA-256:
  `2c74ae35d575995a2f51c88158612de5320d559fb1164ca7c49e65511e0f818e`.
- Installed CLI SHA-256:
  `c7ae4fb2bdb26ff50521ca426aba41504b347f4a9e6e41f951cfd0c10878b46a`.
- Tested VSIX: `sherpa-vscode/releases/atomic-sherpa-0.0.2.vsix`, SHA-256
  `92064ab793b9638f92f5d275586e1f19598ed8294a91b4a0eed93d6954b6197b`.
- Producer packaging tests: 11 passed. Consumer runtime/build-boundary tests:
  27 passed. Review/loading tests against the staged installation: 9 passed,
  no skips. Review tests after activation with all runtime overrides removed:
  6 passed, no skips.
- Registered library load succeeded with `ATOMIC_RUNTIME_DIR`, `LIBATOMIC_ADDON`,
  and `ATOMIC_BIN` removed and with PATH empty.
- The exact archived VSIX passed universal-content and native-boundary checks
  with automatic registration discovery. Its extracted consumer also created a
  temporary fixture, generated a real view review with schema/source pins, and
  preserved database bytes and dirty source. Native CLI use was fixture setup
  only; review generation was in-process.

Activation was explicitly approved. The user install record is labelled
`local-development`, references the complete candidate, and makes no official
installer/download claim. The old runtime and system CLI binaries were retained.
The only old shell-profile line was replaced by a registration comment.

Rollback copies, verified identical before activation:

```text
/Users/leefaus/.local/state/atomic/install.json.before-node-intent-5-20261130
/Users/leefaus/.zprofile.before-node-intent-5-20261130
```

**Pending human gate:** fully quit and reopen Catalyst normally, then verify
History & Views and Review View in the actual extension host. No custom launcher
is needed. A terminal that was already open may still export the obsolete
runtime variables; if launching from that terminal, clear them once before
starting Catalyst. Editing `.zprofile` cannot change an existing process's
environment. Catalyst/Electron and cross-platform validation are not claimed.
