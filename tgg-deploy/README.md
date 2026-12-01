# TGG Native Deploy
TGG-owned self-hosted deployment runtime. It publishes immutable releases into a local filesystem store, verifies SHA-256 digests, atomically switches the active release, serves the current release, and rolls back only after verifying prior bytes.

## Commands
`npm run check:tgg-deploy`
`npm run tgg:deploy:status`
`npm run tgg:deploy:serve` (loopback only by default, port 8788)
`npm run tgg:deploy:publish -- ./dist --project tgg-hub`
`npm run tgg:deploy:rollback`

## API
GET /v1/health, /v1/status, /v1/releases; POST /v1/deploy and /v1/rollback.
Set TGG_DEPLOY_TOKEN and TGG_DEPLOY_ALLOW_REMOTE=1 for remote binding; terminate TLS at a trusted reverse proxy and keep the app port private. Never expose the process directly to the public internet.

Symlinks and special files are rejected. Release bytes are re-hashed after copy. Current pointer updates are atomic. Rollback verifies the old release. This first version is a self-hosted filesystem target; it does not yet orchestrate builds, multi-host replication, containers or public TLS. It does not imply that a TGG host is already running.
