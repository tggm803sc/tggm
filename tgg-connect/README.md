# TGG CONNECT

TGG CONNECT is the integration and transfer layer for the TGG ecosystem. It extends the existing TGG Source, TGG Projects, TGG Deploy and TGG Hub services; it does not replace them or create a second project registry.

## First release: core + relay + Git bridge

- **Adapter contract** — a consistent capability, health, identity and task envelope for FreeBuff, Kilo, GitHub, Google AI Studio, TGG services, Android and Windows adapters.
- **Artifact relay** — authenticated, chunked, resumable-by-chunk transfer with SHA-256 verification and atomic publication.
- **Git bridge** — inspect and verify Git bundles, import branches without force-updating existing refs, and push only through an explicitly selected remote.
- **Control-plane boundary** — TGG Hub remains the front door; TGG Projects remains the durable project/checkpoint ledger; TGG Source remains the canonical Git service.

## Run the local relay

Node.js 20 or newer is recommended. The relay intentionally binds to loopback by default and refuses to start without a secret.

```bash
export TGG_CONNECT_TOKEN="$(node tgg-connect/master-token.mjs)"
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

## Server-owned GitHub workflow success policy (issue #591)

Repository-mutating CONNECT tasks are **disabled by default**. To authorize a specific
operation on a private relay, an operator must supply an absolute path via
`TGG_CONNECT_WORKFLOW_POLICY_FILE` to a relay-owned, regular JSON file (0600 on
Linux). No policy file means no code mutation task can be created; malformed or
insecure policy files fail relay startup. No GitHub verification token is required
for the hosted regression fixtures.

The immutable in-memory `OPERATION_WORKFLOW_POLICY` is loaded at startup,
never from an adapter or task. A policy document can contain only known mutating
operation names, with pinned GitHub workflow **ID**, workflow file **path**, and
`pull_request` event. Only exact draft PR creation has an independent outcome
verifier. Other repository mutations cannot report success from GitHub CI metadata;
a local bundle import, push, older PR update, or general PR operation is not a
verified creation. The optional verifier uses read-only fixed GitHub API routes,
no archive download or credentials in task payloads, and no repository writes.

Before approving the draft-creation task, review the exact repository, target
branch, commit, requested one-file path and file SHA-256, and archived artifact
SHA-256. The task's immutable inputs contain `commit_sha`, `target_branch`,
`changed_file: {path, sha256}`, and `reviewed_artifact_sha256`. The archive digest
must come from independently reviewed bytes, not a worker assertion. The
private `git.pull-request.create` policy additionally pins `base_branch` and
`draft_author`. Tasks created with the old policy snapshot cannot gain success
under the new policy.

The server verifies a new open draft created by the configured author in the
canonical repository, its exact head and base, and a standalone
`TGG-CONNECT-TASK: <task UUID>` line in the PR body. The run from the configured
workflow must link to that PR, pass on the exact branch and commit, and start
after approval. The PR and run must be created in a later UTC second than
approval because GitHub timestamps have only second precision. The worker's
run ID and PR number are lookup hints, not evidence.

### Optional isolated private sandbox

Without `sandbox_target` the verifier continues to read `tggm803sc/tggm`.
For an explicitly approved private proof only, the relay operator may add a
single top-level `sandbox_target: {repository, repository_id}` alongside the
operation entries in the same protected workflow policy JSON. Use the exact
GitHub owner/repository name and independently verified positive numeric
repository ID. No fallback to the public repository is allowed in that relay
configuration. Repository choice is not accepted from task input. The target
is part of the task's policy snapshot, so an existing public task must not be
reused as a sandbox task (or vice versa).

The verifier reads the repository resource first and requires the pinned ID
and GitHub's explicit private visibility. Run, head repository, both PR sides,
run-to-PR link, artifact repository IDs, and commit-pinned file routes stay in
that same repository. API reads are pinned to GitHub's origin and do not follow
redirects. An unavailable, renamed, recreated, nonprivate, or mismatched sandbox
blocks proof. Configuration by itself does not activate a worker, create a
repository, or establish a real private acceptance pass.

The exact run must publish one unexpired artifact named
`tgg-connect-<task UUID>-<commit SHA>`, no larger than 1 MiB, with the independently
reviewed archive SHA-256. The relay also checks GitHub's PR file list contains
exactly the approved added or modified file and hashes the immutable GitHub
file bytes (up to 256 KiB) at the approved commit. Archive member contents are
not parsed by the relay: this verifies the pre-reviewed archive byte identity
and independently verifies the requested one-file source result. Without that
prior review, private identity, and a deliberately approved rollout, this
check must not enable a live worker or task. The hosted suite uses disposable
relay storage and synthetic GitHub fixtures only.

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

### Master token migration and Safe Recovery hardening

Generate a new operator token in a trusted local terminal using `node tgg-connect/master-token.mjs`. Do not log, paste into GitHub, or commit real tokens. TGG CONNECT now requires the generated `tgm_` canonical form. A previously installed 32+-character token may be used only during an explicitly approved migration session by setting `TGG_CONNECT_LEGACY_TOKEN_MIGRATION=1`. That setting emits a startup warning and must be removed after rotation. A valid-looking format alone cannot prove randomness; generate the token with the provided cryptographic helper. During Safe Recovery Mode the listener is loopback-only. Outside Safe Recovery, the Compose relay uses the container bridge on its isolated network and keeps the published host port on loopback. Compose defaults to recovery and **does not** allow the container bridge to bind a wildcard address by default. Only after an authorized security review in an isolated sandbox may an operator explicitly set **both** `TGG_SAFE_RECOVERY_MODE=false` and `TGG_CONNECT_ALLOW_NON_LOOPBACK=1` for that container. The bridge flag alone is never proof of isolation; verify the published host port remains `127.0.0.1` and no remote interfaces are reachable. The bridge accepts the internal `tgg-connect` Host and loopback Hosts. Other non-loopback listeners require the separate operator opt-in and security review. Browser Origin must equal its local request origin. Task approval is master-only, and GitHub-mutating tasks require assigned branches plus independent GitHub workflow verification before success.

On Windows, the GitHub policy file **and its immediate containing directory** must be owned by the running relay identity and have protected ACLs granting access only to that identity. The ancestor directory chain must not permit untrusted identities to modify or delete the policy's path components; Windows SYSTEM and Administrators are trusted for ancestor-directory maintenance. Reparse-point paths and changes to the file's stable identity or metadata during verification fail closed. Read the policy through its already-checked file handle. Inherited or shared allowances, untrusted writable ancestors, and unreadable ACLs fail closed. Prepare a dedicated private policy directory and verify its ACLs under the actual service account before any approved startup; do not use a shared or reparse-mounted path.
