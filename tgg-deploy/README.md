# TGG Native Deploy
TGG-owned self-hosted deployment runtime. It publishes immutable releases into a local filesystem store, verifies SHA-256 digests, atomically switches the active release, serves the current release, and rolls back only after verifying prior bytes.

## Commands
`npm run check:tgg-deploy`
`npm run tgg:deploy:status`
`npm run tgg:deploy:serve` (loopback only by default, port 8788)
`npm run tgg:deploy:publish -- ./dist --project tgg-hub`
`npm run tgg:deploy:rollback`

## Build and deploy

Register trusted local worktrees in `tgg-deploy/projects.json`, then run `npm run tgg:deploy:build -- tgg-os`. The runner executes only the configured argument arrays (no shell), uses a minimal environment that does not forward GitHub or cloud tokens, confines project and artifact paths to `TGG_WORKSPACE_ROOT`, and publishes only after a successful build. The default TGG OS entry expects sibling checkouts under the workspace root (`tgg-os/` and `tggm/`). Install/build commands execute project code, so only enable repositories you trust.

## API
GET /v1/health, /v1/status, /v1/releases; POST /v1/deploy and /v1/rollback.
Set TGG_DEPLOY_TOKEN and TGG_DEPLOY_ALLOW_REMOTE=1 for remote binding; terminate TLS at a trusted reverse proxy and keep the app port private. Never expose the process directly to the public internet.

Symlinks and special files are rejected. Release bytes are re-hashed after copy. Current pointer updates are atomic. Rollback verifies the old release. This first version is a self-hosted filesystem target; it does not yet orchestrate builds, multi-host replication, containers or public TLS. It does not imply that a TGG host is already running.

## Multi-project hosting

TGG Deploy stores releases and rollback pointers independently per project. The default project is `tgg-os`; `GET /v1/projects` lists project deployment states. `GET /v1/status?project=tgg-world` and `GET /v1/releases?project=tgg-world` query a specific project.

The HTTP Host header selects the static site using the JSON `TGG_DEPLOY_HOST_MAP`. Example:

```json
{"hub.example.com":"tgg-os","world.example.com":"tgg-world"}
```

The corresponding hostnames must be included in the Caddy `TGG_DEPLOY_DOMAINS` list. Unmapped hosts serve the configured default project. Only add a project to the build allowlist after its trusted checkout and build command are available.

## Multi-project hosting

Each project has an independent release store and rollback pointer. The default project is `tgg-os`; `GET /v1/projects` lists project states. Use `GET /v1/status?project=tgg-world` and `GET /v1/releases?project=tgg-world` for project-specific state. The HTTP Host header selects the static site using `TGG_DEPLOY_HOST_MAP` (JSON hostname-to-project mapping). Legacy single-project release data remains readable and rollback-capable.

## Verified backup and restore

Create a portable filesystem snapshot of every project release, active pointer and audit journal:

```bash
npm run tgg:deploy:backup -- --output ./tgg-deploy-backup
npm run tgg:deploy:backup:verify -- --source ./tgg-deploy-backup
npm run tgg:deploy:restore -- --source ./tgg-deploy-backup --destination ./tgg-deploy-restored
```

Restore always targets a new path and refuses to overwrite existing live data. The backup manifest records each file's size and SHA-256 digest; verification checks every file before restore and verifies the copied destination again. Point `TGG_DEPLOY_DATA` at the restored directory only after you have reviewed the restore result. Store backups outside the live data directory and copy them off-host for disaster recovery.
