# Kilo Code TGG Agent — Phase 2 Hardening

## What this is

`tgg-agent/` is the Kilo Code integration layer for the TGG development ecosystem.
It connects Kilo Code into the existing TGG platform **without replacing, breaking,
duplicating or unnecessarily rebuilding** any existing system.

It is production-hardened: input validation, request timeouts, retry policy,
service-disconnection handling, sanitized errors, secret redaction, no shell
execution, and honest job status (a job is never reported as `running` unless
TGG Higgsfield has actually accepted it).

## What it builds on (existing TGG systems, reused not duplicated)

| TGG system | Role | Already present |
|---|---|---|
| TGG Source (`tgg-source/`) | Primary TGG-owned GitHub-style code host: repos, branches, commits, check-runs, releases, bundles | `tgg-source/server.mjs` (:10030) |
| TGG Projects (`tgg-projects/`) | Project registry, snapshots/checkpoints, assets, events, sealed save manifests | `tgg-projects/server.mjs` (:10020) |
| TGG Higgsfield (`tgg-higgsfield/`) | Job foundation: queued/running/completed/failed/cancelled, cancel, retry, worker | `tgg-higgsfield/server.mjs` (:10040) |

## What is new / changed in this change

- `tgg-agent/agent.mjs` — `TggAgent` class (v2) wrapping the three existing TGG service HTTP APIs, plus `createAgentServer()` exposing a mobile-friendly JSON command endpoint (:10050). Adds validation helpers, retry on idempotent GETs, sanitized 500 errors, `lastError` tracking, recovery, and honest job status.
- `tgg-agent/server.mjs` — entry point. Adds 1 MiB body limit, invalid-JSON → 400, 405 Method Not Allowed, `x-tgg-agent-id` header, sanitized error responses.
- `tgg-agent/manifest.json` — `/.well-known/tgg-agent.json` capabilities manifest (v2). No misleading `openapi` claim; no spec exists for it.
- `tgg-agent/README.md` — this file (required connections + security boundary).
- `tgg-agent/coordination-protocol.md` — TGG Agent Coordination Protocol v1 design.
- `tgg-agent/worker-registry.md` — future worker registration design (no speculative workers).
- `tgg-agent/compatibility-matrix.md` — FreeBuff compatibility matrix.
- `tgg-agent/project-identity.md` — standardized project identity mapping.
- `tgg-agent/mobile-control-api.md` — Android-first mobile control API spec.
- `scripts/test-tgg-agent-integration.mjs` — Phase 1 integration test (live services).
- `scripts/test-tgg-agent-hardening.mjs` — Phase 2 hardening test (validation, service unavailable, job lifecycle, cancellation, retry, secret leakage, recovery).
- `tgg-projects/registry.json` — `tgg-kilo` project entry (registry extended, not duplicated).
- `package.json` — `check:tgg-agent` and `check:tgg-agent-hardening` scripts.

## Supported integrations (implemented and tested)

- Agent registration as a TGG Projects asset + event
- Agent health check across TGG Source / Projects / Higgsfield
- Agent status reporting (honest job states: queued, running, completed, failed, cancelled)
- Agent recovery after service degradation
- TGG Source: list repos, create repo, create branch, create commit, create check-run
- TGG Higgsfield: create job, get job, list jobs, cancel, retry (reuses existing job store)
- TGG Projects: create checkpoint/snapshot, record event, read registry

## Integrations requiring user connection / authorization

None for Phase 2. The agent uses only existing local TGG service HTTP APIs.
No Kilo Code API is assumed, undocumented or otherwise. No external credentials are
required or stored.

## External connections required (documented precisely)

Kilo Code itself is the agent runtime. `tgg-agent` does not call any Kilo API.
To run the agent command server alongside the TGG services:

```bash
# Terminal 1: TGG Projects
TGG_PROJECTS_PORT=10020 node tgg-projects/server.mjs
# Terminal 2: TGG Source
TGG_SOURCE_PORT=10030 node tgg-source/server.mjs
# Terminal 3: TGG Higgsfield
TGG_HIGGSFIELD_PORT=10040 node tgg-higgsfield/server.mjs
# Terminal 4: Kilo Code agent
TGG_KILON_AGENT_PORT=10050 node tgg-agent/server.mjs
```

Then: `http://127.0.0.1:10050/health`, `/.well-known/tgg-agent.json`, `/v1/agent/status`.

## Security boundary

- No secrets are logged by `tgg-agent` (request/response bodies are never logged).
- Error messages are sanitized (`safeError`) before being returned — paths and long tokens are redacted.
- No shell execution is exposed through any endpoint.
- No administrative endpoints are exposed to hosted applications.
- Git push on TGG Source remains gated by `TGG_SOURCE_GIT_TOKEN` (not set here).
- Control-plane isolation is respected: `tgg-agent` only calls TGG service APIs it is given.
- Request bodies are capped at 1 MiB.

## How to run tests

```bash
# Phase 1 integration test (live services, happy path)
npm run check:tgg-agent

# Phase 2 hardening test (validation, failures, recovery, secret leakage)
npm run check:tgg-agent-hardening
```

Both tests start the three existing TGG services (reused, not duplicated), exercise
the agent, then shut everything down.

## Design documents (Phase 2, no new code)

- `coordination-protocol.md` — agent coordination protocol v1
- `worker-registry.md` — future worker registration design
- `compatibility-matrix.md` — FreeBuff compatibility matrix
- `project-identity.md` — project identity mapping
- `mobile-control-api.md` — Android-first mobile control API spec


## Controlled Visual Intelligence patch application

The internal approval flow is exposed through:

- `POST /v1/agent/visual-intelligence/refactor/approve` — verifies the current TGG Source base, prepares a read-only patch preview, and issues a short-lived HMAC approval bound to the exact patch digest and `tgg/patch/<nonce>` branch.
- `POST /v1/agent/visual-intelligence/refactor/apply` — re-previews the exact inputs, persists the signed approval in TGG Projects, creates a pre-apply checkpoint, rechecks the base branch, creates a dedicated patch branch, rechecks the base again, consumes the nonce once, compare-and-commits with the expected branch head, and opens a draft TGG Source pull request.
- `POST /v1/agent/visual-intelligence/refactor/rollback` — closes an unmerged draft PR and deletes only the exact generated patch branch after verifying its expected head; merged PRs, changed branch heads and mismatched targets are refused. The base branch is never reverted or changed.

Both endpoints require `Authorization: Bearer <TGG_PROJECTS_INTERNAL_TOKEN>`. The agent and Projects services must share `TGG_PROJECTS_INTERNAL_TOKEN` and `TGG_PATCH_APPROVAL_SECRET`; both values must be at least 32 bytes and must never be committed or exposed to browser clients. If either secret is missing, the operation fails closed. The apply workflow never writes to the base/protected branch, merges, or deploys. A draft pull request is left for review and required checks.
