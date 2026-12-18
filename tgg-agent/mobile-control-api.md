# TGG Mobile Control API — Android-First Design Spec

**Owner:** TGG  
**Status:** API + integration specification only (Phase 2)  
**Implementation:** Backed by existing `tgg-agent/` endpoints — no new application is built. Android is the primary control device; PC remains compatible via the same HTTP JSON API.

## Purpose

Prepare the API surface for a mobile-friendly TGG Build Control command center. The spec maps each mobile screen to an existing `tgg-agent` HTTP endpoint. No duplicate standalone application is created; an existing TGG dashboard (`tgg-projects/` UI, `tgg-app/`) can be extended to consume these endpoints.

## Base

All endpoints are served by `tgg-agent/server.mjs` on `TGG_KILON_AGENT_PORT` (default `:10050`, bound to `0.0.0.0`). Responses are JSON. No secrets are logged or returned.

| Endpoint | Method | Purpose | Mobile screen |
|---|---|---|---|
| `/health` | GET | Aggregated health of TGG Source / Projects / Higgsfield | Project dashboard (top status bar) |
| `/.well-known/tgg-agent.json` | GET | Agent capabilities manifest | Agent dashboard / capability discovery |
| `/v1/agent/status` | GET | Agent identity, status, last error, health failures | Agent dashboard |
| `/v1/agent/jobs` | GET | List jobs (optionally `?status=` and `?project_id=`) | Build queue / active / completed / failed jobs |
| `/v1/agent/jobs` | POST | Create a new TGG Higgsfield job | Job launching |
| `/v1/agent/jobs/:id` | GET | Get a single job | Job detail / build report |
| `/v1/agent/jobs/:id/cancel` | POST | Cancel a job | Failed/active job control |
| `/v1/agent/jobs/:id/retry` | POST | Retry a failed/cancelled job | Job recovery |
| `/v1/agent/source/repos` | GET | List TGG Source repositories | Repository status |
| `/v1/agent/source/repos` | POST | Create a TGG Source repo | Repository setup |
| `/v1/agent/source/repos/:repo/branches` | POST | Create a branch | Branch creation |
| `/v1/agent/source/repos/:repo/commits` | POST | Create a commit | Commit / diff review |
| `/v1/agent/source/repos/:repo/check-runs` | POST | Create a check-run | Build checkpoints |
| `/v1/agent/checkpoints` | POST | Create a TGG Projects checkpoint/snapshot | Project checkpoints |
| `/v1/agent/events` | POST | Record a TGG Projects event | Agent activity / follow-up instructions |
| `/v1/agent/registry` | GET | Read TGG Projects registry | Project overview |

## Job states (explicit, recoverable)

`queued | running | completed | failed | cancelled`

- A job is `queued` when TGG Higgsfield accepts it. The agent never reports `running` unless Higgsfield has transitioned it.
- Terminal states (`completed`, `failed`, `cancelled`) are immutable.
- Only `failed` or `cancelled` jobs are retryable.

## Mobile control flows

### Project overview
`GET /health` + `GET /v1/agent/registry` → list of TGG projects, service health, agent status.

### Agent activity
`GET /v1/agent/status` + `GET /v1/agent/jobs?project_id=tgg-kilo` → what the Kilo Code agent is doing, last error, registered jobs.

### Build queue / active / completed / failed
`GET /v1/agent/jobs?status=queued`, `?status=running`, `?status=completed`, `?status=failed`.

### Job launching
`POST /v1/agent/jobs` with `{project_id, mode, preset, prompt, source_repo, source_branch, source_sha, project_context}`.

### Build reports + artifact access
`GET /v1/agent/jobs/:id` → job output, error, progress. Artifacts are stored in TGG Projects (`/v1/assets`) and referenced from job metadata.

### Project checkpoints
`POST /v1/agent/checkpoints` → create a checkpoint; checkpoints are listed via TGG Projects (`/v1/snapshots`).

### Repository status
`GET /v1/agent/source/repos` → repos, branch, head SHA.

### Job recovery / follow-up instructions
`POST /v1/agent/jobs/:id/retry` (failed/cancelled only); `POST /v1/agent/events` → record follow-up instructions as an event.

## Security boundary (mobile)

- No secrets in responses or logs.
- No shell execution endpoint.
- No admin endpoints exposed to hosted applications.
- Git push on TGG Source remains gated by `TGG_SOURCE_GIT_TOKEN` (not configured here).
- All endpoints are local control plane (`127.0.0.1` by default); remote access requires externally configured transport security.

## What this spec does NOT do

- It does not build an Android APK or a standalone mobile app (`docs/TGG-ANDROID-PLAYABLE-PATH.md` is a plan only; no APK exists).
- It does not create a duplicate dashboard — `tgg-projects/` already has a web UI, and `tgg-app/` is the Next.js application layer. This API is for those to extend.
- It does not assume FreeBuff has a mobile endpoint. Coordination with FreeBuff is through shared TGG state, not a mobile API.
