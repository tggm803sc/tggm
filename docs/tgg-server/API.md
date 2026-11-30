# TGG Server API

Base URL: `http://127.0.0.1:8787` by default. All management routes are under
`/api/v1`. Requests and responses are JSON unless noted.

Authentication is `Authorization: Bearer <token>` with `TGG_ADMIN_TOKEN` (admin)
or `TGG_VIEWER_TOKEN` (read-only). There is no cookie session: applications are
hosted on the same origin, so an ambient browser credential would be attached to
requests made by any hosted page. The panel keeps the token in memory.

Errors are `{ "error": "message", "code": "TGG_CODE" | null }` with a status
code. Codes used: `TGG_UNAUTHENTICATED` (401), `TGG_FORBIDDEN` (403),
`TGG_RATE_LIMITED` (429), `TGG_APP_EXISTS` (409), `TGG_OFFSET_MISMATCH` (409),
`TGG_QUOTA_EXCEEDED` / `ENOSPC` (507), `TGG_UPLOAD_TOO_LARGE` /
`TGG_BODY_TOO_LARGE` (413), `TGG_DIGEST_MISMATCH` / `TGG_SIZE_MISMATCH` (422),
`TGG_BACKUP_INVALID` (422), `TGG_RESTORE_TARGET` (409).

## Public

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/health` | Liveness: `{ ok, service, version, uptimeSeconds }` |
| GET | `/api/v1/info` | Name, version, capabilities and listen address |
| GET | `/admin` | Control panel HTML (no data before login) |
| GET/HEAD | `/apps/<id>/<path>` | Hosted application, deployment first then storage fallback |
| GET/HEAD | `/assets/<key>` | Stored asset, with Range and ETag support |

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
  "requests": 42, "errors": 0, "storageFallbacks": 3, "logEntries": 12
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
Returns 201 `{ deployment }`.

### `POST /api/v1/apps/<id>/rollback` — admin

```json
{ "version": "v1" }
```

Switches `current` to an existing, complete snapshot. Returns 200
`{ deployment }`.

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
