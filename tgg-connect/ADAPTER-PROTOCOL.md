# TGG CONNECT Adapter Protocol v1

## Purpose

An adapter is a small, permission-scoped integration running beside a platform or service. It translates TGG CONNECT task envelopes into that platform's supported API, CLI or explicit file-transfer mechanism. Adapters must not pretend an unavailable capability exists.

## Required adapter manifest

Each adapter publishes a JSON manifest with:
- `schema`: `tgg.connect.adapter.v1`
- stable `adapter_id` and human-readable `display_name`
- `version` and `runtime`
- `capabilities`: exact supported operations
- `health_url` or an equivalent local health callback
- `auth_modes`: secret reference, OAuth grant, local credential helper, or user-mediated handoff
- `scopes`: explicit repositories, projects, directories or accounts it may access
- `limits`: maximum artifact size, concurrency and supported transfer modes

## Standard task envelope

```json
{
  "schema": "tgg.connect.task.v1",
  "task_id": "uuid",
  "created_at": "ISO-8601",
  "requested_by": "tgg-user-or-agent-id",
  "project_id": "tgg-world",
  "operation": "artifact.transfer",
  "target_adapter": "adapter-id",
  "inputs": {},
  "credential_refs": ["secret://tgg/connect/adapter-id"],
  "approval": {
    "required": true,
    "policy": "project-default"
  },
  "idempotency_key": "stable-operation-key"
}
```

## Standard result envelope

```json
{
  "schema": "tgg.connect.result.v1",
  "task_id": "uuid",
  "adapter_id": "adapter-id",
  "status": "succeeded",
  "started_at": "ISO-8601",
  "finished_at": "ISO-8601",
  "outputs": {},
  "evidence": [],
  "error": null
}
```

Allowed task statuses: `queued`, `running`, `succeeded`, `failed`, `blocked`, `cancelled`.

## Safety and reliability rules

1. Least privilege: adapters receive only the scopes required for the task.
2. Secret isolation: task payloads contain secret references, never secret values.
3. Explicit external actions: deploy, publish, merge, delete, permission changes and paid actions require an applicable approval policy.
4. Idempotency: mutating operations must accept an idempotency key or implement a deduplication ledger.
5. Evidence: return immutable identifiers, checksums, commit SHAs, test summaries and canonical URLs where available.
6. Honest capability reporting: report `blocked` with a reason when a platform lacks an API, credential or transfer channel.
7. No arbitrary remote shell: adapters expose allowlisted operations, not a general command-execution endpoint.
8. Audit: record actor, adapter, project, operation, scope, approval, timestamps and outcome.
9. Retry safety: transient retries use bounded exponential backoff; never retry destructive operations blindly.
10. Data minimization: transfer only requested files and metadata; apply retention and deletion policies.

## Initial adapter IDs

- `tgg-source` — repository operations and Git smart HTTP.
- `tgg-projects` — project registry, assets, snapshots and save manifests.
- `tgg-relay` — verified artifact transfer.
- `github` — GitHub bootstrap/import and PR integration.
- `freebuff` — platform adapter when an authorized API or export mechanism is available.
- `kilo` — workspace adapter when an authorized API or local agent is available.
- `google-ai-studio` — AI Studio workflow integration through supported APIs and explicit user authorization.
- `android-companion` and `windows-companion` — device-side local agents.

These are protocol identities, not claims that every adapter is already implemented or connected.
