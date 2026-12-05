# TGG Server

TGG Server is the first-party local hosting layer for TGG projects: a Node HTTP
runtime, a content-addressed local asset store, immutable deployment snapshots
with rollback, an authenticated management API and a control panel.

It is deliberately small and portable. It runs on a laptop, a Linux box or a
small home server with no cloud account, no paid API key and no third-party
site builder. It does **not** claim unlimited storage, bandwidth or public
reachability: the storage quota, the filesystem and the network path are real
constraints and are reported as such.

Milestone 1 is complete: TGG World — Living City is deployed through the server
with its code (4.88 MB) and 80 heavy assets (60.9 MB) separated. The reduced
Sites preview remains a separate environment until the full build is verified
end to end.

## What exists

| Component | Where | What it does |
| --- | --- | --- |
| Runtime | `server/lib/tgg-server.mjs` | Hosts static builds, routes APIs, serves assets and the panel; graceful shutdown |
| Storage | `server/lib/storage.mjs` | Local filesystem backend, SHA-256 objects, quota, versions, chunked uploads, backups |
| Deploy | `server/lib/deploy.mjs` | Project registry, immutable snapshots, atomic `current`, rollback, explicit retention/quarantine, per-app locks, path containment |
| ZIP | `server/lib/zip.mjs`, `server/lib/deploy-zip.mjs` | Strict ZIP validation, safe extraction, staging, manifest/inventory and activation |
| Security | `server/lib/auth.mjs` | Bearer token auth, constant-time comparison, login rate limiting |
| Panel | `server/panel.html` | Overview, apps, deployments, storage, logs, settings |
| CLI | `server/cli.mjs` | Serve, token, app/deploy/asset operations, Living City import |
| Tests | `test/tgg-server.test.js` | HTTP, storage, deployment, ZIP safety, rollback, retention/recovery, range, uploads, quota, backup/recovery, security, shutdown |

## Quick start

Requirements: Node.js 18 or newer. The server itself has no npm dependencies;
the game build needs the project's normal `npm ci` and `npm run build`.

```bash
# 1. Create an admin token (stored with mode 600 in the data directory).
node server/cli.mjs token

# 2. Start on loopback.
node server/cli.mjs serve
#    TGG Server listening on http://127.0.0.1:8787
#    Control panel: http://127.0.0.1:8787/admin

# Optional: strict control-plane / application-plane separation.
node server/cli.mjs serve \
  --control-host panel.example.com --app-host apps.example.com \
  --control-origin https://panel.example.com --app-origin https://apps.example.com
```

Open the panel, sign in with the token, create an application and deploy a build
directory that exists on the same machine:

```bash
node server/cli.mjs app-create living-city --name "TGG World — Living City"
node server/cli.mjs deploy living-city ./dist
```

Or import Living City with its assets split out:

```bash
npm run build
node server/cli.mjs living-city --dist dist
```

ZIP upload is available through the API and the panel, or from the CLI:

```bash
node server/cli.mjs deploy-zip living-city ./living-city.zip --version v2
```

The archive is validated before extraction; malformed or dangerous archives are
rejected without touching the active deployment.

Retention is previewed first and only deletes on `--apply`. The newest N
snapshots, the current snapshot and pinned snapshots are kept:

```bash
node server/cli.mjs retention living-city --keep 5
node server/cli.mjs retention living-city --keep 5 --protect v2 --apply
node server/cli.mjs protect living-city v2 --off
```

The application is then at `http://127.0.0.1:8787/apps/living-city/world.html`.
Heavy files are requested through the same path and fall back to storage keys
such as `living-city/assets/world/.../lod1.glb`.

Environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `TGG_ADMIN_TOKEN` | generated in `<data>/admin.token` | Administrator credential; at least 16 characters |
| `TGG_VIEWER_TOKEN` | unset | Optional read-only credential for status/logs/app lists |
| `TGG_DATA_DIR` | `.tgg-server` | Registry, deployments, storage objects, backups, token |
| `TGG_HOST` | `127.0.0.1` | Bind address. Non-loopback prints a security warning |
| `TGG_PORT` | `8787` | HTTP port |
| `TGG_QUOTA_BYTES` | `10737418240` (10 GiB) | Hard storage quota |
| `TGG_CONTROL_HOST` | unset | Control host, e.g. `panel.example.com`; enables strict plane mode with `TGG_APP_HOST` |
| `TGG_APP_HOST` | unset | Application host, e.g. `apps.example.com` |
| `TGG_CONTROL_ORIGIN` | derived from control host | Full http(s) control origin used for Origin/CORS checks |
| `TGG_APP_ORIGIN` | derived from app host | Full http(s) application origin |

## Data layout

```
.tgg-server/
  admin.token              generated admin token, mode 600 (not backed up)
  config.json              non-secret runtime settings written at startup
  apps.json                project registry and deployment history
  apps/<id>/deployments/   immutable build copies, one directory per version
  storage/objects/         content-addressed blobs, <sha256>.blob
  storage/index.json       key -> sha256, size, MIME type, version history
  storage/uploads/         chunked upload parts and session metadata
  backups/                 verified full-installation backups with manifest.json
```

Keys are logical (`living-city/assets/model.glb`), not filesystem paths. A key
is rejected if it contains `..`, an empty segment, a backslash or a control
character. Deployment paths are resolved inside the snapshot and refused if they
escape it.

## How asset fallback works

A deployment is code only. When a request to `/apps/<id>/<path>` has no file in
the current snapshot, the server looks up storage key `<id>/<path>` and serves
that object. This is what lets Living City keep a 4.88 MB code deployment while
its 60.9 MB of GLB, HDR, image and audio files live in TGG Storage.

The same objects are also available at `/assets/<key>` (for example
`/assets/living-city/assets/world/...`). Both routes support `Content-Type`,
`Content-Length`, `ETag`, `If-None-Match`, `Accept-Ranges` and single byte ranges.
Large files are streamed; they are never loaded whole into memory.

## Backups and recovery

A full backup includes `config.json`, `apps.json` (registry, current pointers
and history), every deployment snapshot under `apps/`, the storage index, every
content-addressed object and pending upload metadata. `admin.token` is excluded:
the administrator credential must be kept in a separate secret store.

```bash
node server/cli.mjs backup                 # verified backup under <data>/backups
node server/cli.mjs backups                # inventory
node server/cli.mjs backup-verify <dir>    # re-hash every file and reference
node server/cli.mjs restore <dir> --to /srv/tgg/recovery
```

Backups are built in a partial directory, copied file by file, hashed with
SHA-256 and verified by re-reading the result before the directory is renamed
into place. A failed backup removes its partial directory. The default retention
is five complete backups; `--retain N` and the API's `retain` change it.

`restore` verifies the backup, requires a target that does not exist, refuses
the live data directory or any overlap with it, copies into a staging directory,
verifies the staged files, opens the restored storage and deployment engines and
health-checks every app before renaming the target into place. It never merges
into or overwrites the live installation. A restored app can be served by
starting a server with the restored directory and a separately supplied admin
token.

The panel's **Back up everything** button uses `POST /api/v1/backups`. The older
`POST /api/v1/storage/backup` route remains a storage-only copy for compatibility
and is not the disaster-recovery path.

## Security defaults

- Binds to loopback. There is no automatic port forwarding, UPnP or firewall
  change.
- No default password. Without an admin token the API refuses management calls.
- Bearer-only management API: no cookie, no localStorage/sessionStorage token.
  Constant-time comparison; the panel holds the token in memory.
- Login attempts are limited to 5 per minute per address.
- Deployment and storage writes require an administrator token. Read-only
  status/logs can use a viewer token.
- **Plane separation:** when both hosts are configured, the control host serves
  only `/admin` and `/api/`; the application host serves only `/apps/` and
  `/assets/`; unknown Host headers receive 421. Management `/api/` requests
  carrying a foreign `Origin` receive 403, and cross-origin preflight is allowed
  only from the configured control origin. This is enforced server-side, not by
  CORS alone.
- Without both hosts configured, the server remains in its single-origin local
  mode for compatibility. The public preview in this repository uses one
  hostname, so it does not advertise plane separation. Production separation
  requires two DNS names and TLS certificates (or a reverse proxy that routes
  two origins to this single listener) plus the four host/origin settings above.
- A hosted page can still read its own files and call public application
  endpoints; in strict mode it has no route to `/api/` or `/admin`.
- JSON bodies are limited to 1 MiB; chunks to 32 MiB; deployments to 5,000 files
  and 512 MiB; symlinks in a build are refused.
- Assets under `/assets/` and `/apps/` are public to anyone who can reach the
  server. Put TLS and, if needed, access control in front before exposing apps.
- The panel is served over the same origin but contains no data until the API
  authenticates. Do not expose `/admin` or `/api/` directly to the internet.

See [INSTALL.md](INSTALL.md) for systemd, reverse proxy and Android management,
and [API.md](API.md) for every endpoint.

## Measured Living City result

On 2026-11-30, importing the current `dist/`:

```
Deployed living-city v-20261130104330-aded0c: 65 code files (4883889 bytes)
Stored 80 heavy assets (60.9 MiB) under living-city/.
```

The deployment directory contains no `.glb`, `.hdr` or image files. Despite
that, the browser requested and received:

- `/apps/living-city/assets/casual-man-rigged-CvErv8cs.glb` — 200, 13,051,272
  bytes, `model/gltf-binary`, `X-TGG-Source: storage`
- `/apps/living-city/assets/sky_night_1k-D5014Be6.hdr` — 200, 1,745,432 bytes

That is the base-path contract: the application URL path after the app id is the
storage key. A direct Byte-Range check returned 206 for the same GLB, a matching
ETag returned 304, HEAD returned 200, and `storageFallbacks` counted the hits.

### Browser certification

The full build was loaded through TGG Server in a real Chromium session on
2026-11-30 (not the reduced Sites bundle):

- WebGL 2 context and two canvases; no failed asset request in the world page.
- Canonical rigged avatar loaded from storage (13.05 MB); night HDR loaded
  (1.75 MB).
- Career creation (appearance, Harborline background, Music Artist) completed;
  Free Roam started at Gate 9 with the mission HUD.
- Keyboard walking advanced the mission timer; the phone opened and the Map view
  rendered Midtown waypoints.
- PC viewport 1280×720 and phone viewport 412×915 both rendered; phone showed
  the touch stick, BRAKE/ACT and phone controls.
- A fresh panel login at 1280×800 showed the real app, 3 deployments, 58.0 MiB
  storage and live memory/load; at 412×915 it reflowed to one column with no
  horizontal overflow.

Harborline as a playable district is certified by its end-to-end build test, not
by a browser selector: the shipped game has no UI for choosing the second preset.

Full-mission completion, driving the van and entering every venue were not
exercised in this pass.

## Limitations

- Local host only by default. HTTPS, domains and remote access are configuration
  work for a reverse proxy, not features this milestone ships.
- Deployment input is an extracted build directory or a ZIP archive uploaded
  through the API/panel. Git URLs and remote builders are not accepted yet.
- ZIP extraction supports stored and deflate entries only (no ZIP64 or
  encryption); asset-reference checks cover obvious relative HTML references,
  not dynamically constructed URLs.
- Roles are global admin and viewer. Per-project permissions, a secrets manager
  and an immutable audit trail are not implemented; the runtime log is not an
  audit ledger.
- No CDN, distributed storage, clustering, container runtime or process
  supervisor inside the server.
- Metrics are current readings (uptime, request/error counters, memory, load,
  disk, storage); there is no historical time-series database. Counters reset on
  restart.
- The log endpoint is an in-memory ring buffer; stdout is the durable stream.
- The panel supports creating a full backup and reading the inventory, but not
  restore preview/diff or a progress UI; those are CLI/API operations.
- The panel's chunked upload UI is not built; chunked upload is an API feature.
  The panel uses a direct streaming PUT.
- Deployment retention is explicit and per app; there is no automatic pruning
  policy or background collector. Retention removes snapshots and their registry
  records, not storage objects.
- Deploy, rollback, retention, protection, app creation, full backup and restore
  share one durable data-directory lock (`<data>/.locks/data`), so a CLI
  cleanup cannot race a running server. Contention returns 409
  `TGG_LOCK_BUSY` after `TGG_LOCK_WAIT_MS` (default 30 s). Only a provably dead
  owner (same host, missing pid) is recovered automatically; a lock recorded on
  another host must be removed by an operator who verified that host.
- Deploy, rollback, retention cleanup and full backup write a journal before
  changing state (`apps/<id>/deploy.json`, `apps/<id>/rollback.json`,
  `apps/<id>/retention.json`, `backups/.journal.json`). The server finishes
  them at start and before any mutation: a fully copied deployment is
  registered, an interrupted rollback is applied (or discarded if its snapshot
  is gone), an interrupted cleanup restores snapshots the registry still owns or
  finishes deleting the ones it no longer does, and a completed backup is
  verified and pruned while a partial copy is removed. A staging copy
  abandoned by a process killed mid-copy is removed and reported under
  `recovery.staging`. Journals are never included in a backup.
- The strict two-origin profile is implemented and tested with separate Host
  headers and origins, but the live preview exposes only one public hostname.
  Public DNS/TLS routing for two origins remains an external deployment step.
- Public reachability, TLS and multi-user roles beyond admin/viewer are not
  verified.

## Next milestone

1. Add a TLS/reverse-proxy installation profile with two public origins and a
   verified external health check, without exposing the panel.
2. Add per-project asset access policies and signed URLs.
3. Split storage behind a formal backend interface and add a second backend only
   when there is hardware to test it on.
4. Bridge this hosting plane to TGG Source, TGG Projects and TGG Higgsfield.
   The audit, identity contract, security findings and ordered milestones are in
   [ECOSYSTEM-BRIDGE.md](ECOSYSTEM-BRIDGE.md). No bridge code is written yet.
