# TGG ecosystem bridge — audit and integration plan

Status: **audit complete, no integration code written.**
Audited: 2026-11-30, from the FreeBuff cloud workspace.
Owners: FreeBuff (TGG Server hosting plane), Kilo (TGG Agent plane).

This document is the coordination contract between the two builders. It records
what was actually verified, what could not be reached, where the existing systems
overlap, and the exact order in which the bridge may be built. Nothing here
authorises a merge, a push or a deployment.

## 1. What this audit could and could not verify

| Question | Result |
| --- | --- |
| Repository used by this workspace | `tggm803sc/tggm`, remote `origin` |
| Branch | `recovery/tgg-graphics-studio-1deb130` |
| HEAD | `70764d5` — *Scope backup exclusions to app-level transient paths* |
| Kilo branch `kilo/tgg-agent-integration-foundation` | **Not present.** 47 remote heads, no `kilo/*` ref |
| Kilo commit `d439ce6` | **Not present.** Not a local object, and no remote ref resolves to it |
| Kilo's 33/33 assertions | **Not reproduced.** No code, branch or service to run them against |
| TGG Source `:10030` | **Not reachable** (connection refused on loopback) |
| TGG Projects `:10020` | **Not reachable** |
| TGG Higgsfield `:10040` | **Not reachable** |
| TGG Agent `:10050` | **Not reachable**; no such directory on any published ref |
| TGG Server | **Reachable**: `:3003`, `/api/v1/health` 200, capabilities include `deployments`, `rollback`, `retention`, `full-backups` |

The Kilo report describes the `tgg-*` services in `tggm803sc/tggm`. Those services
do exist in this repository — but on `origin/main`, in a tree this workspace does
not have checked out. This workspace has never contained `tgg-source/`,
`tgg-projects/`, `tgg-higgsfield/` or `tgg-agent/`; `grep -ri higgsfield` over the
working tree returns nothing.

No shared filesystem, no shared branch and no shared runtime exists between the
two builders today. Kilo's evidence is therefore accepted as reported, not
independently confirmed.

## 2. The structural finding

`HEAD` and `origin/main` are **unrelated histories**:

```
HEAD root       918df93  Initial cloud project
origin/main     8cfa03a  chore(tgg): initialize primary TGG repository
merge-base      (none)
shared commits  0
only on HEAD    314
only on main    370
```

The two trees are also different products with different layout:

| | This branch (`HEAD`) | `origin/main` |
| --- | --- | --- |
| Root package | `tgg-creative-universe` | `tgg` |
| Game | `src/world/` — Living City, Act IV, careers, venues | `tgg-game3d/` — Act I neon city slice, 13 source files |
| Application | `src/` creative studio, `server/` hosting | `tgg-app/` Next.js player/server |
| Code host | none | `tgg-source/` |
| Project registry | none | `tgg-projects/` |
| Creative jobs | none | `tgg-higgsfield/` |
| Tests | 214 test files, `node --test test/*.test.js` | per-service `check:*` scripts |

Consequences:

1. **A merge is not possible and must not be attempted.** `git merge` would need
   `--allow-unrelated-histories` and would collide on nearly every path.
2. **TGG Server is invisible to the ecosystem.** `origin/main` has no `server/`,
   no `src/` and no mention of "TGG Server". Kilo's foundation cannot
   call the hosting plane because the hosting plane is not in its tree.
3. **Two TGG World implementations coexist.** Living City on this branch and
   `tgg-game3d` on main both claim the Act I city. This is the largest
   duplication risk in the ecosystem and it predates Kilo.
4. Both trees are published from the same GitHub repository, so "GitHub is the
   checkpoint authority" currently means *two divergent checkpoint authorities*.

## 3. System map — who owns what

Keep this mapping. It is the anti-duplication rule.

| Concern | Owner | Where |
| --- | --- | --- |
| Application hosting, deployments, rollback, retention | **TGG Server** | this branch, `server/` |
| Asset bytes, quotas, content-addressed storage | **TGG Server** | `storage/objects`, `sha256` addressing |
| Installation backup/restore of hosting state | **TGG Server** | `/api/v1/backups` |
| Repositories, branches, commits, issues, pulls, tags, releases | **TGG Source** | `:10030` |
| Project registry, checkpoints, snapshots, assets, events, save manifests | **TGG Projects** | `:10020` |
| Creative job execution, presets, provider routing | **TGG Higgsfield** | `:10040`, engine `:10041` |
| Agent integration surface | **TGG Agent** (Kilo) | `:10050`, unpublished |
| External distribution, long-term checkpoint | **GitHub** | `tggm803sc/tggm` |
| Build orchestration | FreeBuff (build), Kilo (agent), future PC workers | — |
| Command device | Android | — |

Existing cross-links already implemented on `origin/main` (reuse, do not rebuild):

- Source → Projects: `TGG_PROJECTS_URL`; commits, releases and bundles write
  checkpoints, assets and events through `POST /v1/snapshots`, `/v1/assets`,
  `/v1/events`.
- Higgsfield → Projects: completed jobs save checkpoints, lifecycle events and
  output references.
- Projects → Source: reads repository bundles via `/v1/exports/<id>` for
  `save-everything`.

Missing link: **Projects ↔ TGG Server**. No route, field or event anywhere joins
a hosted deployment to a project, checkpoint or job.

## 4. Name collisions to resolve before coding

| Term | TGG Server meaning | Projects meaning |
| --- | --- | --- |
| "project registry" | `apps.json` — hosted applications | `registry.json` — ecosystem projects |
| "snapshot" | immutable deployment directory | project checkpoint record |
| "asset" | content-addressed bytes under quota | metadata row with `outputs[].sha256` |
| "backup" | full installation copy | `source_backups[]` reference list |

Rule: TGG Server is the **application registry** with **deployments** and
**objects**. Projects is the **project registry** with **checkpoints** and
**assets**. Documentation and code comments on the hosting side should say
"application registry" so the two never read as the same store.

## 5. Identity contract

Canonical identifiers, one authority each:

| Entity | Identifier | Authority |
| --- | --- | --- |
| Ecosystem project | `<project_id>` (lowercase slug) | Projects |
| GitHub repository | `tggm803sc/tggm` | GitHub |
| Source repository | `tgg-source:<repo>` + `branch` + `sha` | Source |
| Checkpoint | `<snapshot_id>` at `<sha>` (`tgg.projects.checkpoint.v1`) | Projects |
| Save point | `<save-manifest id>` (`tgg.projects.save-manifest.v1`) | Projects |
| Creative job | `tgg-hf-<...>` | Higgsfield |
| Hosted application | `<app_id>` — equals `project_id` when the project is hosted | TGG Server |
| Deployment | `<app_id>@<version>` + inventory digest | TGG Server |
| Artifact | `sha256:<hex>` (already the storage key digest) | TGG Server (bytes) / Projects (reference) |
| Agent | `agent:freebuff`, `agent:kilo` | branch namespace `freebuff/*`, `kilo/*` |
| Worker | `<host>#<role>`, e.g. `oci-1#builder` | host inventory |

Proposed derived field (not implemented): **deployment digest** =
`sha256` over the deployment inventory serialised as sorted
`path \0 size \0 sha256 \n`. TGG Server already stores that inventory in
`apps.json`, so the digest is reproducible and travels with backup and rollback.
Projects records the digest; it never recomputes file hashes itself.

Branch ownership is the only cross-agent write boundary that exists today: each
agent commits only under its own namespace and never force-pushes the other's.

## 6. Interfaces — existing only

Only these documented routes may be used for the bridge. Nothing else exists.

```
Source      GET  /health
            GET/POST /v1/repos, /v1/repos/{name}/branches|commits|tags|releases
            POST /v1/repos/{name}/export, /v1/import, /v1/restore
            GET  /v1/exports/{id}
Projects    GET  /health, /v1/dashboard, /v1/projects
            GET/POST /v1/snapshots, /v1/assets, /v1/events
            GET/POST /v1/save-manifests, /v1/save-manifests/latest,
                 /v1/save-manifests/{id}/verify
            GET/POST /v1/higgsfield/jobs
Higgsfield  GET/POST /v1/jobs, GET/PATCH /v1/jobs/{id},
            /v1/jobs/{id}/cancel, /v1/jobs/{id}/retry
            GET  /v1/presets, /v1/engine/health, /v1/provider/catalog,
                 /v1/provider/game-assets
TGG Server  GET  /api/v1/apps, /apps/{id}, /apps/{id}/deployments
            POST /apps, /apps/{id}/deploy, /deploy/zip, /rollback,
                 /retention, /deployments/{version}/protection
            GET/POST /api/v1/backups, /backups/verify, /backups/restore
            GET/PUT/DELETE /api/v1/storage, /storage/assets/{key}
```

The one gap is a deployment→project event. It needs **no new Projects API**: the
existing event envelope already carries the fields.

```jsonc
// POST {TGG_PROJECTS_URL}/v1/events   (proposed payload, existing schema)
{
  "project_id": "living-city",
  "type": "deployment.activated",
  "source_service": "tgg-server",
  "source_id": "living-city@v4",
  "repository": "tggm803sc/tggm",
  "branch": "recovery/tgg-graphics-studio-1deb130",
  "sha": "<commit deployed>",
  "title": "TGG Server · living-city · v4",
  "status": "active",
  "metadata": {
    "app_id": "living-city",
    "version": "v4",
    "previous": "v3",
    "inventory_digest": "sha256:<hex>",
    "files": 65,
    "bytes": 5118000,
    "trigger": "zip-upload | directory | rollback"
  }
}
```

Rules for that call: opt-in by configuration, fail-open, bounded timeout, never
blocks or delays activation, never retried into a duplicate (`source_id` is the
idempotency key — Projects deduplicates assets on `source_service` + `source_id`),
and never used for secrets or file contents.

## 7. Security findings

Evidence: `grep -ciE 'authorization|bearer|authenticate|requireauth'` over each
service entrypoint returns **0** for all three.

| Service | API authentication | Bind default | Risk |
| --- | --- | --- | --- |
| TGG Server | Bearer admin/viewer; strict control/app planes; no cookies | `0.0.0.0` (configurable) | Low. Certified. |
| TGG Source | **None on REST**; token only on Git push (`TGG_SOURCE_GIT_TOKEN`) | `0.0.0.0` | High if exposed: unauthenticated repo write |
| TGG Projects | **None** | `0.0.0.0` | High if exposed: unauthenticated registry/snapshot write |
| TGG Higgsfield | **None** | `0.0.0.0` | High if exposed: unauthenticated job creation, spend |
| TGG Agent `:10050` | Unknown (code unpublished) | unknown | Critical if it shells out |

Binding rules until authentication lands:

1. Never publish `10020`, `10030`, `10040`, `10041` or `10050` through the
   reverse proxy. Loopback only, with `TGG_*_HOST=127.0.0.1`.
2. Add a shared service credential (`Authorization: Bearer $TGG_SERVICE_TOKEN`)
   to Source REST, Projects and Higgsfield, plus a caller header
   `X-TGG-Agent: freebuff|kilo`. Default deny; the token belongs in the host
   environment, never in a repository file.
3. TGG Agent must not expose shell execution, arbitrary command strings, file
   system browse, or the hosting host's credentials over HTTP. Accept only a
   signed job envelope with an allowlisted action, a repository and branch, and
   an agent id; run under its own OS user; audit every action.
4. TGG Server keeps its plane separation. The application plane must never hold
   the management bearer, and no hosted page may reach `/api/`.
5. Cross-system calls use loopback URLs from environment variables. No service
   hard-codes another host's public origin.

## 8. Ordered integration plan

Each milestone is independently reviewable and reversible. Nothing starts until
the one before it is green.

**M0 — freeze (now).** No merges between unrelated histories. No new job engine,
registry, storage engine or source-control engine. This document is the contract.

**M1 — publish Kilo (Kilo).** Push `kilo/tgg-agent-integration-foundation` and
`d439ce6` to a remote FreeBuff can read; base it on `origin/main`; add
`tgg-agent/openapi.json`, a README stating the exact routes, and offline tests
runnable with `node --test`. Gate: FreeBuff can fetch and run them.

**M2 — publish the hosting plane (FreeBuff).** Port TGG Server onto a branch from
`origin/main` as `tgg-server/` (code, `docs/`, tests), keeping `server/cli.mjs`
as the entry and adding `check:tgg-server` / `test:tgg-server` scripts. Do not
modify `tgg-source`, `tgg-projects` or `tgg-higgsfield` in this milestone. Gate:
the full TGG Server suite passes inside the main tree.

**M3 — service authentication baseline (joint).** Shared token + agent header on
the three services, loopback defaults, 401 on missing or wrong token, audit line
per call. Gate: unauthenticated requests rejected on every route; TGG Server
suite unaffected.

**M4 — deployment provenance (FreeBuff, joint review).** TGG Server posts
`deployment.activated` / `deployment.rolled_back` events to Projects, fail-open.
Gate: stub-server contract test for directory deploy, ZIP deploy and rollback;
deploy succeeds and stays fast with Projects unreachable; duplicate `source_id`
does not duplicate the event.

**M5 — project ↔ application identity (Kilo).** Projects registry gains an
optional `hosting: { app_id, base_url, digest }` block; Projects UI shows the
last deployment and last checkpoint together. Gate: registry migration is
additive and the existing `save-everything` output is unchanged.

**M6 — composed save point (joint).** A save manifest references
`{ system: "tgg-server", backup_id, manifest_sha256 }` next to the existing
`source_backups[]`. Bytes stay with their owner; the manifest carries references
only. Gate: `POST /v1/save-manifests` → `/verify` returns a complete ledger.

**M7 — job dispatch and workers (Kilo).** Agent-created jobs go to Higgsfield's
existing `/v1/jobs`; worker identity is recorded in the job envelope. No second
job store. Gate: a job created via Agent is visible and retryable via Higgsfield.

**M8 — hosting hardening (FreeBuff).** Cross-process deploy/rollback/backup locks
and crash journals, plus a reverse-proxy profile with two origins. This is the
existing TGG Server backlog and stays on the hosting side.

## 9. Test strategy

- Contract tests run against local stubs, never against canonical services.
- Hosting tests use a temporary data directory and a throwaway app id
  (`bridge-test-<random>`); the canonical `living-city` deployment is never a
  test target.
- Request envelopes are asserted against the published `openapi.json` files, so
  a drift in either service fails a test instead of failing in production.
- No test requires network access, provider credentials or a second host.

## 10. Open questions for the owner

1. Which tree becomes the ecosystem trunk — `origin/main` (existing `tgg-*`) or
   this branch (TGG Server + Living City)? The plan above assumes `origin/main`
   becomes the trunk and TGG Server is ported into it.
2. Where is Kilo's branch pushed? FreeBuff needs a fetchable remote or a bundle.
3. Which host runs `10020`–`10050`, and is it the same host that will run TGG
   Server? The plan assumes one host, loopback-only.
4. GitHub is described here as the shared checkpoint authority, while
   `origin/main/README.md` calls TGG Source primary and GitHub "legacy/bootstrap
   import only". Which is authoritative for promotion and release?
5. Which Living City implementation is canonical: `src/world` (this branch) or
   `tgg-game3d` (main)? Both claim Act I and neither references the other.

Until 1, 2 and 4 are answered, no bridge code is written.
