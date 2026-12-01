# TGG Agent Coordination Protocol — v1

**Owner:** TGG  
**Agent:** Kilo Code (`kilo-code`)  
**Status:** Design specification (Phase 2)  
**Implements:** `tgg-agent/` (`tgg-agent/agent.mjs`, `tgg-agent/server.mjs`)

## Purpose

A standardized protocol for coordinating TGG development agents (Kilo Code, FreeBuff, and future agents) against the existing TGG Server infrastructure. The protocol reuses the existing TGG service HTTP interfaces — TGG Source, TGG Projects, and TGG Higgsfield — and does not invent any Kilo API or external execution mechanism.

## Guiding principles

1. **Build on existing systems.** The protocol speaks only to TGG Source (:10030), TGG Projects (:10020), and TGG Higgsfield (:10040). It does not create a competing job engine, registry, or control plane.
2. **Honest job status.** A job is never reported as `running` unless TGG Higgsfield has actually accepted it and its status reflects `running`. No fabricated progress or execution state.
3. **Explicit, recoverable states.** Job states are `queued | running | completed | failed | cancelled`. Terminal states are immutable. Checkpoints and events make work recoverable.
4. **No arbitrary shell execution.** The agent exposes no shell endpoint. Git push on TGG Source remains gated by `TGG_SOURCE_GIT_TOKEN`.
5. **No secrets in logs or responses.** Request/response bodies are never logged; error messages are sanitized.

## Protocol version

`tgg-agent-coordination.v1` — advertised in `/.well-known/tgg-agent.json` as `protocol`.

## Agent lifecycle

### Registration

A TGG agent registers itself in TGG Projects as both an **event** and an **asset**:

- `POST /v1/events` — type `kilo-agent-registered` (or `<agent>-agent-registered`), source_service `<agent>`, source_id `<agent_id>`
- `POST /v1/projects/<project_id>/assets` — type `<agent>-agent`, source_id `<agent_id>`

Registration records the agent's capabilities, the TGG services it integrates with, and its health at registration time. Registration is idempotent: registering the same `source_id` again creates a new event and re-upserts the asset (TGG Projects `createAsset` dedupes by `source_service` + `source_id`).

### Health

`GET /health` on each TGG service, aggregated by the agent. The agent reports `online` only when all three services respond OK; otherwise `degraded`. Health failures increment a counter and populate `last_error` with the list of down services.

### Status

`GET /v1/agent/status` returns the agent's identity, status, registered timestamp, last error, health-failure count, supported job states, and capabilities.

### Recovery

`recover()` re-runs health and, if the agent was previously registered and services are healthy, re-registers. This is the recovery entry point after a service outage or agent restart. It does not re-create jobs — job recovery is handled by TGG Higgsfield's worker (`resumeRunningJobs`) which re-attaches to running engine jobs by `engine_job_id`.

## Job model (reuses TGG Higgsfield)

The agent does not own job execution. It creates, reads, cancels, and retries jobs through TGG Higgsfield's existing job store:

| Operation | TGG Higgsfield endpoint | Agent method |
|---|---|---|
| Create job | `POST /v1/jobs` | `createJob` |
| Get job | `GET /v1/jobs/:id` | `getJob` |
| List jobs | `GET /v1/jobs?status=&project_id=` | `listJobs` |
| Cancel job | `POST /v1/jobs/:id/cancel` | `cancelJob` |
| Retry job | `POST /v1/jobs/:id/retry` | `retryJob` |

Job states are explicit and enforced by TGG Higgsfield's `job-store.mjs`: `queued | running | completed | failed | cancelled`. A terminal job cannot transition to another state (`job_already_terminal`). Only `failed` or `cancelled` jobs are retryable (`job_not_retryable` otherwise).

### Honest status rule

When `createJob` is accepted, the job is `queued`. The agent reports exactly that. It does not claim `running`, `completed`, or any progress unless TGG Higgsfield's worker has actually transitioned the job. A disconnected or never-launched worker is never reported as executing.

## Source control operations (reuses TGG Source)

| Operation | TGG Source endpoint | Agent method |
|---|---|---|
| List repos | `GET /v1/repos` | `listSourceRepos` |
| Create repo | `POST /v1/repos` | `createSourceRepo` |
| Create branch | `POST /v1/repos/:repo/branches` | `createSourceBranch` |
| Create commit | `POST /v1/repos/:repo/commits` | `createSourceCommit` |
| Create check-run | `POST /v1/repos/:repo/check-runs` | `createSourceCheckRun` |

Repo and branch names are validated against TGG Source's `safeName` pattern (`^[A-Za-z0-9._-]{1,100}$`). Check-run SHA must be a 40-char hex. Statuses are `queued | in_progress | completed`; conclusions `success | failure | neutral | cancelled | skipped | timed_out | action_required`.

## Project state (reuses TGG Projects)

| Operation | TGG Projects endpoint | Agent method |
|---|---|---|
| Create checkpoint/snapshot | `POST /v1/snapshots` | `createCheckpoint` |
| Record event | `POST /v1/events` | `recordEvent` |
| Read registry | `GET /v1/projects` | `getRegistry` |

Checkpoints record branch, SHA, build, release, and metadata. Events record type, source_service, source_id, repository, branch, SHA, title, and status. These make agent work auditable and recoverable.

## Retry policy

- Idempotent `GET` requests are retried up to 2 times on `service_unreachable` (500 ms backoff between attempts).
- State-changing `POST`/`PATCH` requests are NOT retried automatically, to avoid duplicate job/branch/commit creation. Callers decide whether to retry after inspecting the error.

## Error model

All responses are `{ok, status, code, data}`. `code` values:
- `ok` — success
- `service_unreachable` — service could not be contacted
- `invalid_json` — service returned non-JSON
- `http_<status>` — HTTP error status from the service

Agent-level validation errors throw synchronously (invalid repo/branch/sha/job-id/project-id/type/message). HTTP 500 errors are sanitized (`safeError`) before being returned — raw exception text, paths, and long tokens are redacted.

## What this protocol does NOT do

- It does not define a Kilo API. Kilo Code is the agent runtime; it calls this protocol through the agent's HTTP endpoints or the `TggAgent` class directly.
- It does not remotely execute arbitrary jobs. Job execution happens in TGG Higgsfield's worker against the `tgg-creative-engine` (or a configured provider bridge). There is no shell endpoint.
- It does not create a competing registry, job engine, or control plane.

## Coordination with FreeBuff

FreeBuff is the primary autonomous builder. Kilo Code is the coding agent. Both agents coordinate through the same TGG service interfaces:

- Both register as agents in TGG Projects (distinct `source_id` / `agent_id`).
- Both create jobs in TGG Higgsfield (distinct `project_context.assigned_agent`).
- Both read/write TGG Source repos, branches, commits, check-runs.
- Both record checkpoints and events in TGG Projects.

No agent assumes the other's API exists. Coordination is through shared TGG state (registry, jobs, events, snapshots), not through agent-to-agent calls.
