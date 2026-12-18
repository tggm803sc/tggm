# TGG FLOW — Workflow Orchestration Engine

## What this is

`tgg-flow/` is TGG's in-house Agent, Workflow & Execution Orchestration Engine,
inspired by the capabilities of Orkes Conductor. It is a real, working platform
— not a mockup, static dashboard, or documentation-only project.

TGG FLOW provides:
- **Durable workflow execution** — workflows persist across restarts
- **Task and job orchestration** — tasks are created, claimed, executed, and tracked
- **Agent coordination** — agents register, receive jobs, report progress, return results
- **Parallel task execution** — multiple tasks can run concurrently within a workflow
- **Retry policies and failure recovery** — configurable retries with backoff
- **Workflow checkpoints** — execution state can be checkpointed and recovered
- **Event-driven execution** — events drive workflow transitions
- **Execution history and audit logs** — full event history per execution
- **Human approval gates** — human task type for manual approval
- **Scheduling and triggers** — extensible trigger system
- **Real-time execution monitoring** — API-based monitoring

## What it builds on (existing TGG systems, reused not duplicated)

| TGG system | Role | Already present |
|---|---|---|
| TGG Source (`tgg-source/`) | Code host: repos, branches, commits, check-runs | `:10030` |
| TGG Projects (`tgg-projects/`) | Project registry, snapshots, assets, events | `:10020` |
| TGG Higgsfield (`tgg-higgsfield/`) | Creative job foundation | `:10040` |
| TGG Agent (`tgg-agent/`) | Kilo Code agent integration | `:10050` |
| TGG App (`tgg-app/`) | Next.js frontend with Prisma/PostgreSQL | `:3000` |

## Architecture

```
tgg-flow/
  server.mjs          - Main API server (HTTP + workflow engine)
  workflow-store.mjs  - Durable storage: definitions, executions, tasks, agents, events
  openapi.json        - OpenAPI 3.0 spec
  manifest.json       - Discovery manifest (.well-known/tgg-flow.json)
  README.md           - This file
```

Storage is file-based in `/data/tgg-flow`, consistent with TGG Source, TGG Projects,
and TGG Higgsfield storage patterns. No external database, no API keys, no paid
services, no Gemini runtime dependencies.

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Service health |
| GET | `/.well-known/tgg-flow.json` | Discovery manifest |
| GET | `/openapi.json` | OpenAPI spec |
| GET | `/v1/flow/definitions` | List workflow definitions |
| POST | `/v1/flow/definitions` | Create workflow definition |
| GET | `/v1/flow/definitions/:id` | Get workflow definition |
| PATCH | `/v1/flow/definitions/:id` | Update workflow definition |
| DELETE | `/v1/flow/definitions/:id` | Delete workflow definition |
| GET | `/v1/flow/executions` | List executions |
| POST | `/v1/flow/executions` | Create execution |
| GET | `/v1/flow/executions/:id` | Get execution |
| PATCH | `/v1/flow/executions/:id` | Update execution |
| POST | `/v1/flow/executions/:id/checkpoints` | Create checkpoint |
| GET | `/v1/flow/tasks` | List tasks |
| POST | `/v1/flow/tasks` | Create task |
| GET | `/v1/flow/tasks/:id` | Get task |
| PATCH | `/v1/flow/tasks/:id` | Update task |
| POST | `/v1/flow/tasks/:id/claim` | Claim task for agent |
| GET | `/v1/flow/agents` | List agents |
| POST | `/v1/flow/agents` | Register agent |
| GET | `/v1/flow/agents/:id` | Get agent |
| PATCH | `/v1/flow/agents/:id` | Update agent |
| POST | `/v1/flow/agents/:id/heartbeat` | Agent heartbeat |
| GET | `/v1/flow/events` | List events |
| POST | `/v1/flow/events` | Record event |
| GET | `/v1/flow/locks` | List project locks |
| POST | `/v1/flow/locks/acquire` | Acquire a project lock and receive its fencing token |
| POST | `/v1/flow/locks/release` | Release an owned project lock; exact `fence_token` is required |
| POST | `/v1/flow/coordination/acquire-joint-lock` | Acquire external L1, verify it, then acquire TGG FLOW L2 |
| POST | `/v1/flow/coordination/release-joint-lock` | Preflight and release L2 then L1 with both fencing tokens |

## Task States

`pending | running | completed | failed | cancelled | skipped`

- Tasks start `pending`.
- Agents claim tasks via `POST /v1/flow/tasks/:id/claim`, transitioning to `running`.
- On completion, tasks transition to `completed` or `failed`.
- Failed tasks can be retried up to `max_attempts` with the configured `retry_policy`.

## Job States

`queued | running | completed | failed | cancelled`

Honest job status: a job is never reported as `running` unless it has actually been
claimed and started by an agent.

## Agent Registration

Agents register via `POST /v1/flow/agents` with:
- `name` — agent display name
- `agent_type` — `kilo`, `freebuff`, `tgg-ai`, `tgg-vfx`, `tgg-creative`, `tgg-world`, `future-worker`
- `capabilities` — array of capability strings
- `endpoint` — agent's reachable HTTP endpoint (optional)
- `project_id` — associated project (optional)

Agents send heartbeats via `POST /v1/flow/agents/:id/heartbeat` to stay marked `online`.

## Running TGG FLOW

```bash
TGG_FLOW_PORT=10060 node tgg-flow/server.mjs
```

Then: `http://127.0.0.1:10060/health`, `/.well-known/tgg-flow.json`, `/openapi.json`.

## Cross-System Lock Coordination

TGG FLOW uses two distinct lock layers when joint coordination is enabled:

1. **L1 external mutex** — select the first-party TGG Coordination provider with `TGG_COORDINATION_URL` and `TGG_COORDINATION_TOKEN`, or explicitly select the candidate FreeBuff integration with `FREEBUFF_MUTEX_URL`. TGG Coordination failures do not fall back to FreeBuff or local L2-only locking.
2. **L2 TGG FLOW project lock** — acquired only after L1 has been acquired and verified.

Project-lock release requires the exact L2 `fence_token`. Joint release requires both `fence_token` and `l1_fence_token`, and it fails closed if L1 status cannot be verified. A failed L2 release never triggers L1 release.

**Integration status:** the first-party TGG Coordination provider is connected and CI-tested, including shared PostgreSQL transactions across two independent provider processes on one CI host. Physical multi-host/failover certification remains open. A real FreeBuff-owned provider and its API contract are not yet connected or independently verified; the candidate endpoints in the integration gate are not claims about existing FreeBuff endpoints. Keep PR #40 draft until production gates pass.

## Security Boundary

- The TGG App proxy requires a signed, time-limited Steam player session and explicit operator allowlisting through server-side `TGG_FLOW_OPERATOR_PLAYER_IDS`.
- Missing or empty operator configuration denies access with HTTP 403; an authenticated player is not automatically an operator.
- The session signing key `TGG_PLAYER_SESSION_SECRET` must contain at least 32 random bytes and remain in the private runtime secret manager.
- Rotate/revoke sessions by rotating the signing secret; never expose either setting to browser code or commit real player IDs.


- No secrets are logged.
- No shell execution is exposed through any endpoint.
- No administrative endpoints are exposed to hosted applications.
- The core engine does not require external API keys; any external L1 provider must supply authenticated transport and authorization before production promotion.
- Request validation on all inputs.

## Integration with TGG Ecosystem

TGG FLOW integrates with existing TGG services through their supported HTTP APIs.
It does not replace TGG Source, TGG Projects, or TGG Higgsfield. It orchestrates
work across them.

Kilo Code and FreeBuff register as agents in TGG FLOW and receive tasks through
the task claim API. Task results are written back to TGG FLOW, and checkpoints
and events are recorded in TGG FLOW's durable storage.


## Compose deployment

The repository Compose topology includes `tgg-flow` and `tgg-coordination` on the private `tgg_backend` network. TGG FLOW receives `TGG_COORDINATION_URL=http://tgg-coordination:10070` and the shared internal service token; its durable workflow/evidence files use the `tgg_flow_data` volume. Peer containers can reach TGG FLOW at `http://tgg-flow:10060`. The service images are built by the TGG Framework Build Automation workflow.

### Release preparation

Objectives that request deployment, release, publishing or shipping queue build, test and review work. The planner records prerequisites with each task as it creates it. Plan responses report `release_handoff_required` for these objectives. Once preparation finishes, the authorized operator completes the release through the explicit release workflow using the verified artifact.
