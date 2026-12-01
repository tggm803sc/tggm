# FreeBuff Compatibility Matrix — Phase 2

**Owner:** TGG  
**Status:** Design specification (Phase 2)  
**Coordination rule:** FreeBuff is performing a cross-system audit. This matrix documents the current state; it does not assume FreeBuff has an API or agent endpoint until verified.

## Systems in scope

| System | Role | Repository | Service (port) | Auth | Capabilities | Integration limitations | Required coordination |
|---|---|---|---|---|---|---|---|
| **FreeBuff** | External build system (claimed) | Not present in this repo | None verified | None verified | None verified | No FreeBuff code, API, or agent endpoint exists in this repository. Cannot assume integration points. | Verify FreeBuff's API before integrating. Do not create a competing FreeBuff job executor. |
| **Kilo Code** | Coding agent / coordination layer | `/workspace/app` | `tgg-agent` (:10050) | None (local control plane) | Agent registration, health, status, jobs, source repos/branches/commits/check-runs, checkpoints, events, registry | Builds on TGG Source/Projects/Higgsfield only. No Kilo API assumed. No shell execution exposed. | Register as `kilo-code` agent in TGG Projects; use `assigned_agent: kilo-code` on jobs. |
| **TGG Server** | Hosting, storage, deployment infrastructure | `tgg-source`, `tgg-projects`, `tgg-higgsfield` | `:10030` (source), `:10020` (projects), `:10040` (higgsfield) | `TGG_SOURCE_GIT_TOKEN` for git push (not configured) | Code host, registry/snapshots/assets/events, job foundation, CI receipts | OCI infra apply-ready but missing credentials (`terraform_plan: NOT_RUN_MISSING_CREDENTIALS`). | Use existing HTTP APIs only. Do not expose admin endpoints to hosted apps. |
| **TGG Source** | Primary TGG-owned GitHub-style code host | `tgg-source/` | `:10030` | `TGG_SOURCE_GIT_TOKEN` (not set) | Repos, branches, commits, history, compare, search, issues, pulls, merges, tags, releases, check-runs, bundles, restore | GitHub is legacy bootstrap/import only. Protected branches require PR + checks. | Create repos/branches/commits/check-runs through agent. Respect `require_checks` before merge. |
| **TGG Projects** | Project registry, checkpoints, assets, events, save manifests | `tgg-projects/` | `:10020` | None (local) | Registry, snapshots, assets, events, sealed save manifests, Save Everything + SHA-256 verify | Storage in `/data/tgg-projects` (outside git repo). | Register `tgg-kilo` project; record agent assets/events; read registry for project identity. |
| **TGG Higgsfield** | Creative/build job foundation | `tgg-higgsfield/` | `:10040` | None (local); bridge requires `TGG_HIGGSFIELD_PROVIDER_BRIDGE_URL` + `TOKEN` (not configured) | Jobs (queued/running/completed/failed/cancelled), cancel, retry, checkpoints, assets, events, provider catalog, game-asset profile | Bridge mode fail-closed without credentials. Local engine only today. | Create jobs via agent; worker polls queued jobs. Do not falsely report running jobs. |
| **GitHub** | Legacy bootstrap / source-control authority | `tggm803sc/tggm` | `github.com` | GitHub token (not in repo) | Import/bootstrap only | Legacy history import PAUSED — connected GitHub cannot read the legacy repository. | Shared source-of-truth for branches/commits/PRs; no automatic merge to main without authorization. |
| **Future PC workers** | Distributed execution | Not present | None | None | None | No PC worker implementation exists. A disconnected PC cannot execute jobs. | Register only workers that can actually execute. Truthful capability declarations. |

## Compatibility findings

1. **No FreeBuff integration point exists.** There is no FreeBuff code, API, or agent endpoint in this repository. Any claim that FreeBuff can be called by Kilo (or vice versa) is unverified. Coordination between Kilo and FreeBuff happens only through shared TGG state (registry, jobs, events, snapshots), not through agent-to-agent calls.

2. **Kilo and FreeBuff are complementary, not competing.** Kilo = coding agent; FreeBuff = primary autonomous builder. Both register as agents in TGG Projects with distinct `agent_id`/`source_id`. Both create jobs in TGG Higgsfield with distinct `project_context.assigned_agent`. Both reuse TGG Source/Projects/Higgsfield.

3. **Authentication boundary.** No inter-agent auth exists. All services run on `127.0.0.1` local control plane. Remote access requires externally configured tokens (`TGG_SOURCE_GIT_TOKEN`, Higgsfield bridge token) — not present, not invented here.

4. **No duplicate systems.** Kilo does not create a job engine, registry, or control plane. It reuses TGG Higgsfield's job store and TGG Projects' registry. FreeBuff must not create a competing job executor either.

## Required coordination (next batch)

- Confirm FreeBuff's API/agent endpoint (if any) before designing agent-to-agent integration.
- Agree on a shared `project_context.assigned_agent` convention so Kilo and FreeBuff jobs are distinguishable in TGG Higgsfield.
- Agree on checkpoint/event naming conventions so both agents' work is auditable in TGG Projects.
- Do not implement overlapping TGG Server integrations while FreeBuff is auditing.
