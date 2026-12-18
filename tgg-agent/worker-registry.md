# TGG Worker Registry Design — Phase 2

**Owner:** TGG  
**Status:** Design specification (Phase 2)  
**Implements:** Future work — no speculative worker code is created here.

## Purpose

Define the architecture for registering, authenticating, monitoring, disconnecting, recovering, and assigning work to distributed TGG workers. Workers are not implemented speculatively — only a worker that can actually execute is registered.

## Worker types (declared, not implemented)

| Worker | Can execute today? | Notes |
|---|---|---|
| TGG Server worker | Yes | TGG Higgsfield worker (`tgg-higgsfield/worker.mjs`) already exists and polls Higgsfield jobs |
| Remote Kilo agent | Partial | Kilo Code itself is the runtime; `tgg-agent` is the coordination layer. No remote execution endpoint exists. |
| FreeBuff agent | Unknown | FreeBuff has no verified API/agent endpoint in this repository. Not assumed. |
| Windows PC worker | No | Not implemented. A disconnected PC cannot execute jobs and must not be reported as available. |
| Unreal Engine worker | No | `unreal_compile_status: NOT_RUN_NO_UNREAL_BUILD_RUNNER` in TGG-PROJECT.json. Not implemented. |
| Blender worker | No | Not implemented. |
| Android build worker | No | No APK build pipeline exists yet (`docs/TGG-ANDROID-PLAYABLE-PATH.md` is a plan only). Not implemented. |

## Worker registration

A worker registers by declaring capabilities through TGG Projects (as an asset) and an event:

- `POST /v1/events` — type `<worker-type>-worker-registered`, source_service `tgg-worker`, source_id `<worker_id>`
- `POST /v1/projects/<project_id>/assets` — type `<worker-type>-worker`, source_id `<worker_id>`

The registration payload includes:
- `worker_id` — unique identifier
- `worker_type` — one of the declared types
- `capabilities` — truthful list of what the worker can actually do (e.g. `image-jobs`, `video-jobs`, `source-commit`, `check-run`)
- `status` — `online | offline | degraded | disconnected`
- `endpoint` — the worker's reachable HTTP endpoint (if any)
- `registered_at` — timestamp
- `last_heartbeat` — timestamp (where heartbeats are supported)

## Authentication

No worker authentication mechanism exists in this repository. Workers run on the local control plane (`127.0.0.1`) and are protected by network isolation, not by worker tokens. If remote workers are added later, authentication (e.g. `TGG_SOURCE_GIT_TOKEN`-style bearer tokens) must be designed and configured externally — not invented here.

## Status and heartbeats

Workers that run a loop (like TGG Higgsfield's worker) report status each cycle:
- `online` — worker loop running, engine/backend reachable
- `degraded` — worker loop running but backend unreachable
- `disconnected` — worker process not running / unreachable

The TGG Higgsfield worker already prints a JSON status line each cycle (`{ok, service, provider_mode, backend, checked_at}`). This is the model to follow.

Heartbeats: where a worker has an HTTP endpoint, a `/health` endpoint lets a coordinator verify liveness. A worker is marked `disconnected` after a configurable missed-heartbeat window. No heartbeat infrastructure exists yet — this is a design target, not implemented.

## Work assignment

Work is assigned through TGG Higgsfield's job store:
- A job is created with `project_context.assigned_agent` set to the worker/agent id.
- TGG Higgsfield's worker polls `GET /v1/jobs?status=queued` and claims jobs.
- A worker must never claim a job it cannot execute (truthful capability declaration).
- `cancelJob` / `retryJob` handle lifecycle transitions.

A disconnected PC (or any worker without a running loop) cannot execute jobs and must not be reported as `available` or `online`.

## Disconnection and recovery

- Disconnection is detected by missed heartbeats or by the worker process exiting.
- Jobs in `running` state when a worker disconnects are recovered by TGG Higgsfield's worker on restart (`resumeRunningJobs`), which re-attaches to running engine jobs by `engine_job_id`.
- Jobs in `queued` state are simply re-polled by the next available worker cycle.
- No job is ever reported as `running` unless the worker has actually started it.

## What this design does NOT do

- It does not implement Windows PC, Unreal Engine, Blender, or Android build workers. None of these have an execution path in this repository.
- It does not pretend a disconnected PC can execute jobs.
- It does not create a worker-to-worker messaging system. Coordination is through TGG Projects and TGG Higgsfield shared state.
