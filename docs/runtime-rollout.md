# Review-enabled VSIX runtime rollout

The universal Sherpa VSIX carries JavaScript and protobuf codecs, not Atomic's
CLI or native library. Installing the VSIX does not update the host's Atomic
installation. The current consumer extends `NODE::continuouslee::4`'s generation
contract with `NODE::continuouslee::6`'s complete review surface; do not regenerate
against an older installed runtime to hide a mismatch.

## Complete-review binding update

The consumer now generates the full ReviewService message/enum closure and
exposes `generateReview`, `renderReview`, `prepareSourceReview`, `openReview`,
`getReview`, `approveReview`, `inspectReviews` and `cancelReviewJob`. A
generation-only runtime is no longer sufficient, even when it has the same
v0.22.1 version label. The generator checks for all supported methods before
writing generated output; runtime descriptor/integrity checks remain unchanged.

For a development check, supply a freshly built producer artifact explicitly:

```sh
LIBATOMIC_ADDON=/absolute/path/to/new/libatomic.dylib npm run build
LIBATOMIC_ADDON=/absolute/path/to/new/libatomic.dylib \
  ATOMIC_BIN=/absolute/path/to/matching/atomic npm test
```

Do not set `ATOMIC_RUNTIME_DIR` together with `LIBATOMIC_ADDON`. These commands
regenerate/build the consumer, not the producer, and do not install a runtime.
`ATOMIC_BIN` is used by tests to provision disposable fixtures, not by review
wrappers. Older local producer builds omitted the embedded lifecycle-dispatch
route despite advertising its message contract. The repair under
`ATOM::continuouslee::185` restores it; require the full native tests to pass and
do not add a CLI fallback, suppress failures or downgrade the review contract.

Before a VSIX rollout, update the installed runtime and vendor this newly built
consumer as a matching pair. The historical validation records below refer to
their original, earlier artifacts; they do not attest the new descriptor or imply
that a binding update has replaced a loaded editor runtime. See README's complete
review workflow for opaque subjects, exact retries and explicit human approval.

## Local pre-push validation — 2026-12-02 UTC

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
session or use user credentials. This repository currently has no checked-in
hosted CI workflow; the above validates its local build/test/package gates, not
an unseen push pipeline. No push, installation registration, shell configuration,
release publication or VSIX activation was performed.

## Distribution contract

Release a matching pair:

1. **Atomic producer:** a complete platform archive containing `atomic`
   (`atomic.exe` on Windows), the Node-enabled platform library, and
   `libatomic-runtime.json`. Build the CLI and library separately from the same
   pinned revision. The existing producer packaging tool calculates the library
   and full descriptor SHA-256 values; do not hand-edit those checksums.
2. **Consumer/VSIX:** generate nodeatomic's codecs and descriptor fingerprint
   together from that exact producer contract, vendor the built consumer into
   Sherpa, and package the universal VSIX.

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

Before this rehearsal, `/Users/leefaus/.zprofile` exported a development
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
Sherpa's installation guide must name that tested release too; its current
v0.22.0 recommendation predates the consumer's review contract.

## Validation gates

- Resolve and load the registered runtime with all three overrides removed.
- Verify the installed manifest and loaded full descriptor against the consumer.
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
tests passed but two lifecycle tests failed. The current local CI candidate
includes the producer repair and passes those cases; the older installed artifact
does not acquire that fix merely because this source was updated. Never suppress
those tests or infer cross-platform/extension-host release readiness from a local
consumer pass alone.

## Rollback

Restore the preserved previous install record and shell profile, then fully
restart Catalyst. That restores the prior runtime selection; it does **not** make
the new VSIX compatible with the old descriptor. To restore a working old pairing,
also reinstall the previously compatible VSIX/consumer. Keep both native
installations available until the new host checks have passed.

## November 30 local activation evidence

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
