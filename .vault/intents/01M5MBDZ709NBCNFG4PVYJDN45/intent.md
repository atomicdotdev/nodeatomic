---
author: continuouslee
created_by: continuouslee <lee@atomic.dev>
goals: []
id: NODE::continuouslee::3
priority: medium
project: NODE
seq: 3
status: needs-review
title: Withdraw unrelated workflow bindings from broker scope
uid: 01M5MBDZ709NBCNFG4PVYJDN45
view: still-wind-b6e4
entry_type: intent
content_hash: CAUUMDRTBOFCDDSANLRFOHW4UGQ2CFBSAE7KFLFHWT7HKUWQJWFQ
created_at: 2026-10-23T12:33:12.145400+00:00
updated_at: 2026-10-23T12:33:12.145400+00:00
---
:::why
The user clarified that Reactor is an event broker. General workflow bindings are not required to capture agent events and forward existing event contracts, so this unstarted expansion is withdrawn.
:::

:::acceptance-criterion{#01M5MBDZ709NBCNFG4PVYJDN45-ac-1 status=met verifiedBy="superseding user instruction and turn edit ledger" evidence="Only this withdrawal metadata was edited in nodeatomic. No binding source, generated code or native tests were changed by the proposed expansion. No additional API completion is claimed."}
Record withdrawal without claiming new bindings or service coverage; preserve the existing typed event dispatch adapter as the required broker backend path.
:::

:::task{#01M5MBDZ709NBCNFG4PVYJDN45-1 status=done criteria=01M5MBDZ709NBCNFG4PVYJDN45-ac-1}
Document the superseding scope and leave the inspected repository binding implementation untouched by this workflow expansion.
::file-ref{path=ts/repository.ts}
:::

:::scope-in
Withdrawal metadata only; no binding implementation work was started.
:::

:::scope-out
No new general vault, intent, memory, signing, bootstrap or query wrappers just to migrate Reactor transports; no build or application CLI fallback.
:::

:::constraint
Expose additional bindings only when needed for actual agent-event ingestion/storage, not for copying CLI-oriented agent workflows. This attested withdrawal is not a completed-API claim.
:::
