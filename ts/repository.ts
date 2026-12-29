import { resolve } from 'node:path';
import { call, proto, requireReviewSupport as requireNativeReviewSupport } from './native.js';
import type { atomic as Contract } from './generated/proto.cjs';

export type GetVaultOptions = Omit<Contract.GetVaultEntryRequest.$Properties, 'repository'>;
export type ListVaultOptions = Omit<Contract.ListVaultEntriesRequest.$Properties, 'repository'>;
export type VaultContextOptions = Omit<Contract.GetVaultContextRequest.$Properties, 'repository'>;
export type VerificationOptions = Pick<Contract.VerifyAttestationRequest.$Properties, 'identityName' | 'publicKey' | 'view'>;
export type AddOptions = Omit<Contract.AddFilesRequest.$Properties, 'repository' | 'paths'>;
export type RecordOptions = Omit<Contract.RecordRequest.$Properties, 'repository' | 'message'>;
export type DispatchTurnEventOptions = Omit<Contract.DispatchTurnEventRequest.$Properties,
  'repository' | 'event' | 'agentId'> & { agentId: string };
export type TurnEventBody = Contract.TurnEventBody.$Properties;
export type DispatchTurnEventResponse = Contract.DispatchTurnEventResponse;
export type GenerateReviewOptions = Omit<Contract.GenerateReviewRequest.$Properties, 'repository'>;
export type GenerateReviewResponse = Contract.GenerateReviewResponse;
export type RenderReviewOptions = Omit<Contract.RenderReviewRequest.$Properties,
  'repository' | 'selection' | 'format'> & {
    selection?: GenerateReviewOptions | null;
    format: Contract.ReviewOutputFormat;
  };
export type RenderReviewResponse = Contract.RenderReviewResponse;
export type PrepareSourceReviewOptions = Omit<Contract.PrepareSourceReviewRequest.$Properties,
  'repository' | 'sourceIntent'>;
export type PrepareSourceReviewResponse = Contract.PrepareSourceReviewResponse;
export type FindSourceReviewsOptions = Omit<Contract.FindSourceReviewsRequest.$Properties,
  'repository' | 'sourceIntent'>;
export type FindSourceReviewsResponse = Contract.FindSourceReviewsResponse;
/** Preserve these schema-tagged bytes unchanged; never round-trip the payload
 * through JSON.parse/stringify when forwarding an authority-bearing subject. */
export type ReviewSubjectBytes = Contract.VersionedBytes.$Properties;
export type ReviewRequestMeta = Omit<Contract.RequestMeta.$Properties, 'requestId'> & { requestId: string };
export type OpenReviewOptions = Omit<Contract.OpenReviewRequest.$Properties,
  'repository' | 'subject' | 'meta'> & { meta: ReviewRequestMeta };
export type OpenReviewResponse = Contract.OpenReviewResponse;
export type GetReviewResponse = Contract.GetReviewResponse;
export type ApproveReviewOptions = Omit<Contract.ApproveReviewRequest.$Properties,
  'repository' | 'reviewIntent' | 'meta' | 'confirm' | 'identity' |
  'expectedSubject' | 'expectedReviewSourceHash'> & {
    meta: ReviewRequestMeta;
    confirm: true;
    identity: string;
    expectedSubject: string;
    expectedReviewSourceHash: string;
  };
export type ApproveReviewResponse = Contract.ApproveReviewResponse;
export type InspectReviewsResponse = Contract.InspectReviewsResponse;
export type CancelReviewJobOptions = Omit<Contract.CancelReviewJobRequest.$Properties,
  'repository' | 'jobId' | 'meta'> & { meta: ReviewRequestMeta };
export type CancelReviewJobResponse = Contract.CancelReviewJobResponse;
export type LogOptions = Omit<Contract.LogRequest.$Properties, 'repository'>;
export type ChangeOptions = Omit<Contract.GetChangeRequest.$Properties, 'repository' | 'ref'>;
export type ChangeMetadata = Contract.ChangeMetadata;
export type ChangeAIUsage = Contract.ChangeAIUsage;
export type ChangeTokenUsage = Contract.ChangeTokenUsage;
export type ChangeGraphSummary = Contract.ChangeGraphSummary;
export type ChangeFileSummary = Contract.ChangeFileSummary;
export type ChangeBlastRadius = Contract.ChangeBlastRadius;
export type ChangeImpactFile = Contract.ChangeImpactFile;
export type ChangeImpactEdge = Contract.ChangeImpactEdge;
export type ChangeIntentContext = Contract.ChangeIntentContext;
export type ChangePlanBinding = Contract.ChangePlanBinding;
export type ChangeIntentIdentity = Contract.ChangeIntentIdentity;
export type ChangeIntentAssociation = Contract.ChangeIntentAssociation;
export type StatusOptions = Contract.StatusOptions.$Properties;
export type ListViewsOptions = Omit<Contract.ListViewsRequest.$Properties, 'repository'>;
export type CreateViewOptions = Omit<Contract.CreateViewRequest.$Properties, 'repository' | 'name'>;
export type SwitchViewOptions = Omit<Contract.SwitchViewRequest.$Properties, 'repository' | 'view'>;
export type DeleteViewOptions = Omit<Contract.DeleteViewRequest.$Properties, 'repository' | 'view'>;
export type PushOptions = Omit<Contract.PushChangesRequest.$Properties, 'repository' | 'authHeaders' | 'remoteUrl'>;
export type PreviewSyncIdentityOptions = Pick<Contract.PreviewSyncIdentityRequest.$Properties, 'remote' | 'identity' | 'interactiveUser'>;
export type PreviewSyncIdentityResponse = Contract.PreviewSyncIdentityResponse;
export type PullOptions = Omit<Contract.PullChangesRequest.$Properties, 'repository' | 'authHeaders' | 'remoteUrl'>;
export type AddRemoteOptions = Pick<Contract.ManageRemotesRequest.$Properties, 'setDefault'>;
export type InsertViewOptions = Pick<Contract.InsertChangesRequest.$Properties,
  'meta' | 'allowConflicts' | 'expectedSnapshot' | 'sourceSnapshot' | 'applyDependencies' | 'dryRun'>;
export type PushResponse = Contract.PushChangesResponse;
export type PullResponse = Contract.PullChangesResponse;
export type InsertViewResponse = Contract.InsertChangesResponse;
/** A full binary hash, an unambiguous base32 prefix, or a view-log sequence. */
export type ChangeReference = { hash: Uint8Array } | { prefix: string } |
  { sequence: NonNullable<Contract.ChangeRef.$Properties['sequence']> };

function requireId(id: string): void {
  if (typeof id !== 'string' || id.trim().length === 0) throw new TypeError('a non-empty subject id is required');
}

function requireName(name: string): void {
  if (typeof name !== 'string' || !name.trim()) throw new TypeError('a non-empty view name is required');
}

function reviewOptions(value: unknown, method: string): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${method} requires an options object`);
  }
}

function reviewBytes(value: unknown, field: string): void {
  if (value != null && !(value instanceof Uint8Array)) {
    throw new TypeError(`${field} must be bytes (Uint8Array), not a path or parsed JSON`);
  }
}

function reviewMeta(meta: Contract.RequestMeta.$Properties | null | undefined): void {
  reviewOptions(meta, 'review mutation metadata');
  if (typeof meta?.requestId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(meta.requestId)) {
    throw new TypeError('review mutations require a caller-owned canonical UUID v4 requestId; reuse it with the same request when retrying');
  }
  if (meta.observedAt != null && (typeof meta.observedAt !== 'object' ||
      Array.isArray(meta.observedAt) || meta.observedAt instanceof Date)) {
    throw new TypeError('observedAt must be a protobuf Timestamp, not a Date or inferred clock');
  }
}

function reviewText(value: unknown, field: string): void {
  if (typeof value !== 'string' || !value.trim()) throw new TypeError(`${field} must be a non-empty string`);
}

function requireSessionId(id: unknown): void {
  if (typeof id !== 'string' || !id.trim() || id.includes('..') || /[/\\\0]/.test(id) ||
    Buffer.byteLength(id, 'utf8') > 255) {
    throw new TypeError('a non-empty session id without path traversal (at most 255 UTF-8 bytes) is required');
  }
}

const turnEventTypes = new Set(['session_start', 'session_end', 'turn_start', 'turn_end', 'pre_tool_use', 'post_tool_use']);

/** Pure, synchronous event-body preflight; throws TypeError without mutating
 * the event or loading native code. Not authorization or a reservation.
 */
export function validateTurnEvent(event: Contract.TurnEventBody.$Properties): void {
  if (!event || typeof event !== 'object' || Array.isArray(event)) throw new TypeError('a typed turn event is required');
  requireSessionId(event.sessionId);
  if (event.parentSessionId != null) requireSessionId(event.parentSessionId);
  if (typeof event.eventType !== 'string' || !turnEventTypes.has(event.eventType)) {
    throw new TypeError('eventType must be session_start, session_end, turn_start, turn_end, pre_tool_use, or post_tool_use');
  }
  const error = proto.TurnEventBody.verify(event);
  if (error) throw new TypeError(`invalid turn event: ${error}`);
  const timestamp = event.timestamp;
  const seconds = Number(timestamp?.seconds ?? 0);
  const nanos = timestamp?.nanos ?? 0;
  if (!timestamp || typeof timestamp !== 'object' || Array.isArray(timestamp) || timestamp instanceof Date ||
    !Number.isSafeInteger(seconds) || seconds < -62135596800 || seconds > 253402300799 ||
    !Number.isInteger(nanos) || nanos < 0 || nanos >= 1_000_000_000) {
    throw new TypeError('timestamp must be a protobuf Timestamp with valid seconds and nanos');
  }
  if (event.rawJson != null) {
    if (!(event.rawJson instanceof Uint8Array)) throw new TypeError('rawJson must be UTF-8 JSON bytes (Uint8Array)');
    try {
      JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(event.rawJson));
    } catch {
      throw new TypeError('rawJson must contain valid UTF-8 JSON');
    }
  }
}

/** A routing reference, not an open database. No close() is required.
 * Vault reads are currently repository-wide; explicit view selection fails
 * closed until the backend implements view-scoped vault revisions.
 */
export class AtomicRepository {
  constructor(
    readonly reference: Contract.RepositoryRef,
    readonly workspace: Contract.WorkspaceInfo | undefined,
  ) {}

  /** Validate the complete native review lifecycle without issuing any RPC. */
  requireReviewSupport(): void {
    requireNativeReviewSupport();
  }

  /** Track explicit working-copy paths; no implicit add-all or CLI fallback. */
  async add(paths: string[], options: AddOptions = {}): Promise<Contract.AddFilesResponse> {
    if (!Array.isArray(paths) || !paths.length || paths.some((p) => typeof p !== 'string' || !p.trim())) {
      throw new TypeError('add requires at least one non-empty path');
    }
    return proto.AddFilesResponse.decode(await call('/atomic.RepositoryMutationService/AddFiles',
      proto.AddFilesRequest.encode({ ...options, paths, repository: this.reference }).finish()));
  }

  /** Publish a change. Pass expected for optimistic concurrency when available. */
  async record(message: string, options: RecordOptions = {}): Promise<Contract.RecordResponse> {
    if (typeof message !== 'string' || !message.trim()) throw new TypeError('record requires a non-empty message');
    return proto.RecordResponse.decode(await call('/atomic.RepositoryMutationService/Record',
      proto.RecordRequest.encode({ ...options, message, repository: this.reference }).finish()));
  }

  /** Dispatch a typed lifecycle event through Atomic's in-process orchestrator.
   * Identity selection belongs to the caller; native warnings/errors are preserved.
   */
  async dispatchTurnEvent(
    event: Contract.TurnEventBody.$Properties,
    options: DispatchTurnEventOptions,
  ): Promise<Contract.DispatchTurnEventResponse> {
    if (!options || typeof options !== 'object' || Array.isArray(options) ||
      typeof options.agentId !== 'string' || !options.agentId.trim()) {
      throw new TypeError('dispatchTurnEvent requires a non-empty agentId');
    }
    validateTurnEvent(event);
    const request = { ...options, event, repository: this.reference };
    const error = proto.DispatchTurnEventRequest.verify(request);
    if (error) throw new TypeError(`invalid turn dispatch request: ${error}`);
    return proto.DispatchTurnEventResponse.decode(await call('/atomic.ProvenanceService/DispatchTurnEvent',
      proto.DispatchTurnEventRequest.encode(request).finish()));
  }

  /** Working-copy status through the in-process query handler. */
  async status(options: StatusOptions = {}): Promise<Contract.StatusResponse> {
    return proto.StatusResponse.decode(await call('/atomic.RepositoryQueryService/Status',
      proto.StatusRequest.encode({ repository: this.reference, options }).finish()));
  }

  /** Generate a recorded-source review without signing, publishing or mutating.
   * Session context is explicit; JSON documents and the versioned report stay bytes.
   * Native code owns selector semantics, JSON validation and source verification.
   */
  async generateReview(options: GenerateReviewOptions = {}): Promise<GenerateReviewResponse> {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('generateReview requires an options object');
    }
    for (const field of ['findings', 'riskProfile'] as const) {
      if (options[field] != null && !(options[field] instanceof Uint8Array)) {
        throw new TypeError(`${field} must be UTF-8 JSON bytes (Uint8Array)`);
      }
    }
    const request = { ...options, repository: this.reference };
    const error = proto.GenerateReviewRequest.verify(request);
    if (error) throw new TypeError(`invalid review request: ${error}`);
    return proto.GenerateReviewResponse.decode(await call('/atomic.ReviewService/GenerateReview',
      proto.GenerateReviewRequest.encode(request).finish()));
  }

  /** Native text/HTML rendering; file saving, browser opening and webview policy
   * belong to the caller. The client owns both outer and nested routing. */
  async renderReview(options: RenderReviewOptions): Promise<RenderReviewResponse> {
    reviewOptions(options, 'renderReview');
    if (options.format == null) throw new TypeError('renderReview requires an explicit output format');
    if (options.selection != null) {
      reviewOptions(options.selection, 'renderReview selection');
      reviewBytes(options.selection.findings, 'findings');
      reviewBytes(options.selection.riskProfile, 'riskProfile');
    }
    const request = { ...options, repository: this.reference,
      selection: options.selection == null ? options.selection : { ...options.selection, repository: this.reference } };
    const error = proto.RenderReviewRequest.verify(request);
    if (error) throw new TypeError(`invalid review rendering request: ${error}`);
    return proto.RenderReviewResponse.decode(await call('/atomic.ReviewService/RenderReview',
      proto.RenderReviewRequest.encode(request).finish()));
  }

  /** Read-only single-source preview. Machine evidence is not approval. */
  async prepareSourceReview(sourceIntent: string, options: PrepareSourceReviewOptions = {}): Promise<PrepareSourceReviewResponse> {
    requireId(sourceIntent);
    reviewOptions(options, 'prepareSourceReview');
    reviewBytes(options.findings, 'findings');
    const request = { ...options, sourceIntent, repository: this.reference };
    const error = proto.PrepareSourceReviewRequest.verify(request);
    if (error) throw new TypeError(`invalid source review request: ${error}`);
    return proto.PrepareSourceReviewResponse.decode(await call('/atomic.ReviewService/PrepareSourceReview',
      proto.PrepareSourceReviewRequest.encode(request).finish()));
  }

  /** Shared read-only lookup for retained source reviews matching a source
   * intent and optional governed change (including verified signed view-snapshot
   * reviews whose retained membership includes that change). */
  async findSourceReviews(sourceIntent: string, options: FindSourceReviewsOptions = {}): Promise<FindSourceReviewsResponse> {
    requireId(sourceIntent);
    reviewOptions(options, 'findSourceReviews');
    const request = { ...options, sourceIntent, repository: this.reference };
    const error = proto.FindSourceReviewsRequest.verify(request);
    if (error) throw new TypeError(`invalid source review lookup request: ${error}`);
    return proto.FindSourceReviewsResponse.decode(await call('/atomic.ReviewService/FindSourceReviews',
      proto.FindSourceReviewsRequest.encode(request).finish()));
  }

  /** Store the exact prepared subject, forwarding its original opaque bytes.
   * Never regenerates a preview, signs, records, inserts or pushes. */
  async openReview(subject: ReviewSubjectBytes, options: OpenReviewOptions): Promise<OpenReviewResponse> {
    reviewOptions(options, 'openReview');
    reviewMeta(options.meta);
    reviewOptions(subject, 'openReview subject');
    reviewText(subject.schema, 'subject schema');
    if (!(subject.payload instanceof Uint8Array)) throw new TypeError('subject payload must be the original Uint8Array bytes');
    const request = { ...options, subject, repository: this.reference };
    const error = proto.OpenReviewRequest.verify(request);
    if (error) throw new TypeError(`invalid pinned review request: ${error}`);
    return proto.OpenReviewResponse.decode(await call('/atomic.ReviewService/OpenReview',
      proto.OpenReviewRequest.encode(request).finish()));
  }

  /** Stored review detail and exact revision/subject pins for later approval. */
  async getReview(reviewIntent: string): Promise<GetReviewResponse> {
    requireId(reviewIntent);
    return proto.GetReviewResponse.decode(await call('/atomic.ReviewService/GetReview',
      proto.GetReviewRequest.encode({ reviewIntent, repository: this.reference }).finish()));
  }

  /** Explicit human action only. Native code owns signing, finding acceptance,
   * freshness and leases. No identity, request ID or consent is inferred here. */
  async approveReview(reviewIntent: string, options: ApproveReviewOptions): Promise<ApproveReviewResponse> {
    requireId(reviewIntent);
    reviewOptions(options, 'approveReview');
    reviewMeta(options.meta);
    if (options.confirm !== true) throw new TypeError('approveReview requires explicit human confirmation (confirm: true)');
    reviewText(options.identity, 'identity');
    reviewText(options.expectedSubject, 'expectedSubject');
    reviewText(options.expectedReviewSourceHash, 'expectedReviewSourceHash');
    const request = { ...options, reviewIntent, repository: this.reference };
    const error = proto.ApproveReviewRequest.verify(request);
    if (error) throw new TypeError(`invalid review approval request: ${error}`);
    return proto.ApproveReviewResponse.decode(await call('/atomic.ReviewService/ApproveReview',
      proto.ApproveReviewRequest.encode(request).finish()));
  }

  /** Retained current/historical evidence; authentication is not independence. */
  async inspectReviews(): Promise<InspectReviewsResponse> {
    return proto.InspectReviewsResponse.decode(await call('/atomic.ReviewService/InspectReviews',
      proto.InspectReviewsRequest.encode({ repository: this.reference }).finish()));
  }

  /** Cleanup of an existing signed-owned legacy job, never an agent resume. */
  async cancelReviewJob(jobId: string, options: CancelReviewJobOptions): Promise<CancelReviewJobResponse> {
    requireId(jobId);
    reviewOptions(options, 'cancelReviewJob');
    reviewMeta(options.meta);
    const request = { ...options, jobId, repository: this.reference };
    const error = proto.CancelReviewJobRequest.verify(request);
    if (error) throw new TypeError(`invalid legacy review cleanup request: ${error}`);
    return proto.CancelReviewJobResponse.decode(await call('/atomic.ReviewService/CancelReviewJob',
      proto.CancelReviewJobRequest.encode(request).finish()));
  }

  /** Paged change history; use the returned nextCursor for subsequent pages. */
  async log(options: LogOptions = {}): Promise<Contract.LogResponse> {
    return proto.LogResponse.decode(await call('/atomic.RepositoryQueryService/Log',
      proto.LogRequest.encode({ ...options, repository: this.reference }).finish()));
  }

  /** Get one change. includes.metadata returns a decoded, privacy-limited
   * metadata projection (including native graph/hunk summaries) alongside the canonical V3 bundle. uint64 counters and
   * micro-USD retain generated Long values; do not coerce them to JS numbers.
   */
  async change(ref: ChangeReference, options: ChangeOptions = {}): Promise<Contract.GetChangeResponse> {
    if (!ref || typeof ref !== 'object' || Object.keys(ref).length !== 1) {
      throw new TypeError('change requires exactly one hash, prefix, or sequence');
    }
    let reference: Contract.ChangeRef.$Properties;
    if ('hash' in ref && ref.hash instanceof Uint8Array && ref.hash.length === 32) {
      reference = { hash: { value: ref.hash } };
    } else if ('prefix' in ref && typeof ref.prefix === 'string' && ref.prefix.trim()) {
      reference = { prefix: ref.prefix };
    } else if ('sequence' in ref && (
      (typeof ref.sequence === 'number' && Number.isSafeInteger(ref.sequence) && ref.sequence >= 0) ||
      (typeof ref.sequence === 'object' && ref.sequence !== null &&
        Number.isInteger(ref.sequence.low) && Number.isInteger(ref.sequence.high) &&
        Number(ref.sequence.toString()) >= 0)
    )) {
      reference = { sequence: ref.sequence };
    } else {
      throw new TypeError('change requires a 32-byte hash, non-empty prefix, or non-negative safe sequence');
    }
    return proto.GetChangeResponse.decode(await call('/atomic.RepositoryQueryService/GetChange',
      proto.GetChangeRequest.encode({ ...options, ref: reference, repository: this.reference }).finish()));
  }

  /** Read the current working-copy view's recorded bytes. This uses the existing
   * read-only restore PREVIEW, never the restore mutation or the on-disk file.
   * Missing content is absent, not an empty file. The observed view is returned.
   */
  async recordedFile(path: string): Promise<{ content?: Uint8Array; view?: string }> {
    if (typeof path !== 'string' || !path.trim() || path.startsWith('/') || /^[A-Za-z]:/.test(path) || path.startsWith('\\') ||
      path.split(/[\\/]/).some((part) => part === '..')) throw new TypeError('recordedFile requires a repository-relative path');
    const response = proto.PreviewMutationResponse.decode(await call('/atomic.RepositoryQueryService/PreviewRestore',
      proto.PreviewRestoreRequest.encode({ repository: this.reference, paths: [path], contentPath: path }).finish()));
    return { content: response.pristineContent ?? undefined, view: response.view ?? undefined };
  }

  /** Preview native identity selection and local delegation health without
   * opening signing keys or contacting the server. Not a permission check. */
  async previewSyncIdentity(options: PreviewSyncIdentityOptions = {}): Promise<PreviewSyncIdentityResponse> {
    return proto.PreviewSyncIdentityResponse.decode(await call('/atomic.SyncService/PreviewSyncIdentity',
      proto.PreviewSyncIdentityRequest.encode({ repository: this.reference,
        remote: options.remote, identity: options.identity, interactiveUser: options.interactiveUser }).finish()));
  }

  /** Synchronize through native canonical sync; native code resolves credentials. */
  async push(options: PushOptions = {}): Promise<PushResponse> {
    const { repository: _repository, authHeaders: _headers, remoteUrl: _url, ...request } =
      options as Contract.PushChangesRequest.$Properties;
    return proto.PushChangesResponse.decode(await call('/atomic.SyncService/PushChanges',
      proto.PushChangesRequest.encode({ ...request, timeoutSecs: options.timeoutSecs ?? 300,
        repository: this.reference }).finish()));
  }

  /** Synchronize graph/view state and report any native materialization outcome. */
  async pull(options: PullOptions = {}): Promise<PullResponse> {
    const { repository: _repository, authHeaders: _headers, remoteUrl: _url, ...request } =
      options as Contract.PullChangesRequest.$Properties;
    return proto.PullChangesResponse.decode(await call('/atomic.SyncService/PullChanges',
      proto.PullChangesRequest.encode({ ...request, timeoutSecs: options.timeoutSecs ?? 300,
        importSidecars: options.importSidecars ?? true, repository: this.reference }).finish()));
  }

  readonly remotes = {
    list: async (): Promise<Contract.ListRemotesResponse> =>
      proto.ListRemotesResponse.decode(await call('/atomic.SyncService/ListRemotes',
        proto.ListRemotesRequest.encode({ repository: this.reference }).finish())),
    add: async (name: string, url: string, options: AddRemoteOptions = {}): Promise<Contract.ManageRemotesResponse> => {
      if (typeof name !== 'string' || !name.trim()) throw new TypeError('a non-empty remote name is required');
      if (typeof url !== 'string' || !url.trim()) throw new TypeError('a non-empty remote URL is required');
      return proto.ManageRemotesResponse.decode(await call('/atomic.SyncService/ManageRemotes',
        proto.ManageRemotesRequest.encode({ setDefault: options.setDefault, name, url,
          action: proto.RemoteAction.REMOTE_ACTION_ADD, repository: this.reference }).finish()));
    },
  };

  readonly views = {
    list: async (options: ListViewsOptions = {}): Promise<Contract.ListViewsResponse> =>
      proto.ListViewsResponse.decode(await call('/atomic.ViewService/ListViews',
        proto.ListViewsRequest.encode({ ...options, repository: this.reference }).finish())),
    create: async (name: string, options: CreateViewOptions = {}): Promise<Contract.CreateViewResponse> => {
      requireName(name);
      const bases = [options.fromView, options.parent, options.empty].filter((v) => v != null);
      if (bases.length > 1) throw new TypeError('choose only one view base: fromView, parent, or empty');
      return proto.CreateViewResponse.decode(await call('/atomic.ViewService/CreateView',
        proto.CreateViewRequest.encode({ ...options, name, repository: this.reference }).finish()));
    },
    switch: async (name: string, options: SwitchViewOptions = {}): Promise<Contract.SwitchViewResponse> => {
      requireName(name);
      return proto.SwitchViewResponse.decode(await call('/atomic.ViewService/SwitchView',
        proto.SwitchViewRequest.encode({ ...options, view: name, repository: this.reference }).finish()));
    },
    delete: async (name: string, options: DeleteViewOptions = {}): Promise<Contract.DeleteViewResponse> => {
      requireName(name);
      return proto.DeleteViewResponse.decode(await call('/atomic.ViewService/DeleteView',
        proto.DeleteViewRequest.encode({ ...options, view: name, repository: this.reference }).finish()));
    },
    /** Insert source membership/dependencies into target, never promote scope. */
    insert: async (source: string, target: string, options: InsertViewOptions = {}): Promise<InsertViewResponse> => {
      requireName(source);
      requireName(target);
      if (source === target) throw new TypeError('source and target views must differ');
      const views = await this.views.list();
      const targetRef = views.views.find((view) => view.name === target)?.ref;
      if (!targetRef) throw new Error(`target view not found: ${target}`);
      return proto.InsertChangesResponse.decode(await call('/atomic.RepositoryMutationService/InsertChanges',
        proto.InsertChangesRequest.encode({ meta: options.meta, allowConflicts: options.allowConflicts,
          expectedSnapshot: options.expectedSnapshot, sourceSnapshot: options.sourceSnapshot,
          applyDependencies: options.applyDependencies, dryRun: options.dryRun,
          fromView: source, targetView: target, target: targetRef, repository: this.reference }).finish()));
    },
  };

  readonly vault = {
    /** Equivalent stored-entry lookup to vault show / intent show / memory show. */
    get: async (options: GetVaultOptions): Promise<Contract.GetVaultEntryResponse> => {
      const bytes = await call('/atomic.VaultService/GetVaultEntry',
        proto.GetVaultEntryRequest.encode({ ...options, repository: this.reference }).finish());
      return proto.GetVaultEntryResponse.decode(bytes);
    },
    /** List stored entries; optional kind selects intent/memory/goal summaries. */
    list: async (options: ListVaultOptions = {}): Promise<Contract.ListVaultEntriesResponse> => {
      const bytes = await call('/atomic.VaultService/ListVaultEntries',
        proto.ListVaultEntriesRequest.encode({ ...options, repository: this.reference }).finish());
      return proto.ListVaultEntriesResponse.decode(bytes);
    },
    context: async (options: VaultContextOptions = {}): Promise<Contract.GetVaultContextResponse> => {
      const bytes = await call('/atomic.VaultService/GetVaultContext',
        proto.GetVaultContextRequest.encode({ ...options, repository: this.reference }).finish());
      return proto.GetVaultContextResponse.decode(bytes);
    },
    getIntent: async (id: string): Promise<Contract.GetVaultEntryResponse> => {
      requireId(id);
      return this.vault.get({ id, kind: proto.VaultEntityKind.VAULT_ENTITY_KIND_INTENT, includeBundle: true });
    },
    listIntents: async (): Promise<Contract.ListVaultEntriesResponse> =>
      this.vault.list({ kind: proto.VaultEntityKind.VAULT_ENTITY_KIND_INTENT }),
    /** Returns the exact stored signed JSON-LD and backend verification facts.
     * valid means signature-valid AND source-fresh. Use signatureValid and
     * sourceFresh separately; neither implies signer trust or buffer freshness.
     */
    getSignedIntent: async (id: string, options: VerificationOptions = {}): Promise<Contract.VerifyAttestationResponse> => {
      requireId(id);
      return this.attestations.verify({ intentId: id }, options);
    },
  };

  readonly attestations = {
    /** No signing, private-key access, or mutation. Public keys are 32 bytes.
     * Omitted publicKey resolves the proof's signer from existing public identities.
     * Unknown key yields absent signatureValid, not a proven-invalid signature.
     */
    verify: async (
      subject: Contract.AttestationTarget.$Properties,
      options: VerificationOptions = {},
    ): Promise<Contract.VerifyAttestationResponse> => {
      const targets = [subject.intentId, subject.memoryId, subject.changeHash, subject.graphStats]
        .filter((value) => value != null);
      if (targets.length !== 1) throw new TypeError('exactly one attestation subject is required');
      if (subject.intentId != null) requireId(subject.intentId);
      if (subject.memoryId != null) requireId(subject.memoryId);
      if (options.publicKey != null && options.identityName != null) {
        throw new TypeError('use publicKey or identityName, not both');
      }
      if (options.publicKey != null && !(options.publicKey instanceof Uint8Array)) {
        throw new TypeError('publicKey must be a Uint8Array');
      }
      if (options.publicKey != null && options.publicKey.length !== 32) {
        throw new TypeError('Ed25519 publicKey must be 32 bytes');
      }
      const bytes = await call('/atomic.AttestationService/VerifyAttestation',
        proto.VerifyAttestationRequest.encode({ ...options, subject, repository: this.reference }).finish());
      return proto.VerifyAttestationResponse.decode(bytes);
    },
  };
}

/** Resolve a repository once; calls use its reference without running Atomic CLI. */
export async function openRepository(path: string = process.cwd()): Promise<AtomicRepository> {
  if (typeof path !== 'string' || path.length === 0) throw new TypeError('repository path must be a non-empty string');
  const response = proto.ResolveRepositoryResponse.decode(await call(
    '/atomic.DaemonService/ResolveRepository',
    proto.ResolveRepositoryRequest.encode({ path: resolve(path) }).finish(),
  ));
  if (!response.repository) throw new Error('libatomic did not return a repository reference');
  return new AtomicRepository(proto.RepositoryRef.create(response.repository),
    response.workspace ? proto.WorkspaceInfo.create(response.workspace) : undefined);
}
