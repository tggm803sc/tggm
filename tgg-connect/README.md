# TGG CONNECT

TGG CONNECT is the integration and transfer layer for the TGG ecosystem. It extends the existing TGG Source, TGG Projects, TGG Deploy and TGG Hub services; it does not replace them or create a second project registry.

## Private local file workspace

**TGG SkyDrive** extends this service with an opt-in, loopback-only file app: explicit uploads, folders, safe previews, downloads, version history and revocable folder-scoped AI filename search. It has a distinct local unlock phrase, does not scan the workstation and is disabled unless opted in. Use the separate preview launcher and dedicated healthy-drive directory described in [SkyDrive's README](skydrive/README.md). No public sync, sharing or model integration is claimed.

## Selected disposable Studio permission review

An opt-in [local permission rehearsal](control-review/README.md) lives in this
existing authenticated Console. It shows exact synthetic target identity,
read-only defaults, a finite owner approval, dual simulated acknowledgements
and Take Back, never native input/capture or a new bridge. Disabled by default;
no real PC session or installed transport is claimed.

## First release: core + relay + Git bridge

- **Adapter contract** — a consistent capability, health, identity and task envelope for FreeBuff, Kilo, GitHub, Google AI Studio, TGG services, Android and Windows adapters.
- **Artifact relay** — authenticated, chunked, resumable-by-chunk transfer with SHA-256 verification and atomic publication.
- **Git bridge** — inspect and verify Git bundles, import branches without force-updating existing refs, and push only through an explicitly selected remote.
- **Control-plane boundary** — TGG Hub remains the front door; TGG Projects remains the durable project/checkpoint ledger; TGG Source remains the canonical Git service.

## Run the local relay

Node.js 20 or newer is recommended. The relay intentionally binds to loopback by default and refuses to start without a secret.

```bash
export TGG_CONNECT_TOKEN="$(openssl rand -hex 32)"
export TGG_CONNECT_DATA="$HOME/.tgg/connect"
node tgg-connect/server.mjs
```

Defaults:
- API: `http://127.0.0.1:10050`
- data: `~/.tgg/connect`
- maximum artifact: 4 GiB
- chunk size: 4 MiB
- maximum chunk request: 8 MiB

Set `TGG_CONNECT_HOST=127.0.0.1` explicitly for local use. The launcher-generated token is the local master credential. Create separate scoped adapter credentials for FreeBuff, Kilo and other workers; the relay stores only token hashes and checks project scope on every task and artifact operation. Do not expose the relay publicly until TGG Edge TLS, rate limits and the public identity gateway are enabled.

## Transfer flow

1. The sender calls `POST /v1/transfers` with filename, byte size, SHA-256 and source/destination labels.
2. The relay returns a transfer ID, chunk size and chunk count.
3. The sender uploads each binary chunk to `PUT /v1/transfers/:id/chunks/:index`. Re-uploading an identical chunk is idempotent; conflicting content is rejected.
4. The sender calls `POST /v1/transfers/:id/finalize`. The relay assembles the artifact, verifies its exact size and SHA-256, and atomically publishes it.
5. The receiver checks `GET /v1/transfers/:id` and downloads `GET /v1/transfers/:id/download`.

Transfer metadata and chunks survive process restarts. A failed or interrupted upload can continue using the same transfer ID. The relay does not execute uploaded files. Reuse the same transfer ID in the client `uploadFile({transferId})` option to continue an interrupted upload; the client checks size and SHA-256 before resuming.

## Scoped adapter credentials

The master token can create and revoke adapter credentials:

- `POST /v1/credentials` — create a token for a registered adapter, with explicit scopes and project IDs. The bearer token is returned once.
- `GET /v1/credentials` — list metadata only; token hashes and bearer values are never returned.
- `DELETE /v1/credentials/:id` — revoke a token immediately.

Supported scopes: `registry:read`, `tasks:read`, `tasks:write`, `tasks:approve`, `artifacts:read`, and `artifacts:write`. Credentials expire after 30 days by default and may be configured up to one year. An adapter credential cannot read another adapter's tasks or access projects outside its allowlist.

Built-in adapter identities include TGG Relay, TGG Source, TGG Projects, FreeBuff, Kilo, GitHub and Google AI Studio. CONNECT actively probes the private TGG Source and TGG Projects health endpoints and reports them as `active` or `offline`. FreeBuff/Kilo/GitHub/AI Studio currently report `external`; identity registration does not claim their workspaces or accounts are already connected.

## Adapter registry and task routing

- `GET /v1/adapters` — list built-in and registered adapters.
- `POST /v1/adapters` — register a manifest conforming to `tgg.connect.adapter.v1`.
- `POST /v1/tasks` — create an idempotent task envelope. Tasks requiring approval enter `blocked`; others enter `queued`.
- `POST /v1/tasks/:id/approve` — record an operator approval and release a blocked task to `queued`.
- `POST /v1/tasks/:id/claim` — atomically claim a queued task for its declared adapter and issue a unique lease ID.
- `POST /v1/tasks/:id/heartbeat` — renew the worker lease during long-running jobs.
- `POST /v1/tasks/:id/status` — enforce lease-bound task-state transitions and store outputs/evidence.
- `GET /v1/tasks` and `GET /v1/tasks/:id` — inspect the durable task ledger.

The task API is a durable queue and audit ledger with exclusive worker claims, expiring leases, heartbeat renewal and evidence-gated completion. The allowlisted worker supports artifact verification and safe Git bundle verification/import; it does not execute arbitrary remote commands. Run it with `npm run tgg:connect:worker` after setting `TGG_CONNECT_URL`, a scoped `TGG_CONNECT_TOKEN`, and `TGG_CONNECT_WORKER_ADAPTER`. The Docker service and optional TGG Edge HTTPS route are included; a public host, DNS records and adapter-side secret installation still need to be configured. Adapter workers and live TGG Source/Projects service connectors are the next integration milestone.

## Deployment

The coordinated Docker stack includes hardened TGG Projects, TGG Source and TGG CONNECT containers on a private TGG network. Projects and Source remain internal services with loopback-only host ports at `127.0.0.1:10020` and `127.0.0.1:10030`; CONNECT is on `127.0.0.1:10050`. Set `TGG_CONNECT_DOMAIN` to a dedicated HTTPS hostname and include it in `TGG_DEPLOY_DOMAINS` to route that hostname through TGG Edge to port 10050. The bootstrap generates a master token in the protected `deployment/tgg-deploy.env` file. The FreeBuff and Kilo adapters must receive separate scoped tokens. Public routing is not active until a real host, DNS and HTTPS edge are configured.

## Cross-workspace CLI

The `tgg-connect/cli.mjs` command supports adapter credential creation/revocation, upload, download, status and adapter discovery. Set `TGG_CONNECT_URL` and `TGG_CONNECT_TOKEN` in each workspace's protected environment. See [FreeBuff/Kilo quickstart](./ADAPTER-QUICKSTART.md). The local launcher endpoint is loopback-only and cannot be reached by isolated cloud workspaces.

## Verified backups

The platform backup script quiesces CONNECT, Source and Projects when running, snapshots their persistent data directories, and writes a separate SHA-256 manifest for each service. Verify with `node tgg-connect/backup.mjs verify <backup-root>` and restore to a new, non-existing directory with `node tgg-connect/backup.mjs restore <backup-root> <new-data-directory>`.

## Node client

```js
import {uploadFile} from './tgg-connect/client.mjs';

const result = await uploadFile({
  baseUrl: 'http://127.0.0.1:10050',
  token: process.env.TGG_CONNECT_TOKEN,
  filePath: '/path/to/tgg-HEAD.bundle',
  source: 'freebuff',
  destination: 'kilo'
});
console.log(result.id, result.sha256);
```

## Git bundle bridge

```bash
# Inspect advertised refs
node tgg-connect/git-bridge.mjs inspect /path/to/repository.bundle

# Verify bundle structure and expected SHA-256
node tgg-connect/git-bridge.mjs verify /path/to/repository.bundle <expected-sha256>

# Import one advertised branch into a local repository.
# The import creates the branch if absent or advances it only when fast-forward.
node tgg-connect/git-bridge.mjs import /path/to/repository.bundle /path/to/target-repo source-branch target-branch <expected-sha256>

# Push explicitly through an already configured Git remote and credential helper.
node tgg-connect/git-bridge.mjs push /path/to/target-repo origin target-branch
```

The bridge never force-pushes, never merges unrelated histories, never prints credentials, and never pushes implicitly during import. Review the imported commit and run the target repository's tests before publishing.

## Adapter envelope

See [adapter protocol](./ADAPTER-PROTOCOL.md) and [protocol schema](./adapter-envelope.schema.json). Adapters must declare capabilities, health, supported operations, project scope and credential mode. Credentials are references to a secure local secret store; they must never be embedded in task payloads or committed files.

## Current boundaries

This batch includes a local relay, scoped adapter credentials, project isolation, a cross-workspace CLI and the Git bundle bridge. FreeBuff and Kilo identities are registered, but their isolated workspaces are not yet connected: they need a reachable HTTPS TGG CONNECT host and their own scoped credentials. TGG CONNECT cannot bypass platform permissions or magically read another workspace. Next milestones are the hosted TGG Edge route, live TGG Source/Projects service adapters, webhook/task workers, Windows/Termux companion adapters, retention controls, and end-to-end cross-workspace certification.


## Phone-first operator console

Open `/console` on the same origin as the TGG CONNECT relay (for local use: `http://127.0.0.1:10050/console`). The console provides a mobile-friendly adapter overview, task ledger, status filters and task creation form. It uses the existing CONNECT API and task policy; it is not a second queue or project registry.

Paste the operator token into the console's session field. The token remains in tab memory only and is not written to local storage. Use HTTPS for a remotely hosted console and a dedicated operator credential with only the scopes required. Do not share the master token or place it in task inputs. The console cannot connect FreeBuff or Kilo until their workspaces have a reachable CONNECT endpoint and their own scoped credentials.


## Free GitHub-first batch runner

The repository also includes a manual, read-only GitHub Actions runner at
`.github/workflows/tgg-safe-batch.yml`. After this branch is merged into the
default branch, open **Actions → TGG Safe Batch Runner → Run workflow** in the
GitHub mobile app or browser. Select one of:

- `all-safe` — CONNECT, TGG World design/content checks, and Visual Intelligence checks
- `connect` — CONNECT tests only
- `world` — TGG World design/content checks only
- `intelligence` — Visual Intelligence checks only

The workflow needs no third-party service, API key, or repository write
permission. It records a readable pass/fail report in the Actions run summary.
It is deliberately verification-only: it does not edit files, merge pull
requests, deploy a site, access repository secrets, or start a production
worker. GitHub Actions availability and usage remain subject to the
repository/account plan and current usage limits.

### Owner-created routine verification grant (opt-in, local-only)

This source-only milestone is a separate lane from the Input Lab and existing game/controller permissions. Set `TGG_ROUTINE_GRANTS=1` only on the existing explicitly loopback Connect service. Disabled by default; no additional listener, scheduler or startup registration. An existing authenticated master operator creates a dedicated adapter credential via the existing credential service, with exactly one `routine:run` scope and one project (never combine with general task, approval or artifact access). Do not give an AI the owner master credential. The routine credential can only access the narrow routine endpoints and cannot create/revoke grants or use ordinary task/transfer APIs.

In the local owner console, nominate one registered `artifact.verify` adapter, its exact credential ID (not the bearer value), one project, exact completed same-project transfer IDs, 1–5 actions and 1–15 minutes. Grant freezes each approved SHA and byte count, restricts size to 64 MiB per artifact, and is in-memory, one active per adapter/project or credential. Click **Allow routine verification scope** once. Existing worker command `node tgg-connect/worker.mjs --routine-only --once` (or operator-controlled polling without `--once`) uses its existing environment-based local Connect URL, adapter ID and dedicated scoped credential. It queues only the already nominated IDs within the action budget with idempotence, claims one at a time, explicitly preflights exact project/adapter/artifact/digest/claim, and requests streamed server-owned SHA-256 verification. No artifact bytes or arbitrary file paths are returned to the worker, and no shell, git import, file mutation or native action is in this lane. Existing task ledger/evidence and audit store record grant scope, queue, preflight, verified hash/size or cancellation; no credential secret.

**Take Back routine grant** revokes its scope and cancels queued/claimed actions. In-flight verification checks the grant/claim lifetime at each read chunk and before receipt; results that complete before revocation are historical receipts. Monotonic and wall time limits, one-use per nomination, max actions, credential revocation/expiry, scope mismatch, integrity failure or worker error fail closed. No automatic rearm after expiry, cancellation, failure or service restart; on opt-in restart orphaned unfinished routine task rows are cancelled, and they can never enter the ordinary worker/approval lane. The general worker also refuses transfer/project mismatch. First milestone is exact artifact metadata/SHA verification only; no desktop or game input permissions are relaxed, and native own-window input still requires its own local 30-second Allow.

### Opt-in Input Lab fixed own-window local IPC (Windows only)

Separate from file storage and routine verification, this bounded review lane
reuses the existing local Connect service and owner console. It is disabled by
default and may be enabled only on Windows with explicit loopback binding by
TGG_INPUT_LAB_IPC=1. No new HTTP listener or remote transport is created.

* In the disposable native Input Lab virtual pad, the owner creates the
  one-use local Connect ticket. Its ephemeral capability is copied only into
  the existing Connect owner pairing panel; it never goes to the requester
  or assistant context. The named pipe is derived from a strict generated
  session ID and the native server enforces CurrentUserOnly.
* An existing owner-registered TGG Astro or TGG SkyDrive adapter with
  capability input-lab.ipc.request must have a new exclusive scoped Connect
  credential: scope input-lab:request, exactly project input-lab-fixture.
  No other general task or artifact routes are authorized by that credential.
  The owner pairs the exact adapter and credential ID to the named fixture.
  Pairing is view-only and never grants native input.
* The authenticated local service may call POST /v1/input-lab-ipc/request
  with exactly session and action own-window-virtual-pad-sample. Use the
  existing client helper requestInputLabVirtualPad from service-side protected
  configuration only, not a renderer, chat or user-facing credential field.
  No requester can choose keys, text, pointer coordinates or another window.
* The native owner returns to the visible fixture and explicitly selects
  Allow. The same-user pipe request executes only the fixed synthetic pad
  sample with native focus, 30-second and action-budget checks. Final receipt
  binds the exact session, request, requester adapter, nominated credential,
  action, time range and own rendered pixel/value proof. A broker or receipt
  cannot create an owner grant. Take Back, credential revoke, focus loss,
  disconnect, expiry, completion or process stop terminates the scope.
* Owner pairing/status/Take Back are in the existing Connect console. No
  clipboard access, OS key/mouse injection, screen/desktop capture, arbitrary
  app discovery, new startup entry, storage/profile changes or remote
  phone-to-PC route. Capability is never included in receipt/status/audit.
  An agent-specific production credential/service or installed bridge still
  needs independent owner setup and acceptance; the SkyDrive unlock does not
  authorize this scope. Synthetic broker tests are not native device proof.

The `tgg-codex` requester is a distinct registered adapter identity for the same fixed synthetic fixture only. Owner must register it with the exact capability and exclusive project credential, then pair the exact native ticket. Never reuse Astro/SkyDrive credentials. No actual Codex editor, workspace or desktop control is conferred by this adapter. The native candidate must separately recognize this identity; neither component is deployed by this draft.
