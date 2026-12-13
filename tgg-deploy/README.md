# TGG Native Deploy

TGG-owned self-hosted deployment runtime. It publishes immutable releases into a local filesystem store, verifies SHA-256 digests, atomically switches the active release, serves the current release, and rolls back only after verifying prior bytes.

## One-shot TGG platform

Run `npm run tgg:platform:start` from the TGG monorepo to start TGG Projects, TGG Source and TGG Deploy together, build and publish TGG OS/Hub and browser TGG World as separate projects, and run live certification. Android Termux and Windows PowerShell entry points are provided under `deployment/`. See `deployment/TGG-PLATFORM-ONE-SHOT.md`.

## Commands
- `npm run check:tgg-deploy`
- `npm run tgg:deploy:status`
- `npm run tgg:deploy:serve` (loopback only by default, port 8788)
- `npm run tgg:deploy:publish -- ./dist --project tgg-hub`
- `npm run tgg:deploy:rollback -- --project <project-id> [--release <id>]`
- `node tgg-deploy/cli.mjs verify --project <project-id> [--release <id>]` checks stored release files against their SHA-256 digest. Omit the release ID to check the active release.
- `npm run tgg:deploy:backup`, `npm run tgg:deploy:backup:verify`, `npm run tgg:deploy:restore`

## Build and deploy

Register trusted local worktrees in `tgg-deploy/projects.json`, then run `npm run tgg:deploy:build -- tgg-os`. The runner executes only configured argument arrays (no shell), uses a minimal environment that does not forward GitHub or cloud tokens, confines project and artifact paths to `TGG_WORKSPACE_ROOT`, and publishes only after a successful build. The default TGG OS entry expects sibling checkouts under the workspace root (`tgg-os/` and `tggm/`). Install/build commands execute project code, so only enable repositories you trust.

The `tgg-creative-universe` profile runs the `world/` browser suite, builds the production bundle, and publishes the creative portal and studios to their own release history. From the monorepo root, point the runner at this checkout:

```sh
TGG_WORKSPACE_ROOT="$PWD" npm run tgg:deploy:build -- tgg-creative-universe
```

The runner verifies each configured `requiredArtifacts` file before updating the active release. The portal is served at `/sites/tgg-creative-universe/`. This profile packages the browser product. The Android build has a separate toolchain and signing process.


## API and safety

GET /v1/health, /v1/projects, /v1/status, /v1/releases; POST /v1/deploy and /v1/rollback. Set `TGG_DEPLOY_TOKEN` and `TGG_DEPLOY_ALLOW_REMOTE=1` for remote binding; terminate TLS at a trusted reverse proxy and keep the app port private. Never expose the process directly to the public internet.

Symlinks and special files are rejected. Release bytes are re-hashed after copy. Current pointer updates are atomic. Rollback verifies the old release.

## Multi-project hosting

TGG Deploy stores releases and rollback pointers independently per project. The default project is `tgg-os`; `GET /v1/projects` lists project deployment states. `GET /v1/status?project=tgg-world` and `GET /v1/releases?project=tgg-world` query a specific project. Host routing uses the JSON `TGG_DEPLOY_HOST_MAP`, mapping each public hostname to a project id.

## Production boundary

The runtime, allowlisted build runner, multi-project routing, container topology, host bootstrap, verified backup/restore, scheduled backup templates and public-host preflight are source-controlled and CI-validated. CI success does not prove a production host is running. Public activation still requires a reachable Docker host, real DNS records and ports 80/443. TGG Source and TGG Projects also require an authenticated identity gateway before public exposure.

## Isolated World preview and rollback rehearsal

Use two trusted compiled World directories, each with its existing
`tgg-preview-build.json` manifest containing the full source commit. Check
the build provenance in GitHub first; the manifest is an exact-match marker,
not a signature that can authenticate an unknown artifact.

```sh
node tgg-deploy/rehearse-world-preview.mjs \
  --baseline /path/to/known-good/dist --baseline-commit "$BASELINE_SHA" \
  --candidate /path/to/candidate/dist --candidate-commit "$CANDIDATE_SHA"
```

The command uses the existing immutable TGG Deploy store in a new temporary
directory, ignoring the production store and binding to an ephemeral loopback
port. It verifies and serves the baseline, verifies the candidate, then rolls
back and verifies the baseline again, including when candidate HTTP smoke
fails. Smoke checks the exact served commit, World HTML and its compiled
entry JS. The command exits nonzero if the candidate fails; the JSON receipt
records the restored revision. No production pointer, user save, GitHub
deployment, or DNS configuration changes. This is not a gameplay, native
Unreal, or Android check and does not automatically publish anything.
