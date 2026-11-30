# TGG Server API

Base URL: `http://127.0.0.1:8787` by default. All management routes are under
`/api/v1`. Requests and responses are JSON unless noted.

Authentication is `Authorization: Bearer <token>` with `TGG_ADMIN_TOKEN` (admin)
or `TGG_VIEWER_TOKEN` (read-only). There is no cookie session: a hosted page must
never be able to borrow an ambient credential. The panel keeps the token in
memory and sends it as a Bearer header.

Errors are `{ "error": "message", "code": "TGG_CODE" | null }` with a status
code. Codes used: `TGG_UNAUTHENTICATED` (401), `TGG_FORBIDDEN` (403),
`TGG_RATE_LIMITED` (429), `TGG_APP_EXISTS` (409), `TGG_OFFSET_MISMATCH` (409),
`TGG_QUOTA_EXCEEDED` / `ENOSPC` (507), `TGG_UPLOAD_TOO_LARGE` /
`TGG_BODY_TOO_LARGE` (413), `TGG_DIGEST_MISMATCH` / `TGG_SIZE_MISMATCH` (422),
`TGG_BACKUP_INVALID` / `TGG_DEPLOY_MANIFEST` / `TGG_ZIP_INVALID` (422),
`TGG_RESTORE_TARGET` (409), `TGG_LOCK_BUSY` (409), `TGG_DISK_SPACE` (507), `TGG_HOST_UNKNOWN`
(421), `TGG_CONTROL_PLANE` / `TGG_ORIGIN_FORBIDDEN` (403), `TGG_APP_PLANE`
(404).

## Control plane and application plane

By default the server remains single-origin for local compatibility. Configure
both hosts to enable strict separation:

```bash
node server/cli.mjs serve \
  --control-host panel.example.com --app-host apps.example.com \
  --control-origin https://panel.example.com --app-origin https://apps.example.com
```

| Plane | Host | Routes |
| --- | --- | --- |
| Control | `control-host` | `/admin`, `/api/` |
| Application | `app-host` | `/apps/`, `/assets/` |
| Both | either configured host | `/health` only |

Unknown Host headers receive 421. A control-host request for `/apps/` or
`/assets/` receives 403; an application-host request for `/admin` or `/api/`
receives 404. For management `/api/` requests, a non-control `Origin` receives
403 before authentication; an allowed control `Origin` receives strict CORS
headers. `OPTIONS` preflight is accepted only from the control origin. The
application host never exposes management routes, so it cannot use the panel's
Bearer credential even when the app is served by the same process.

The panel adds CSP `frame-ancestors 'none'`, `base-uri 'self'`, `form-action
'self'` and `object-src 'none'`, plus `X-Frame-Options: DENY`. API responses are
`Cache-Control: no-store`.

This strict mode is exercised with automated Host/Origin tests. Public
production separation still requires two DNS names and TLS certificates routed
to the same listener; a single public preview hostname does not advertise this
profile.

## Public

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/health` | Liveness: `{ ok, service, version, uptimeSeconds }`; control host in strict mode |
| GET | `/api/v1/info` | Name, version, capabilities, listen address and configured planes |
| GET | `/admin` | Control panel HTML (no data before login; control host only) |
| GET | `/health` | Public liveness on either configured plane |
| GET/HEAD | `/apps/<id>/<path>` | Hosted application, deployment first then storage fallback; application host only in strict mode |
| GET/HEAD | `/assets/<key>` | Stored asset, with Range and ETag support; application host only in strict mode |

## Authentication

### `POST /api/v1/auth/login`

```json
{ "token": "…" }
```

Validates the token and returns `{ role }` without setting any cookie. Five
failures per minute per address return 429. The caller must keep the credential
in memory and send it as Bearer on every management request.

### `POST /api/v1/auth/logout`

Acknowledges sign-out. A static Bearer token cannot be revoked by a route;
change `TGG_ADMIN_TOKEN` and restart to rotate it.

## Server

### `GET /api/v1/status` — viewer

```json
{
  "server": { "uptimeSeconds": 120, "pid": 4242, "node": "v20.11.0" },
  "system": { "platform": "linux", "arch": "x64", "cpus": 8, "loadAverage": [0.4,0.5,0.6], "freeMemoryBytes": 0, "totalMemoryBytes": 0 },
  "process": { "rssBytes": 0, "heapUsedBytes": 0 },
  "disk": { "freeBytes": 0, "totalBytes": 0 },
  "storage": { "bytes": 0, "objects": 0, "files": 0, "quotaBytes": 0, "remainingBytes": 0 },
  "apps": 1, "deployments": 1, "backups": 2, "lastBackup": { "id": "tgg-server-backup-…", "createdAt": "…", "files": 90, "bytes": 64000000 },
  "requests": 42, "errors": 0, "storageFallbacks": 3, "logEntries": 12,
  "locks": { "directory": "/data/.locks", "hostname": "host", "pid": 4242, "owner": "host#4242-ab12cd34", "locks": [] },
  "recovery": { "deploy": [], "rollback": [] }
}
```

`disk` is `null` when the platform cannot report it. Nothing is simulated.

### `GET /api/v1/logs?limit=100` — viewer

`{ entries: [{ at, level, message, data }] }`, newest first, from the in-memory
ring (maximum 500 by default).

## Applications

### `GET /api/v1/apps` — viewer

`{ apps: [{ id, name, createdAt, current, deployments, updatedAt }] }`.

### `POST /api/v1/apps` — admin

```json
{ "id": "living-city", "name": "TGG World — Living City" }
```

IDs are 2–64 lowercase letters, digits or dashes and cannot be reused.
Returns 201 `{ app }`; 409 if it exists.

### `GET /api/v1/apps/<id>` — viewer

`{ app: { …, deployments: [...], health: { ok, current, entry, files, bytes } } }`.

### `GET /api/v1/apps/<id>/deployments` — viewer

`{ deployments: [...], current }`, newest first.

### `POST /api/v1/apps/<id>/deploy` — admin

```json
{ "directory": "/srv/builds/living-city", "version": "v2", "manifest": { "entry": "world.html" } }
```

`directory` is a path on the server host. `version` is optional (generated when
absent); `manifest` overrides `tgg.app.json` in the build. The server copies the
build, validates its entry, then atomically switches `current`. A failure leaves
the previous deployment untouched. Limits: 5,000 files, 512 MiB, no symlinks.
Returns 201 `{ deployment }`. Directory deploys and ZIP deploys share the same
per-app deployment lock, so concurrent mutations serialize.

### `POST /api/v1/apps/<id>/deploy/zip` — admin, raw ZIP

Query parameters: `version=<name>` and `inspect=1`. The body is
`application/zip` (also `application/x-zip-compressed` or
`application/octet-stream`). The archive is bounded at 256 MiB and validated
before extraction: one disk, no encryption, stored or deflate only, no traversal
or absolute paths, no backslashes, no symlinks or special files, no duplicate
(case-insensitive) paths, no ZIP64, per-file/total limits, compression-ratio
limit, local-header/name checks and CRC validation.

`inspect=1` extracts into private staging only and returns 200
`{ inspection, manifest, entry, inventory, warnings, activated: false }` without
touching the registry. A normal upload extracts, checks the entry, warns about
missing relative HTML assets, then asks the existing deployment engine to make
an immutable snapshot and switch `current` atomically. Returns 201
`{ deployment, inspection, manifest, inventory, warnings }`.

A malformed or dangerous archive returns 422 and cannot activate; the current
deployment is untouched. ZIP staging is always removed. Deployment inventory
(path, size, SHA-256) is stored with the deployment record and therefore travels
with backup/restore and rollback.

### `POST /api/v1/apps/<id>/rollback` — admin

```json
{ "version": "v1" }
```

Switches `current` to an existing, complete snapshot. Returns 200
`{ deployment }`.

### `POST /api/v1/apps/<id>/retention` — admin

```json
{ "retain": 5, "apply": false, "protect": ["v2"] }
```

The default is a preview: it returns the snapshots that would go and the bytes
that would be reclaimed, without touching the registry or disk. `retain` keeps
the newest N snapshots in addition to the current snapshot and every snapshot
with a persistent `protected` flag; `protect` can add versions to that set for
this request. Set `apply: true` to execute the preview. An execution stages each
candidate in `<data>/apps/<id>/trash` before removing its registry record, so a
failed rename or registry write restores the staged snapshots. The current
snapshot is never removed. Returns 200 with `keep`, `remove`, `unavailable`,
`orphanDirectories`, `reclaimedBytes`, and, when applied, `removed` and
`failed`.

A retained snapshot is removed from both the registry and the filesystem.
Storage objects are not touched by deployment retention; they remain available
to other deployments and are managed by storage APIs. Existing full backups are
unaffected, and a backup made after cleanup contains only the retained
snapshots. Do not run a full backup concurrently with an applied cleanup.

Retention is deliberately explicit; deployment and rollback never prune
history automatically. Interrupted cleanup leaves a `retention.json` journal;
the next start, the next mutation or the next applied retention finishes it: a
staged snapshot the registry still references is restored, and one the registry
no longer owns is deleted from its deployment and quarantine paths. A journal
whose paths escape its app is reported as a conflict, keeps its journal and
blocks further cleanup until an operator resolves it. Unregistered directories
are reported as `orphanDirectories` and are never removed by this operation.

### `POST /api/v1/apps/<id>/deployments/<version>/protection` — admin

```json
{ "protected": true }
```

Pins or unpins a snapshot from retention. The current snapshot is always kept
whether or not it is pinned. Returns 200 `{ deployment }`.

## Deployment safety

- ZIP inspection and extraction happen in `<data>/staging`; that directory is
  never part of an active snapshot and is removed on success or failure.
- Validation (archive structure, entry point, manifest, asset warnings) happens
  before the deployment engine is called.
- Disk space is checked before extraction with a 16 MiB safety margin.
- Every mutation takes the durable data-directory lock, so the immutable
  snapshot and registry pointer switch remain one atomic unit across processes.
  In strict plane mode Host and Origin checks run before authentication, and
  the application host has no management routes.
- A failed archive, failed entry check or failed copy leaves the current
  deployment and registry untouched.
- Deployment inventory is retained in `apps.json`, so backup/restore and
  rollback preserve the file hashes that activated the build.
- Retention is opt-in and current/protected snapshots are always kept. Applied
  cleanup quarantines each snapshot before changing the registry, records a
  journal for recovery, and reports bytes actually reclaimed.

## Cross-process operations

Deploy, rollback, retention (preview and apply), protection changes, app
creation, full backup and restore take one durable lock on the data directory
(`<data>/.locks/data`). The lock is shared by every process using that data
directory, so a CLI cleanup cannot delete a snapshot the running server is
rolling back to, and a backup cannot copy a deployment that retention is moving.

A request waits up to `TGG_LOCK_WAIT_MS` (default 30000) and then fails with 409
`TGG_LOCK_BUSY`. The body carries `details.holder` with the operation, pid, host,
start time and age. `GET /api/v1/status` reports the current lock under `locks`.

A lock is recovered automatically only when its owner is provably gone: same
host and a pid that no longer exists, or metadata that never appeared after 30
seconds. No timestamp alone ever steals a live lock. A lock recorded on another
host is never stolen; an operator who has verified that host is gone may remove
`<data>/.locks/data` while no operation is running. `<data>/.locks` is not part
of a backup.

### Interrupted operations

Deploy, rollback, retention cleanup and full backup write a journal before
changing state: `apps/<id>/deploy.json`, `apps/<id>/rollback.json`,
`apps/<id>/retention.json` and `backups/.journal.json`. At startup and before
any mutation the server finishes them, holding the same lock: a deploy whose
snapshot was fully copied is registered and made current, an interrupted
rollback is applied (or discarded when its snapshot is gone), a retention
cleanup restores snapshots the registry still owns or finishes deleting the
ones it does not, and a backup whose copy completed is verified and pruned
while a partial copy is removed. A deployment copy abandoned by a process
killed mid-copy is removed too, and reported under `recovery.staging`. Journals
are excluded from backups.
Recovery skips itself while a live process holds the lock, so a running
operation is never mistaken for a crash. `GET /api/v1/status` reports the last
recovery under `recovery`, and the server log records each action.

## Storage

Every management route below requires the Bearer credential; write routes
additionally require the administrator role.

### `GET /api/v1/storage?prefix=<key>` — viewer

`{ usage: { bytes, objects, files, quotaBytes, remainingBytes }, files: [{ key, sha256, size, type, updatedAt, versions }] }`.

### `PUT /api/v1/storage/assets/<key>` — admin, raw body

Streams the request body into storage, computes SHA-256, deduplicates by digest
and enforces the quota. Optional `X-TGG-Type` sets the MIME type. Returns 201
`{ asset }`; 507 when the quota would be exceeded.

```bash
curl -X PUT --data-binary @model.glb \
  -H "Authorization: Bearer $TGG_ADMIN_TOKEN" \
  http://127.0.0.1:8787/api/v1/storage/assets/living-city/assets/model.glb
```

### `DELETE /api/v1/storage/assets/<key>` — admin

Removes the key from the index (objects remain for other keys/versions until
garbage collection exists). Returns `{ removed, key }`.

### `POST /api/v1/storage/verify/<key>` — admin

Re-hashes the object: `{ ok, expected, actual, size, expectedSize }`.

### `POST /api/v1/storage/backup` — admin

Legacy storage-only copy. Optional `{ "destination": "/path" }`; defaults to
`<data>/backups`. Copies objects and the index, writes `manifest.json` with the
index SHA-256, returns `{ destination, manifest }`. Use the full backup routes
below for disaster recovery.

### `POST /api/v1/storage/restore` — admin

Legacy storage-only restore. `{ "source": "<data>/backups/tgg-storage-…" }`.
The source must be inside the server's backups directory; the manifest hash is
verified before the merge.

## Full installation backups

A full backup includes `config.json`, `apps.json`, all deployment snapshots,
the storage index, objects and upload metadata. `admin.token` is excluded.
Backups are created under `<data>/backups/` and verified before publication.

### `GET /api/v1/backups` — viewer

`{ backups: [{ id, path, createdAt, files, bytes, apps, deployments, storageFiles, storageObjects, warnings }] }`.

### `POST /api/v1/backups` — admin

`{ "retain": 5 }` is optional. Returns 201 `{ destination, manifest, verification, removed, warnings }`.

### `POST /api/v1/backups/verify` — admin

`{ "source": "tgg-server-backup-…" }` relative to `<data>/backups`, or an
absolute path inside it. Returns `{ ok, filesChecked, missingFiles,
hashMismatches, missingDeployments, missingObjects, manifest }`; 422-style
failures are reported in the body rather than throwing for ordinary tampering.

### `POST /api/v1/backups/restore` — admin

```json
{ "source": "tgg-server-backup-…", "target": "/srv/tgg/recovery" }
```

The target must not exist, must be outside the live data directory and must not
overlap the backup. The server verifies the source, restores into staging,
verifies every file, opens the restored stores, health-checks every app and only
then renames the target. Returns 201 `{ restored, target, apps, storage,
filesChecked }`; `TGG_BACKUP_INVALID` is 422 and a live target is refused.

## Resumable uploads

1. **Create** `POST /api/v1/uploads` — admin

```json
{ "key": "living-city/assets/model.glb", "size": 1048576, "sha256": "<64 hex>", "type": "model/gltf-binary" }
```

Returns 201 `{ upload: { id, key, size, sha256, type, offset } }`.

2. **Append** `PATCH /api/v1/uploads/<id>` — admin, raw chunk

Header `X-TGG-Offset` must equal the current offset. 409 on a gap, 413 past the
declared size. Returns `{ upload: { …, offset } }`.

3. **Complete** `POST /api/v1/uploads/<id>/complete` — admin

Verifies total size and SHA-256, moves the part into the object store and returns
201 `{ asset }`; 422 on mismatch, and the key is not published.

4. **Inspect** `GET /api/v1/uploads/<id>` — admin

`{ upload }` with the current offset.

## Static delivery details

- `ETag` is the SHA-256 for storage objects and size/mtime for deployment files.
- `If-None-Match` returns 304.
- One `Range: bytes=start-end`, `start-`, or `-suffix` returns 206 with
  `Content-Range`; an unsatisfiable range returns 416.
- Responses carry `X-TGG-Source: deployment | storage` so a fallback is visible.
- HTML is `Cache-Control: no-cache`; deployment `assets/` (or manifest
  `cache.immutable` prefixes) is `public, max-age=31536000, immutable`; storage
  assets and other files are `public, max-age=300` because a storage key can be
  replaced. ETags keep repeat reads cheap.
- MIME types include HTML, CSS, JS, JSON, GLB/glTF, HDR/EXR, KTX2, WebP, audio,
  video, WASM, ZIP, fonts and `application/octet-stream` fallback.
- `/apps/<id>` redirects (308) to `/apps/<id>/` so relative `./assets/...`
  references stay inside that app; directory requests serve `index.html`.
- Paths escaping the deployment are refused before the filesystem is touched.
