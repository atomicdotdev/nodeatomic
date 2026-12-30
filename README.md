# @atomicdotdev/nodeatomic

A TypeScript/JavaScript package that dynamically loads **Atomic's installed
Node-enabled libatomic**, selected by the Node/Electron host's OS and CPU.
All Rust code—including the Node-API exports—lives in the separate Atomic
project. This project has no Cargo manifest, Rust sources, or Rust lockfile.

No atomicd, RPC connection, or service process is required.
Repository operations use the in-process native protobuf boundary only: no CLI
subprocess, JavaScript signing/private keys, daemon fallback, or alternate network
client. Native sync resolves trusted-local identities and authorization internally.

Install the published JavaScript SDK with an exact version and lockfile:

```sh
npm install --save-exact @atomicdotdev/nodeatomic
```

Installation does not download or build Atomic. Keep the complete native runtime
installed separately on the Node/Electron host. Package publication is gated by
the release workflow below; this source change is not itself an npm release.

## Load an installed Atomic runtime

Requires Node 18+ with Node-API 8+. Supported native release targets are:

| Host OS / CPU | Installed library | Rust target |
| --- | --- | --- |
| macOS ARM64 | `libatomic.dylib` | `aarch64-apple-darwin` |
| Linux x64 glibc | `libatomic.so` | `x86_64-unknown-linux-gnu` |
| Windows x64 | `libatomic.dll` | `x86_64-pc-windows-msvc` |

Intel Macs, Linux ARM64, Alpine/musl and Windows ARM64 are not supported by the
current native release matrix. Selection uses `process.platform` and
`process.arch` of the **extension host**, not the user's desktop. Remote SSH,
WSL and containers need Atomic installed in the remote environment.

Install the complete matching Atomic release archive in a versioned directory,
keeping the executable, library and `libatomic-runtime.json` together. The loader
uses this order:

1. **`ATOMIC_RUNTIME_DIR`**: an explicit absolute installation-directory path;
   requires release metadata.
2. **`LIBATOMIC_ADDON`**: an explicit absolute library path, primarily for
   development/CI. Do not set it together with `ATOMIC_RUNTIME_DIR`.
3. **`ATOMIC_BIN`**: an explicit absolute Atomic executable path; load the runtime
   beside its resolved executable, following symlinks.
4. Otherwise, load the **registered installation**: the `runtime_dir` recorded by
   the official installer in `${XDG_STATE_HOME:-$HOME/.local/state}/atomic/install.json`
   (macOS default: `~/Library/Application Support/Atomic`). This is how an editor
   launched from the Dock finds Atomic with no PATH or environment setup. A
   registration whose directory is missing or invalid is a hard error; it never
   falls through to PATH.
5. Otherwise, find the **first Atomic executable on PATH** (`atomic.exe` on
   Windows), resolve its symlinks, and load the adjacent runtime.

For example:

```sh
ATOMIC_RUNTIME_DIR=/absolute/path/to/matching-atomic-release node my-app.mjs
```

Discovery reads files only: it never executes the CLI, invokes Cargo, downloads
anything, discovers an Atomic source checkout, or picks an arbitrary "latest"
version. Empty/relative PATH entries, the current working directory and executable
paths inside it are excluded from automatic discovery. PATH is an installation
trust boundary: launch with a trusted PATH, not workspace-controlled executable
directories. Explicit overrides deliberately identify a trusted artifact and can
point into a developer checkout.

An invalid explicit/active installation is a hard error; the loader never silently
tries a different installation or a package-bundled binary. Missing installations
report how to install Atomic or configure `ATOMIC_RUNTIME_DIR`. Errors expose a
stable `code` through the exported `AtomicRuntimeError` class.

Use `resolveRuntime()` from `@atomicdotdev/nodeatomic` to check installation discovery before
opening a repository, including in a Git-only workspace. It returns the selected
library path and optional manifest, or throws an `AtomicRuntimeError`. It reads
installation metadata only; it does not load native code, execute the CLI, or
verify binary integrity or the loaded protobuf descriptor. Those checks still
run on the first Atomic operation. Discovery failures are not cached.

### Validation and compatibility

The SCM baseline is **Atomic 0.22.0**. The public review minimum is
**Atomic 0.23.0**, with the complete compatible eight-method native
ReviewService: generation, rendering, source preparation, pinned open/get,
approval, inspection and legacy cleanup. A development **0.22.1** artifact can
provide that capability, but a version label alone never authorizes a method.
Missing, partial, streaming or incompatible review contracts fail locally with
`ATOMIC_FEATURE_UNSUPPORTED` (`feature: 'reviews'`, `minimumVersion: '0.23.0'`,
and `installedVersion` when known), without disabling compatible SCM operations.
`AtomicRepository.requireReviewSupport()` checks this capability without dispatch.

Before loading a distributed runtime, nodeatomic checks its manifest schema,
release identity fields, OS/CPU/target, Node-API requirement, library filename and
binary SHA-256. It loads the platform suffix directly with `process.dlopen`,
checks `call()` / `descriptor()` exports and verifies the actual full descriptor
checksum against the **selected runtime's manifest**. These integrity checks
remain mandatory; checksums are not signatures or independent signer trust.

Consumer compatibility is checked per unary method against generated canonical
fingerprints of its request/response dependency closure, including oneofs, maps,
enums, defaults and raw custom options plus their declaration contracts. Unrelated
RPC additions or changes do not invalidate unchanged SCM calls. Unknown,
streaming and incompatible methods are rejected before native dispatch. The
low-level loader still offers `expectedDescriptorSha256` for explicit exact-
descriptor opt-in; normal calls do not require whole-consumer fingerprint equality.

One audited alternate supports published 0.22.0 `InsertChanges`: only missing
optional response fields 13 (`review_decision`) and 14 (`review_approval`) are
allowed. Requests, fences, retained fields and options must remain identical.
Code generation projects the current method and compares it to the committed
baseline fingerprint; this is not a general allowance for optional omissions.

Explicit development artifacts may lack a manifest, but still must load on this
host, expose the Node API and satisfy the method compatibility checks. An adjacent
manifest cannot be bypassed by an override. No CLI fallback, automatic install,
automatic retry or semver-only compatibility decision is used.

Importing nodeatomic or using its protobuf codecs does not load native code. The
first Atomic operation loads and validates the library; successful loads are
cached for the process. Restart the extension host after an Atomic runtime update.
Install new versions side by side; never overwrite a library that an editor may
have mapped. A failed discovery attempt is not cached, so explicit configuration
can be corrected before retrying.

The distributable npm package contains JavaScript/types/codecs, **not native
binaries**. Atomic Sherpa vendors this consumer into its universal JavaScript-only
VSIX and loads the runtime installed on the extension host. External Atomic
installers/self-update must preserve the runtime files; older CLI-only
installations are not sufficient.

## Build with a prebuilt producer artifact

**This package never invokes Cargo, discovers an Atomic
checkout, or builds native code.** Its inputs are a compiled addon and its own
JavaScript dependencies. The projects need not be siblings.

To regenerate, supply one current producer artifact exposing the complete
ReviewService. Extract its complete archive for the build host and verify its
published checksum, or supply an explicitly built development artifact:

```sh
npm ci
ATOMIC_RUNTIME_DIR=/absolute/path/to/current-atomic-runtime npm run build
ATOMIC_RUNTIME_DIR=/absolute/path/to/current-atomic-runtime \
  ATOMIC_BIN=/absolute/path/to/current-atomic-runtime/atomic npm test
```

Every normal build needs only that selected current producer, not a second
baseline native installation. The independently audited 0.22.0 insertion and 0.24.0
source-preparation references are committed as hashes. The generator reads the
selected library's embedded descriptor and regenerates codecs/types, per-method
contracts and the two guarded legacy alternates together. Never change a hash
alone to bypass a mismatch.

Review message generation validates all eight supported ReviewService methods,
then imports their complete message/enum dependency closure from that descriptor.
There is no vendored review schema or separate handwritten review AST.

For an explicitly supplied development addon instead:

```sh
cd ~/Projects/nodeatomic
npm ci
LIBATOMIC_ADDON=/path/to/prebuilt/libatomic.node npm run install:addon
npm run build
LIBATOMIC_ADDON=/absolute/path/to/prebuilt/libatomic.node npm run status -- /path/to/repository
```

Alternatively, pass the artifact path as an argument:

```sh
npm run install:addon -- /path/to/prebuilt/libatomic.node
```

`install:addon` is a build/development convenience: it copies the supplied file to
`native/libatomic.node`; it never compiles or downloads anything. The artifact must
match the host OS/architecture
and be built with libatomic's `node` feature. On macOS it can be the unrenamed
`liblibatomic.dylib`; on Linux `liblibatomic.so`; on Windows `libatomic.dll`.
Changing its extension to `.node` doesn't change the binary's contents.

`npm run build` uses the shared loader, generates protobuf codecs/types, full
descriptor provenance and per-method compatibility contracts, then compiles
TypeScript. Source matcher tests import `ts/runtime/*.mjs` directly and require
neither generated artifacts nor native code generation. The build-only helper can use
`native/libatomic.node` if it was explicitly copied by `install:addon` and no
runtime/CLI override is configured. Public runtime calls do not use this fallback.
Set `ATOMIC_RUNTIME_DIR` or `LIBATOMIC_ADDON` during build to select a specific
producer explicitly. The addon must include the basic
mutation/query/view protobuf contract, the **complete ReviewService**, and corresponding LocalService dispatch;
an older addon cannot serve these methods. A missing addon fails with installation
instructions rather than attempting a source build. An incompatible addon fails
while loading. `LIBATOMIC_ADDON` now selects an explicit artifact for runtime and
code generation too; it does not implicitly install or rebuild anything.
Restart processes using the addon before replacing it.

## Build the producer separately (local development only)

If you don't already have a binary, build it explicitly in the **Atomic project**:

```sh
cd ~/Projects/atomic
cargo build --locked -p libatomic --features node
export LIBATOMIC_ADDON=~/Projects/atomic/target/debug/liblibatomic.dylib
```

Then consume it in this project. Example for macOS:

```sh
cd ~/Projects/nodeatomic
npm run install:addon
npm run build
```

Only the producer step requires Rust or Atomic's source. No Rust files live here.
An optimized producer build uses Cargo's `--release`. Atomic owns native platform
distribution; release hardening (including panic behavior) and actual
Node/Electron host testing remain production release gates.

## CI and npm releases

Normal PR CI runs source contract/release-boundary tests on Node 18/22 across
Linux, macOS and Windows, plus workflow linting and the production dependency audit.
It needs neither generated codecs nor a native installation.

`.github/workflows/publish.yml` is an explicit, validation-first release workflow:

1. Leave `runtime_tag` blank to resolve the latest stable Atomic release once,
   or supply an exact published tag (including a prerelease). Discover its actual
   tag commit and release-asset SHA-256 digests through GitHub's API; no manual
   revision/checksum/descriptor inputs, source checkout or Rust build are needed.
2. Authenticate the checksum file and host archive, safely extract the matching
   CLI/library/manifest, derive the descriptor pin and save `runtime-lock.json`.
   Enforce platform, version/revision, binary/descriptor integrity and all eight
   ReviewService methods. Downstream jobs use only that saved lock, not latest.
3. Generate/build once, audit dependencies, and pack `@atomicdotdev/nodeatomic`.
   The tarball embeds SDK source/runtime provenance; the workflow records its
   independent SHA-256. Native binaries, credentials and source trees cannot ship.
4. Install that same tarball outside the checkout on macOS ARM64, Linux x64 glibc
   and Windows x64, each on Node 18/22. Validate public imports/declarations,
   missing-runtime errors, SCM, lifecycle provenance and native review approval/replay.
5. Only if `publish=true`, the protected `npm` environment allows OIDC publication
   of those exact tested bytes. The publishing job installs no project dependencies
   and does not rebuild. Stable SDK versions use `latest`; prereleases use `next`.

To **bump and publish in one run**, dispatch **Publish SDK** from `release` with
`publish=true` and set `version` to an exact, newer SDK version (for example,
`0.2.0` or `0.2.0-rc.1`, without a `v` prefix). The workflow updates `package.json`
and `package-lock.json` in a local commit and builds and tests the tarball from
that commit. After the tests pass and the `npm` environment approves, it pushes
the commit to `release` and creates `v<version>` in one Git operation, then publishes.
If `release` has moved or the tag conflicts, it stops without publishing. The
package's embedded SDK provenance names the bump commit; GitHub's OIDC provenance
identifies the source revision that dispatched the workflow.

If the Git update succeeds but npm publication fails, check whether npm already
has the version. If it doesn't, dispatch from the new `v<version>` tag with
`publish=true` and **leave `version` blank**. That path also supports an existing
matching tag on `release` history and reruns all gates. For validation only, leave
`version` blank and `publish=false` to retain the `nodeatomic-release` artifact.
SDK versions are independent of Atomic versions.
Discovered runtime pins are retained in `runtime-lock.json`, the artifact and
`dist/release-provenance.json`.

### One-time publisher setup

- Use a published complete-review Atomic runtime. Discovery defaults to latest
  stable and fails rather than falling back if required capabilities are absent.
  The authenticated [v0.23.0 snapshot](docs/runtime-rollout.md#published-v0230-producer)
  records known-good pins; published 0.22.1 lacks ReviewService and cannot build this SDK.
- Confirm npm publishing rights to the `atomicdotdev` scope. Bootstrap the first
  package with the fully validated CI tarball using a maintainer account/2FA:
  `npm publish ./nodeatomic.tgz --ignore-scripts --access public --tag latest`
  (use `next` for a prerelease). Never rebuild a downloaded release artifact.
- Configure GitHub environment `npm` with required reviewers and deployment
  restricted to the `release` branch and `v*` tags. Merely naming an environment
  does not protect it. For a one-run bump, repository and ruleset settings must
  allow the workflow's `GITHUB_TOKEN` to push its version commit to `release`
  and create the version tag. GitHub rejects the atomic push if either update
  is prohibited; use the reviewed, pre-tagged path if policy requires a PR.
- Configure the package [npm trusted publisher](https://docs.npmjs.com/trusted-publishers/):
  owner `atomicdotdev`, repository `nodeatomic`, workflow `publish.yml`, environment
  `npm`, with direct `npm publish` allowed. No long-lived `NPM_TOKEN` is used.
  Configure it near the first OIDC run: an unused configuration expires in two days.
- Then dispatch Publish SDK with `publish=true`, optionally selecting `runtime_tag`.
  The bootstrap version cannot be published twice; bump the SDK version for its
  first subsequent OIDC release.

For runtime compatibility and historical local evidence, see
[Runtime rollout](docs/runtime-rollout.md). SDK publication does not migrate Sherpa
off vendoring, publish a VSIX, or certify Electron support; those are separate gates.

## API

```ts
import { status } from '@atomicdotdev/nodeatomic';

const result = await status('/absolute/path/to/repository');
console.log(result.view);
for (const file of result.files) console.log(file.status, file.path);
```

In this checkout, import `./dist/index.js` directly. `status()` defaults to cwd;
relative paths are resolved in the calling Node context. An existing nested file
or directory is accepted. The implementation never changes process cwd.

The convenience result has view/Merkle information, reindex flags, per-file
statuses, and modified/deleted/untracked/added/conflicted/stale-index counts.
Hashes are lowercase hex, not the CLI's shortened/base32 presentation. Absent
optional values are `undefined` and omitted by `JSON.stringify`.

### Repository operations (in-process)

```ts
import { openRepository } from '@atomicdotdev/nodeatomic';

const repo = await openRepository('/absolute/path/to/repository');
await repo.add(['src/main.ts']);
const status = await repo.status(); // raw protobuf StatusResponse
const recorded = await repo.record('Implement feature', { paths: ['src/main.ts'] });
const history = await repo.log({ view: status.view, budget: { maxItems: 20 } });
const detail = await repo.change({ hash: recorded.change!.hash!.value },
  { includes: { metadata: true } });
const views = await repo.views.list();
await repo.views.create('feature', { empty: true });
await repo.views.switch('feature');
// Switch away before deleting; the current view cannot be deleted.
await repo.views.switch(status.view);
await repo.views.delete('feature');
```

### Sync, remotes, and view insertion

```ts
await repo.remotes.add('origin', 'https://example.com/project', { setDefault: true });
const remotes = await repo.remotes.list(); // response.remotes: name, url, default
const pushed = await repo.push({ remote: 'origin', fromView: 'feature', toView: 'shared', identity: 'work' });
const pulled = await repo.pull({ remote: 'origin', fromView: 'shared', toView: 'feature' });
const inserted = await repo.views.insert('feature', 'shared', { dryRun: true });
```

`await repo.previewSyncIdentity({ remote: 'origin', identity: undefined })` returns
the native effective `identityName`, `source`, `sourceDetail`, local `status`,
optional `expiresAt`, and explanatory `detail`. Omit `identity` for native
selection; pass an explicit name to preview an override. This is a trusted-local,
read-only query: no signing keys, JWTs, server requests or credential changes.
`available` is not a claim of key availability, project scope or server permission.
After confirmation, pass the returned identity name explicitly to push/pull;
the real operation rechecks credentials. Missing/expired/revoked identities must
not be silently replaced. This method requires an updated producer with
`SyncService/PreviewSyncIdentity`; older runtimes fail explicitly.

`fallbackReason` explains when a default replaced an implicit candidate. For
interactive selection, `no_server_identity` denotes an ordinary global default;
`server_identity_missing` and `server_identity_not_user` identify a configuration
issue that a UI should display. Missing URL-userinfo identities never fall back
in interactive preview. The result remains advisory, not a server authorization.

Human-facing UIs use `repo.previewSyncIdentity({ remote: 'origin', interactiveUser: true })`.
This selects the matching server profile's user identity, then the global user
default, not agent bindings/environment or subdomain inference. The response's
`interactiveUser` receipt confirms that policy was applied. Explicit names and
URL userinfo remain intentional selectors. This does not change ordinary
CLI/agent transport selection, and is not an automatic fallback after a denied
push. Pass the displayed/edited name explicitly when submitting the operation.

### Local sync-identity test packages

The local sync-identity prerelease uses this checkout's per-method runtime
compatibility validation. The runtime must provide a compatible
`SyncService/PreviewSyncIdentity` contract. `repo.requireReviewSupport()` validates
the complete review lifecycle without issuing an RPC. Unknown or incompatible
contract methods fail with `ATOMIC_RUNTIME_CONTRACT` after runtime validation.
These packages are for local testing only; their versions/provenance must not be
presented as public releases.

`PushOptions` and `PullOptions` expose the canonical protocol controls, including
`remote`, `fromView`, `toView`, `identity`, `dryRun`, `all`, `insecure`, and
`timeoutSecs` (default **300 seconds**); push also supports `force`, `views` and
`expected`, and pull supports `downloadOnly` and `importSidecars` (default **true**).
They exclude `repository`, `authHeaders`, and `remoteUrl`; even untyped callers
cannot override instance routing or supply authentication headers/URL overrides.
Native code owns authentication and canonical graph synchronization. Pull and
insertion retain the canonical handler's working-copy refresh policy: current-view
targets may update host files, while inactive targets only change graph/view
state. Responses retain native reports, conflicts and uint64/Long counters;
callers must inspect outcomes.

`AddRemoteOptions` exposes `setDefault`; adding and selecting a default is one
native transaction. `InsertViewOptions` exposes `meta`, `allowConflicts`,
`expectedSnapshot`, `sourceSnapshot`, `applyDependencies`, and `dryRun`. Insertion
requires distinct non-empty source/target names, resolves the target's canonical
`ViewRef` with `views.list()`, and uses the `from_view` source arm. Optional snapshot
and dependency controls pass through unchanged. It inserts graph membership and
dependencies, **not Git merging or view-scope promotion**. Source membership and
target identity are never overridable through options.


`repo.add` requires explicit paths (there is no add-all flag in this RPC).
`repo.change(ref, { includes: { metadata: true } })` returns `metadata` with
schema version 1, the source change hash, recorded AI model/tool/request/session
fields, all six token counters, exact `costMicroUsd`, and recorded affected paths.
This projection is produced from atomic-core's decoded change; JavaScript does
not parse the opaque V3 bundle. Prompts, reasoning text/signatures and arbitrary
provider metadata are not included. An older addon may return no projection;
absence is not zero usage. Counters and micro-USD are generated uint64/Long values:
use strings or BigInt for arithmetic, never lossy Number conversion. Repeated
request identities may cover several changes; consumers must deduplicate and
surface conflicts rather than blindly summing per-change totals. A record's
index is only local to its change, and session IDs alone are not usage identities.

`metadata.graphSummary` carries the native `atomic change` graph report:
`verticesAdded`, `edgesChanged`, `contentBytes`, `filesChanged`, and `files`
rows with `symbol`, `path`, `info`. These are computed with the same Rust helpers
as the CLI, including per-path hunk aggregation and native ordering. Counters are
uint64/Long values; content bytes are the uncompressed change content, not the
serialized bundle size. Root ops may have a `(root)` row but do not count as
files. Render row strings as text, not HTML. A missing summary means an older
producer; a present zero summary means no graph operations. No bundle parsing,
graph traversal, CLI subprocess or client-side hunk reconstruction is needed.

For a single-change blast radius, opt in with
`repo.change({ hash }, { includes: { blastRadius: true } })`. `blastRadius`
contains the source hash, distinct `{ path, hop }` files (direct edits at hop 1,
incoming callers/importers at hop 2), actual `CALLS`/`INCLUDES` file edges, mode,
warnings and context. Rust compares recorded before/after sources and queries
the current repository KG without writing/enriching or reading working-copy
source. This is **not a historical or view-isolated dependency snapshot**.
`partial` is not a private change or proof of no downstream impact. Unsupported
parsers, unavailable content/KG, ambiguous entities and limits remain explicit.
There is no co-change fallback, probabilistic score or frontend binary decoder.

`await repo.recordedFile('src/main.ts')` returns `{ content, view }` for the
current working-copy view's recorded graph content, not on-disk or unsaved bytes.
This exposes the existing read-only `PreviewRestore`/`pristine_content` read; it
does **not** call restore, untrack or any mutation. A missing `content` is not an
empty file; a present zero-length buffer is an empty recorded file. Consumers
must check the observed `view` before labeling the baseline. Invalid/escaping
paths are rejected. An older producer may omit the observed view.

`GetChange` file contents also carry optional `beforeExists`/`afterExists` and
`isDirectory`. An explicitly false existence flag is a known absent diff side;
an omitted flag plus absent payload means unavailable/older producer, not an
empty revision. Present payloads (including zero-length ones) remain usable
from older producers. Editor consumers should not fabricate empty panes on
reconstruction failures or decode binary bytes as lossy text.

`GetChange` with `includes.metadata=true` also returns `intentContext` (schema 1,
bound to `changeHash`). `planId` is one known recorded governing reference;
`plans` retains each actual value and its `provenance_graph`/`session_turn`
source, session ID, stored provenance hash and matched zero-based turn. A turn
must match both the selected change hash and covering provenance identity.
Atomic resolves current UID/human-key aliases and returns current title/source
path metadata. `status` is `recorded`, `missing`, `ambiguous` or `partial`—it is
not a conformance result. Ambiguous governors are retained, not arbitrarily picked.

`associatedIntents` separately describes intent documents actually edited by the
change, including `committed_via` commitment/patch node evidence when present.
Those edits and intent-creation session links **never synthesize a planId**.
Legacy changes may legitimately have a null plan ID and an associated intent.
`validationStatus` is currently `not_checked`; no SHACL, signature or global
one-to-one proof is performed. Missing metadata is not a validation failure.
The query is read-only and does not backfill or rewrite old provenance.

`repo.record` requires a message and accepts the protobuf `expected` fence for
optimistic concurrency. View switching refuses dirty working copies unless
`bypassDirtyCheck` is explicitly requested. `repo.change` accepts a 32-byte hash,
a unique prefix, or a view-log sequence (`{ sequence: entry.sequence }`); use
`{ view: { name } }` for sequence lookup in a particular view. Options and
responses follow the generated protobuf contract: hashes are bytes, counters
may be `Long` values, and missing optional fields may be null. No command
spawns the CLI or connects to a daemon.

### Recorded-source review generation (read-only)

```ts
import { openRepository, type GenerateReviewOptions, type GenerateReviewResponse } from '@atomicdotdev/nodeatomic';

const repo = await openRepository('/absolute/path/to/repository');
const options: GenerateReviewOptions = { fromView: 'candidate', toView: 'dev' };
const response: GenerateReviewResponse = await repo.generateReview(options);
if (!response.report || response.report.schema !== 'atomic.review.report.v1') {
  throw new Error('Missing or unsupported review report');
}
// Parsing is optional and caller-owned; keep the original envelope for transport.
const report = JSON.parse(Buffer.from(response.report.payload!).toString('utf8'));
console.log(report.selection);
```

`repo.generateReview(options = {})` calls `/atomic.ReviewService/GenerateReview`
through the in-process native boundary. `GenerateReviewOptions` is generated
request properties without `repository`; even untyped callers cannot redirect
the repository instance through options. No subprocess, daemon or network fallback
is used. This requires a separately built Node-enabled producer with the new
review service; the retired `/atomic.TriageService/GenerateTriageReview` is not used.

Canonical selectors are **mutually exclusive**: `turn` (`SESSION:TURN`), `intent`
(canonical UID/human reference), `change` (full Base32 hash or unambiguous prefix),
`view` (recorded snapshot), or the required `fromView`/`toView` pair (source to
destination/base). Native code validates selection semantics, including which
options can be combined. `sessionId` is explicit invocation context, never inferred
from `ATOMIC_SESSION_ID`, cwd, or a latest-active-session lookup. With omitted
selectors, the native resolver owns default selection using the supplied context
or its recorded-work defaults. Unknown explicit sessions fail rather than silently
selecting different work.

Optional `findings` (at most **1 MiB**) and `riskProfile` (at most **64 KiB**) are
caller-owned UTF-8 JSON **bytes**, supplied as `Uint8Array` or Buffer—not filenames,
JSON strings or JS objects. The wrapper preserves them exactly, including whitespace
and **missing versus present zero-length** bytes. It does not read files, parse or
normalize these documents, or replace an empty document with absence. Native code
owns JSON/schema/size validation and returns errors for invalid documents. Malformed
JS property types reject with `TypeError`; native failures propagate unchanged.

The generated `GenerateReviewResponse` contains an optional `report: VersionedBytes`
with `schema` and `payload`. The wrapper returns the decoded native response, not
a handwritten or reserialized report AST. Payload bytes retain all native fields,
including selection, graph/analysis, source identities, view state and membership
pins, conformance `current_sources`, and scope inventory hashes. Consumers must
preserve these verification pins and the schema when transporting a report, reject
unsupported schemas before interpreting it, and revalidate freshness at export/use;
generation is **not signing, independent approval, or proof of signer trust**.

Reviews inspect recorded changes/view content, not unsaved or dirty working-copy
bytes. Generation does not record work, switch views, create sessions, publish or
approve anything. Native integration tests compare database bytes before and after
generation and check that dirty source remains untouched. Existing native repository
open/recovery rules still apply; this is not a repair API.

### Complete source-intent review workflow

All methods below use `AtomicRepository`'s in-process native boundary and return
their generated protobuf response types. The client owns repository routing,
including nested render selections; even untyped options cannot redirect it.

| Method | Purpose | Result payload |
| --- | --- | --- |
| `generateReview(options?)` | Recorded change/turn/intent/view/pair AST | `report`, `atomic.review.report.v1` |
| `renderReview({ format, selection?, details? })` | Fresh native text or offline HTML | `content`, `mediaType` |
| `prepareSourceReview(sourceIntent, options?)` | Read-only original-AC preview; optional `change`/findings bytes and `fresh` (native 0.25.0+) to bypass retained-review reuse | `subject`, `markdown`, `subjectRef`, `reportHash`; `existingReview` (`atomic.review.retained.v1`) when a retained review was returned on native 0.25.0+ |
| `findSourceReviews(sourceIntent, { change? })` | Native lookup of retained source reviews for one intent (native Atomic 0.25.0+ RPC, gated per method) | `reviews`, `atomic.review.lookup.v1` |
| `openReview(subject, { meta })` | Store the exact prepared subject as review work | `review`, `atomic.review.open.v1` |
| `getReview(reviewIntent)` | Stored Markdown/node/evidence and exact approval pins | `detail`, `atomic.review.detail.v1`; `sourceHash`, `subjectRef` |
| `approveReview(reviewIntent, options)` | Explicit human approval through Rust | `approval`, `atomic.review.approval-result.v1` |
| `inspectReviews()` | Current/historical signatures and applicability | `inventory`, `atomic.review.inventory.v1` |
| `cancelReviewJob(jobId, { meta })` | Signed-owned **legacy publisher job** cleanup only | `job`, `atomic.review.legacy-job.v1` |

Audited legacy compatibility: a build generated from Atomic 0.25.0 also accepts the
published **0.24.0** `PrepareSourceReview` closure (only `fresh` and `existing_review`
absent) so core eight-method reviews continue on 0.24.0 runtimes. On a 0.24.0 runtime,
`findSourceReviews` is rejected before dispatch by its per-method gate, while `fresh`
travels inside the permitted protobuf envelope and is ignored by 0.24.0's protobuf
decoder — do not rely on `fresh` forcing a fresh review on Atomic 0.24.0.

The corresponding `*Options`/`*Response` types, `ReviewRequestMeta` and
`ReviewSubjectBytes` are exported from `@atomicdotdev/nodeatomic`. Read operations do not create
review work. There is no Node workflow engine, JavaScript signing, CLI fallback,
automatic recording, insertion, push or approval.

```ts
import { randomUUID } from 'node:crypto';
import { openRepository, proto, type ApproveReviewOptions } from '@atomicdotdev/nodeatomic';

const repo = await openRepository('/absolute/path/to/repository');
const prepared = await repo.prepareSourceReview('PROJECT::author::123');
if (!prepared.subject || prepared.subject.schema !== 'atomic.review.subject.v1') {
  throw new Error('Unsupported pinned review subject');
}
const opening = { meta: { requestId: randomUUID() } };
// Forward the original VersionedBytes. Do not JSON.parse/stringify the subject.
const opened = await repo.openReview(prepared.subject, opening);
if (!opened.review || opened.review.schema !== 'atomic.review.open.v1') {
  throw new Error('Unsupported opened-review response');
}
// This small result contains the review identity; it is not the authority token.
const reviewId = JSON.parse(Buffer.from(opened.review.payload!).toString('utf8')).intent;
const html = await repo.renderReview({
  format: proto.ReviewOutputFormat.REVIEW_OUTPUT_FORMAT_HTML,
  selection: { view: 'candidate' },
});
// The host owns file saving, browser opening and VS Code webview CSP/navigation.

// Author/sync the existing vault judgment tasks, then show this exact stored
// revision to the human. Unsaved editor buffers are not stored review evidence.
const displayed = await repo.getReview(reviewId);

function onExplicitHumanApproval(identity: string) {
  const approval: ApproveReviewOptions = {
    meta: { requestId: randomUUID() },
    confirm: true,
    identity, // existing local identity NAME, selected explicitly by the human
    expectedSubject: displayed.subjectRef,
    expectedReviewSourceHash: displayed.sourceHash,
    // acceptedFindings: { F2: 'Finding-specific rationale supplied by the human' },
  };
  // Retain request before awaiting response, including if the promise rejects.
  // A lost response can be retried using this exact request, not a new ID.
  return { request: approval, response: repo.approveReview(reviewId, approval) };
}
```

Do not call approval merely because generation succeeded or an identity is
configured. `confirm` must be literal `true`; identity and both revision pins are
required. Preserve the pins from the document actually shown to the human. If
that revision changes, refresh/re-render and obtain consent again rather than
silently replacing stale pins. Native code verifies completed, evidenced AC
judgments, original implementation signatures, freshness, finding acceptance and
filesystem/database leases. A signature authenticates a declaration, not review
attention, independence, trust or defect-free code.

Every mutation requires caller-owned `meta.requestId`, a canonical lowercase
UUID v4. Wrappers never generate IDs, add timestamps, retry or normalize input.
Reuse the same ID and complete request only for an exact retry; changed inputs
under the same ID fail with `IDEMPOTENCY_MISMATCH`. `response.meta.replayed`
identifies a retained outcome, not a fresh assertion that current state is still
approved. Optional `observedAt` is a protobuf Timestamp, not a JS Date.

`subject` is schema-tagged **opaque bytes**; forwarding it through JS numbers can
corrupt integer evidence above `Number.MAX_SAFE_INTEGER`. The wrapper does not
parse or reserialize subjects or result payloads. Parse JSON only for display
with a lossless parser where 64-bit values matter, and retain original envelopes
for transport. Missing and empty input bytes remain distinct. Malformed JS types
fail with `TypeError` before native loading; native policy/schema/lease failures
propagate unchanged. Unknown subject schemas and malformed JSON bytes are native
admission decisions, not alternative client implementations.

Generation/rendering/preview are not approval. A view review validates included
intents and their existing signed coverage; it does not create a spanning review
intent or another approval ceremony. Cancellation is only for a retained legacy
publisher job: Rust checks signed ownership before retiring its owned credential,
and it never creates credentials or resumes an agent.

The embedded runtime is a **trusted-local** boundary. Private keys stay in Rust;
untrusted webviews/plugins must not receive a generic `call` bridge or inferred
consent. The editor host must authorize its commands. Producer review mutations
require private in-process context and reject bare network/sandbox calls; codec
generation alone grants no remote signing authority.

**Producer requirement:** the runtime must also implement the existing
`/atomic.ProvenanceService/DispatchTurnEvent` embedded route. An earlier local
v0.22.1 build advertised that method in its descriptor but did not dispatch it.
The producer repair under `ATOM::continuouslee::185` restores the canonical
handler and validation; the historical validation record in the rollout document
reports its native lifecycle results. A matching descriptor proves schema compatibility, not implementation
coverage. Keep the full native tests enabled—never add a CLI fallback, downgrade
the review contract or accept those lifecycle failures as a passing gate.

### Turn lifecycle and provenance

```ts
import { openRepository, type DispatchTurnEventOptions, type TurnEventBody } from '@atomicdotdev/nodeatomic';

const repo = await openRepository('/absolute/path/to/repository');
const options: DispatchTurnEventOptions = {
  agentId: 'opencode', // required registered agent key; never inferred
  agentDisplayName: 'OpenCode',
  // agentIdentity: callerResolvedIdentity,
};
const event = (eventType: string): TurnEventBody => ({
  sessionId: 'editor-session-123', eventType,
  timestamp: { seconds: Math.floor(Date.now() / 1000), nanos: 0 },
});
await repo.dispatchTurnEvent(event('session_start'), options);
await repo.dispatchTurnEvent({ ...event('turn_start'), prompt: 'Implement feature' }, options);
// Send pre_tool_use/post_tool_use around tools, preserving toolName/toolUseId.
// Make working-copy edits before turn_end; Atomic orchestrates recording.
const result = await repo.dispatchTurnEvent(event('turn_end'), options);
console.log(result.recorded, result.changeHash, result.view, result.files, result.warnings);
await repo.dispatchTurnEvent(event('session_end'), options);
```

`dispatchTurnEvent(event, options)` returns the generated `DispatchTurnEventResponse`.
`DispatchTurnEventOptions` includes every canonical request field except `repository`
and `event`, with **required `agentId: string`** and optional `agentDisplayName`,
`agentIdentity`, and `meta`. Identity selection is the caller's responsibility;
the wrapper does not load identities or invent an agent. Every call uses the
repository's explicit resolved reference, not process cwd.

Events use generated `TurnEventBody` properties: required non-empty `sessionId`,
one of `session_start`, `turn_start`, `pre_tool_use`, `post_tool_use`, `turn_end`,
`session_end`, and a required protobuf `timestamp` (seconds/nanos, not a Date).
Session IDs (including optional `parentSessionId`) must be path-safe and at most
255 UTF-8 bytes. Optional `rawJson` is **UTF-8 JSON bytes** (`Uint8Array` or Buffer),
not a JS object or JSON string. For example, use
`Buffer.from(JSON.stringify({ tool_input: { file_path: '/work/project/src/main.ts' } }))`.
Malformed inputs reject with `TypeError` before loading native code. Generated
timestamp seconds may be numbers or Long values; protobuf range/nanosecond limits
are enforced without substituting the current time.

This calls `/atomic.ProvenanceService/DispatchTurnEvent` in-process through the
existing protobuf boundary. It requires a Node-enabled producer with LocalService
dispatch support; an old runtime fails explicitly, with no CLI or RPC fallback.
Native errors, warnings, optional hashes/views and recording outcomes are returned
unchanged. A successful event does not necessarily record a change; always check
`recorded` and surface `warnings`. Session start can switch to an agent view;
session end keeps that view selected for review rather than restoring the parent.
Do not combine this lifecycle with a second independent hook recorder.

Receivers can validate an event **before durable acceptance** using the same
event-body checks that `dispatchTurnEvent` uses:

```ts
import { validateTurnEvent, type TurnEventBody } from '@atomicdotdev/nodeatomic';

function preflight(event: TurnEventBody): void {
  validateTurnEvent(event); // synchronous; throws TypeError for invalid input
  // Only after validation should the receiver durably accept this event.
}
```

`validateTurnEvent(event: TurnEventBody): void` is a pure, non-mutating preflight:
it does not load the native runtime, make an RPC/call, or access a repository.
It validates only the event body, **not authorization, agent registration,
request options, repository state, or a reservation**. Dispatch still validates
and executes through the native handler; successful preflight does not guarantee
successful dispatch or reserve a future lifecycle transition.

### Use the canonical messages directly

```ts
import { call, proto } from '@atomicdotdev/nodeatomic';

const resolved = proto.ResolveRepositoryResponse.decode(await call(
  '/atomic.DaemonService/ResolveRepository',
  proto.ResolveRepositoryRequest.encode({ path: '/work/project' }).finish(),
));
const response = proto.StatusResponse.decode(await call(
  '/atomic.RepositoryQueryService/Status',
  proto.StatusRequest.encode({ repository: resolved.repository }).finish(),
));
console.log(response.view);
```

The local dispatcher supports **ResolveRepository, Status, AddFiles, Record, Log,
GetChange, GenerateReview, DispatchTurnEvent, ListViews, CreateView, SwitchView, DeleteView, GetVaultEntry,
ListVaultEntries, GetVaultContext, and VerifyAttestation**. Vault mutations,
attestation creation, and other methods fail explicitly. Message codecs and TypeScript declarations are
generated from the descriptor embedded in the actual loaded libatomic addon.
There is no copied `.proto` tree, hand-written native status schema, or system
protoc requirement. Generated files live under `ts/generated/` and are copied
into `dist/`; they are build products, not another source of truth.

The gRPC-style method paths identify in-process function calls, not network RPCs.
The protobuf definitions do not require an RPC transport.

## Read-only vault API

```ts
import { openRepository } from '@atomicdotdev/nodeatomic';

const repo = await openRepository('/path/to/repository');
const intents = await repo.vault.listIntents();
const intent = await repo.vault.getIntent('CATA::continuouslee::2');
const allEntries = await repo.vault.list();
const context = await repo.vault.context({ query: ['native bindings'], maxEntries: 10 });
const signed = await repo.vault.getSignedIntent('CATA::continuouslee::2');

// Present facts separately. Neither one establishes signer trust.
console.log(signed.signatureValid, signed.sourceFresh, signed.signerDid);
// Exact stored signed JSON-LD; not a lift of an editable buffer.
console.log(signed.signedDocument);
```

`vault.get({ path: 'memory/example.md' })` reads a vault-relative path.
`vault.get`, `vault.list`, and `vault.context` accept generated request properties
without a repository reference; the resolved client supplies its own reference.
They return generated protobuf responses rather than CLI-formatted text. Missing
optional fields in these raw responses may be `null`.

`attestations.verify({ intentId: id }, { publicKey })` also supports an explicit
32-byte Ed25519 public key. Without it, the backend resolves the proof's signer
from an **existing public identity**, not the default private signing key.
`identityName` is an optional public-identity lookup hint and cannot be combined
with `publicKey`. No secret key is loaded or identity store initialized.

- `signatureValid === true`: the stored signed document's signature verifies.
- `signatureValid === false`: verification was performed and failed.
- `signatureValid == null`: verification couldn't be performed, e.g. unknown key.
- `sourceFresh`: separately compares the signed source anchor with the stored vault
  source; **not** with unsaved editor text or changed-but-unsynced disk files.
- `valid`: compatibility field, true only when both facts above are true.
- `signedRevision`: hash of the exact stored signed-document bytes.

A stale source can still have a valid historical signature. Unknown signer trust
must remain unknown. Malformed signed documents fail closed; no CLI, legacy
sidecar, signing, or filesystem fallback is used by this verification operation.
`getIntent()` requests the existing backend's raw-entry bundle for inspection;
its bundle is not itself a verification result.

**View-scoped vault reads are not yet implemented by the storage layer.** These
operations are repository-wide and return no ViewSnapshot. Any explicit `view`
request is rejected rather than silently ignored. Continuation cursors are also
rejected until implemented. This API enables vault access without the CLI; it does
not yet satisfy Catalyst's full view-isolation/snapshot acceptance criterion.

## Responsibility boundary

```text
nodeatomic (TypeScript + generated protobuf codecs)
  -> native/libatomic.node (compiled by the Atomic project)
  -> libatomic::LocalService
  -> existing libatomic handlers
  -> redb
```

Atomic owns both `libatomic/src/node.rs` (Node-API exports) and
`libatomic/src/local.rs` (local dispatch). Neither implementation resides here.
Its `node` feature is optional for ordinary Rust consumers.

The service shares routing state and gates across calls and Node worker threads,
but it does not retain open databases. libatomic executes database work on its
Tokio blocking pool and drops repository handles per call. No close method is
needed for a resolved `AtomicRepository` reference.

Invalid paths, non-repositories, malformed protobuf, unknown methods, and
contention timeouts reject the promise. `ATOMIC_SERVICE` and
`ATOMIC_DAEMON_SOCKET` do not select a backend here: calls are always local.

## Existing service behavior

The Status handler uses normal default options: untracked files are included,
but ignored untracked files are excluded according to `.atomicignore` and global
ignore rules. Already-tracked files remain subject to status checks. Filtering
happens in Atomic before ignored file contents are read or hashed, not in this
TypeScript wrapper. This package does not add reindexing or CLI presentation flags.

The earlier handler incorrectly used `StatusOptions::all()` and scanned ignored
dependencies/build artifacts; that behavior is fixed and covered by regression
tests. This correction is not a general Git-like performance claim.

redb's cross-process locks still apply. A writer in another process can delay
queries; libatomic uses its bounded wait controlled by `ATOMIC_DB_LOCK_WAIT_MS`
(currently defaults to 30 seconds). Existing upgrade/repair behavior can write
when recovery is necessary. Healthy queries are tested not to modify the DB.
This work does not evaluate redb v5 or change database topology.

## Tests

```sh
# After installing the addon:
npm test
ATOMIC_BIN=/path/to/atomic npm test
# Native service tests, in the Atomic project:
cd ~/Projects/atomic
cargo test --locked -p libatomic --test local_service_test
```

The integration tests require an installed Atomic CLI binary (`ATOMIC_BIN` or
`atomic` on PATH) only for temporary fixture setup, comparison, and verifying
that queries release handles. They do not compile it or require its source.
They configure an unusable daemon endpoint to ensure no service is needed; the
query itself never executes the CLI. Build-boundary tests run with an empty PATH
to prove that artifact installation/missing-addon errors don't need a toolchain.

The public package is `@atomicdotdev/nodeatomic`, under Apache-2.0, matching Atomic.
The Apache license ships in `LICENSE` with the JavaScript/types/codecs. Runtime release distribution,
Electron validation and extension publication remain separate responsibilities.
