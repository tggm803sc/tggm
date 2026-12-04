# TGG Visual Intelligence — Architecture

## Architecture rule

Build on the current TGG control plane. Do not create duplicate repositories, project registries, task ledgers, credential stores, deployment systems or backup systems.

## Logical flow

TGG OS / TGG Hub / Desktop Workbench  
→ TGG Intelligence UI  
→ TGG Intelligence API  
→ Indexer + Policy Engine + Context Builder  
→ TGG Source / TGG Projects / TGG CONNECT / TGG Agent / TGG Deploy / TGG CI  
→ authorized local or cloud model adapters

## Responsibilities

**Workbench UI:** responsive desktop and Android views, project picker, command palette, diagnostics, diff review and durable job status.

**Intelligence API:** validates project scope and capabilities, builds minimal context, routes deterministic work to local tools and model-backed work to explicitly configured providers, and emits structured patches and evidence.

**Indexer:** incremental, content-hash-aware indexing. Pluggable language providers for JS/TS, JSON, Markdown, Python, C/C++, Unreal C++, shaders, Kotlin and asset metadata. Source remains authoritative; indexes are disposable and rebuildable.

**Policy engine:** project/path allowlists, per-adapter permissions, command allowlists, approvals, secret redaction, patch limits, timeouts and resource budgets.

**Context builder:** selected files, relevant symbol ranges, tests, manifests and diffs with provenance. Exclude secrets, environment files, credentials and unrelated data.

## Reuse map

| Need | Existing TGG owner | TGG VI responsibility |
|---|---|---|
| Canonical source | TGG Source | Read/search; propose approved changes |
| Project identity | TGG Projects | Resolve IDs and boundaries |
| Checkpoints/assets/events | TGG Projects | Request checkpoints and record evidence |
| Cross-workspace tasks | TGG CONNECT | Create scoped approval-gated envelopes |
| Agent orchestration | TGG Agent | Submit bounded commands and collect status |
| Builds/releases/rollback | TGG Deploy | Request approved operations |
| Certification | TGG CI | Invoke canonical checks and consume results |
| Creative jobs | TGG Higgsfield | Request supported jobs and save outputs through Projects |

## Operation contract

Each operation carries operation_id, project_id, actor, adapter_id, capability, explicit read/write paths, base revision or file hashes, approval state, risk level, resource limits, output references and evidence references.

State model: proposed → awaiting_approval → queued → running → completed / failed / cancelled. A task becomes completed only when its worker returns required evidence. A disconnected worker is offline/unknown, never falsely running.

## Safe patch transaction

1. Resolve project identity and current revision.
2. Validate project scope and path permissions.
3. Generate patch against known file contents.
4. Verify base hashes have not changed.
5. Show complete diff and risk summary.
6. Obtain required approval.
7. Apply through TGG Source or an authorized workspace adapter.
8. Run targeted checks and capture command, exit code and output references.
9. Create TGG Projects checkpoint and attach evidence.
10. Report completion only after required steps pass.

Reject stale patches and regenerate. Never overwrite newer user content.

## Proposed API surface

- GET /health
- GET /.well-known/tgg-intelligence.json
- GET /v1/projects
- GET /v1/projects/:id/overview
- POST /v1/indexes/:projectId/rebuild
- POST /v1/search
- POST /v1/diagnostics
- POST /v1/assist/ask
- POST /v1/assist/plan
- POST /v1/patches
- GET /v1/patches/:id
- POST /v1/patches/:id/approve
- POST /v1/patches/:id/reject
- POST /v1/tasks
- GET /v1/tasks/:id

These are design contracts until implementation and tests exist.

## Performance goals (not yet measured)

Keep the UI responsive during background indexing; index only changed files and invalidated dependencies; unload inactive project indexes; keep Android as a review/control client; run heavy indexing, builds and asset inspection on desktop/local runners. Expose scan counts, duration, cache hits and memory use when measurable.
