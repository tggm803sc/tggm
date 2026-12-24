# TGG Autonomous Development Suite 2027 (`tgg-auto`)

Development branch: `freebuff/tgg-auto-suite-2027` (separate from Kilo lanes `kilo/*`).
Owner: TGG. No paid APIs. No production merges. No personal save modification.
No arbitrary shell. No secrets in the repository or in receipts.

`tgg-auto` is the orchestration and evidence surface above the existing TGG
services. It reuses TGG AUTOPILOT V1, TGG CONNECT, TGG FLOW, TGG Source,
TGG Projects, TGG Higgsfield and the TGG capability manifests; it does not
replace or duplicate them.

## Components

| Requirement | Where | What it does |
| --- | --- | --- |
| TGG Mission Control | `tgg-auto/server.mjs`, `mission-control.mjs`, `ui.mjs` | Loopback HTTP service on `127.0.0.1:10080` with mobile-first dashboard, JSON API, OpenAPI and discovery manifest. |
| Persistent task scheduler | `store.mjs`, `db.mjs`, `scheduler.mjs`, `worker.mjs` | Transactional SQLite store (`<dataRoot>/auto-suite.sqlite`, WAL, `synchronous=FULL`). Atomic claims (`BEGIN IMMEDIATE`), renewable leases, fencing tokens, stale-lease recovery, retries, pause/resume, emergency stop, `worker.mjs --once` or loop. Legacy JSON task files migrate once in a single transaction and stay untouched. |
| Registered approved task definitions | `task-registry.json`, `registry.mjs`, `command-policy.mjs` | Tasks store only a definition id and bounded parameters. Program and arguments always come from the registry. Raw `command` input is rejected (`arbitrary_command_forbidden`). PowerShell is allowed only as `-NoProfile -File <in-repo .ps1>`; execution-policy overrides are denied. |
| Owned process-tree termination | `process-tree.mjs` | Every spawned task process is tracked with an ownership token. Timeout, cancellation or loss of ownership kills the whole tree (Windows `taskkill /PID <pid> /T /F`, POSIX process group). A finished or reused PID is never terminated. |
| Auto Next dependency management | `store.mjs`, `plan.mjs`, `scheduler.mjs` | Dependency DAG with cycle detection. Ready queue reuses `planNext` from `tgg-autopilot/v1/policy.mjs`. A failed dependency blocks its dependents. |
| Evidence Vault and receipt validation | `vault.mjs` | Append-only `tgg.auto.receipt.v1` hash chain. Each receipt hashes the payload, previous receipt hash and SHA-256 of every evidence file. `verifyVault` detects payload changes, missing or modified evidence, seq gaps and broken chain links. |
| TGG Auto PowerShell dashboard | `TGG-Auto.ps1`, `TGG-Auto.cmd` | Windows PowerShell 5.1 compatible dashboard. Reads Mission Control (`status`, `tasks`, `evidence`, `capabilities`, `connectors`, `github`, `verify`, `run-next`, `definitions`, `stop`, `-Json`). No installs, no admin rights, ASCII only, no execution-policy bypass. |
| TGG MVP installer | `tgg-bootstrap/Bootstrap-TggMvp.ps1` | Separate installer with Plan, Install, Verify, Repair and Rollback modes. No admin rights, no Windows service changes, no Recovery Engine database write, no execution-policy bypass. |
| Mobile terminal interface | `/terminal`, `terminal.mjs` | Phone-first page at 390x844 with 44 px touch targets. Commands are a fixed allowlist (`status`, `tasks`, `next`, `verify`, `connectors`, `github`, ...). No shell exists. Token stays in page memory. |
| GitHub integration | `github.mjs` | Read-only `gh` CLI calls: repo info, recent runs, branch list. No merge, push, create or edit call exists. |
| Browser-based automated testing | `browser-test.mjs`, `test/browser-smoke.mjs` | Real headless Chromium via Playwright (local package, `TGG_PLAYWRIGHT_ROOT`, or global npm root). Drives dashboard and mobile terminal, checks overflow, console errors and receipts. Fails closed with `playwright_not_installed`. |
| TGG CONNECT integration | `connect.mjs` | Reads the TGG CONNECT adapter registry and task ledger with a bearer token (`GET /v1/adapters`, `GET /v1/tasks`). Connector status comes from the same CONNECT adapters; there is no duplicate service health sweep. Reports the `star-mobile` Star AI adapter. Fails closed when the token is absent. Token comes from `TGG_CONNECT_TOKEN` or the existing `connect-token` file. |
| Capability integration | `capabilities.mjs` | Reads the real capability arrays of the existing TGG services and `tgg-projects/framework-module-manifest-v1.json`. Reports only measured counts: source files read, capability entries, unique service capabilities, suite capabilities and framework modules. No name or count is invented. |
| Branch ownership | `ownership.mjs`, `branch-ownership.json` | Prefix ownership (`kilo/*` -> Kilo, `freebuff/*` -> FreeBuff, ...), protected branches (`main`, `release/*`, ...), read-only operations on foreign lanes, owner gates from AUTOPILOT V1. |

## Run

```bash
# Mission Control (loopback only, token needed for actions and terminal)
TGG_AUTO_TOKEN="$(openssl rand -hex 24)" node tgg-auto/server.mjs
# or: npm run tgg:auto

# PowerShell dashboard (second terminal)
powershell -NoProfile -File tgg-auto/TGG-Auto.ps1 -Action status
powershell -NoProfile -File tgg-auto/TGG-Auto.ps1 -Action tasks -Json
```

Open `http://127.0.0.1:10080/` for Mission Control and
`http://127.0.0.1:10080/terminal` for the mobile terminal.
The token is typed into the page and kept in tab memory only. It is not
written to storage, HTML or logs.

Without `TGG_AUTO_TOKEN`, read-only GET endpoints work and every mutating or
terminal endpoint returns HTTP 503 `tgg_auto_token_not_configured`.

## CLI and worker

```bash
node tgg-auto/cli.mjs seed        # create the default Auto Next plan
node tgg-auto/cli.mjs status
node tgg-auto/cli.mjs tick
node tgg-auto/cli.mjs next
node tgg-auto/cli.mjs auto --max 3
node tgg-auto/cli.mjs verify
node tgg-auto/cli.mjs capabilities
node tgg-auto/cli.mjs connect
node tgg-auto/cli.mjs github
node tgg-auto/cli.mjs definitions  # list registered task definitions
node tgg-auto/cli.mjs db          # SQLite schema version and task count
node tgg-auto/cli.mjs migrate     # import legacy JSON tasks once
node tgg-auto/cli.mjs rollback --backup <snapshot.sqlite>
node tgg-auto/cli.mjs stop        # emergency stop: pause, cancel, kill owned trees
node tgg-auto/worker.mjs --once   # one bounded scheduler cycle
node tgg-auto/worker.mjs          # persistent loop until SIGINT
```

Data lives in `TGG_AUTO_DATA` (default `~/.tgg/auto`):
`auto-suite.sqlite` (tasks, scheduler state, events, leases), `runs/`,
`vault/receipts/`, `events.jsonl`, plus read-only legacy `tasks/*.json` if present.
The Auto Suite owns exactly one database file. Any path whose name contains
`recovery` or matches `TGG_RECOVERY_ENGINE_DB` is refused.

## API (selected)

- `GET /health`, `GET /.well-known/tgg-auto.json`, `GET /openapi.json`
- `GET /v1/status`, `GET /v1/tasks`, `GET /v1/tasks/:id`, `GET /v1/task-definitions`
- `POST /v1/tasks`, `POST /v1/tasks/:id/retry`, `POST /v1/tasks/:id/cancel` (bearer)
- `POST /v1/emergency/stop` (bearer: pause scheduler, cancel queued and running tasks, terminate owned process trees)
- `POST /v1/scheduler/tick|pause|resume`, `POST /v1/next`, `POST /v1/next/auto` (bearer)
- `GET /v1/evidence`, `GET /v1/evidence/verify`
- `GET /v1/capabilities`, `GET /v1/connectors`, `GET /v1/connect/status`
- `GET /v1/github/status`, `GET /v1/github/branches`
- `POST /v1/terminal/exec` (bearer, allowlisted commands only)
- `POST /v1/browser/smoke` (bearer, Playwright smoke, receipt saved)

## Security boundary

- Server binds `127.0.0.1` by default (`TGG_AUTO_HOST` changes it; do not expose
  without HTTPS and a dedicated operator token).
- Tasks reference a registered definition (`task-registry.json`). Raw command
  input is rejected. Resolved commands pass a defense-in-depth policy: `node`,
  `git`, `gh`, `powershell -File`; no shell; no execution-policy override
  (`-ExecutionPolicy`, `-EP`, `Bypass`, `Unrestricted` are denied); read-only
  git/gh only; no force flags; `cwd` and `.ps1` files must stay inside the repository.
- Claims are atomic in SQLite. Every claim, recovery, cancel, retry and
  emergency stop increments a fencing token. `finishTask` and `renewLease`
  require the current worker, lease id and fencing token, so a stale or
  restarted worker cannot overwrite a reclaimed task.
- Receipt appends take a cross-process lock so parallel workers cannot fork the
  evidence chain. Every receipt records the real exit code; a passed receipt
  must have exit code 0.
- Evidence paths reject traversal and symbolic links anywhere under the data root.
- Child processes never receive variables whose names contain `TOKEN`,
  `SECRET`, `PASSWORD`, `PRIVATE_KEY`, `API_KEY` or `CREDENTIAL`.
- GitHub access is read-only through free `gh` CLI. The suite never merges,
  deploys, publishes or pushes.
- Branch ownership is checked before edits. `kilo/*` branches are read-only
  for every other owner.
- Evidence receipts are append-only and verified by hash chain.

## Verification

```bash
npm run check:tgg-auto            # syntax + 10 test files (node --test)
npm run check:tgg-auto:browser    # real Playwright Chromium smoke at 390x844
npm run check:tgg-auto:live       # isolated TGG Projects + Source + CONNECT + Mission Control + PowerShell
npm run check:tgg-autopilot       # reused TGG AUTOPILOT V1 tests
```

Recorded runs on the development machine (Windows, Node 24.22.0, PowerShell 5.1, Playwright Chromium):

- `npm run check:tgg-auto`: exit 0, 50 tests passed, 0 failed. This includes the
  18 new security, resilience and persistence regression tests: unauthorized
execution, path traversal, symlink escapes, simultaneous worker claims, worker
  crashes, stale leases, lease renewal, PID reuse, orphaned child processes,
  emergency stop, SQLite migration and rollback, Recovery Engine database
  isolation, Windows file-lock rename retry, API authorization and receipt
  integrity.
- `npm run check:tgg-autopilot`: exit 0, 40 tests passed, 0 failed.
- `node tgg-auto/test/browser-smoke.mjs`: exit 0. 390x844 viewport, 7 flow
  checks true, 0 page errors, 0 console errors. Dashboard click ran the task,
  the dependent task stayed `queued` until its dependency was done, then Auto
  Next ran it, and 2 receipts verified.
- `node tgg-auto/test/live-integration.mjs`: exit 0. Isolated TGG Projects,
  TGG Source and TGG CONNECT on free loopback ports. CONNECT returned 7
  adapters with `tgg-source` and `tgg-projects` active and 1 queued task.
  Mission Control ran a task, the worker process ran the dependent task,
  PowerShell 5.1 reported status, capabilities and `run-next` live, and
  3 receipts verified.
- Default Auto Next plan via `node tgg-auto/worker.mjs --once --max 5`:
  exit 0. `suite-unit`, `autopilot-v1`, `evidence-verify`, `browser-smoke` and
  `auto-next-finalize` all ran in dependency order and all 5 receipts verified.
- `POST /v1/browser/smoke` on live Mission Control: HTTP 200, 12 browser
  checks true, 0 page errors, 0 console errors, receipt saved and verified.
- PowerShell offline check: exit 2 with a clear unreachable message; missing
  token for `run-next` returns exit 3.
- Read-only GitHub (`node tgg-auto/cli.mjs github`): exit 0. Repo
  `tggm803sc/tggm`, 1137 branches, 11 Kilo branches classified read-only,
  `writesAllowed: false`.

Not run or not claimed:
- No GitHub push from inside the suite and no pull request merge.
- No Unreal or native Windows compilation (owned by Kilo).
- No hosted deployment, paid API or personal save modification.
- Capability counts are measured from repository manifests only. No fixed
  capability target count is claimed.

Reused modules from `dot/tgg-autopilot-review-evidence`:
`tgg-autopilot/README.md`, `v1/policy.mjs`, `v1/dashboard.mjs`,
`v1/github-readonly.mjs`, `v1/run.mjs`, `v1/chester-ab.mjs`,
`v1/control-tower.test.mjs`, `v1/test-failure-triage.mjs`/test,
`v1/draft-tool-advisories.example.json`.
