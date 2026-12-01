# TGG Native Deploy — self-hosted deployment platform

TGG Deploy publishes TGG applications from a TGG-owned host. It uses immutable SHA-256-verified releases, persistent local storage, an atomic active-release pointer, health/status APIs and verified rollback. The same stack includes private TGG Projects and TGG Source services plus TGG CONNECT as the authenticated adapter/task/artifact service. It does not require Oracle or GitHub Actions to serve built releases.

## One-command host setup

The bootstrap script checks for Git and automatically clones the public TGG OS repository into a sibling folder when it is missing. If you already have a TGG OS checkout there, it leaves it untouched. Then run:

Linux/macOS: `bash deployment/start-tgg-deploy.sh`

Windows PowerShell: `.\deployment\start-tgg-deploy.ps1`

The bootstrap scripts prepare persistent storage, generate private TGG Deploy, Source and CONNECT secrets, build the TGG OS / Hub and browser-based TGG World Act I releases, validate Compose, start TGG Projects, TGG Source, TGG CONNECT and TGG Deploy, then wait for all four health endpoints.

## Private/local mode

Choose either the Node-based local TGG platform launcher or the Docker host stack on a given machine, not both at once; they intentionally use the same loopback ports.


Leave `TGG_DEPLOY_DOMAIN`, `TGG_DEPLOY_DOMAINS` and `TGG_DEPLOY_PUBLIC_URL` empty. TGG Deploy is available on `127.0.0.1:8788`, TGG Projects on `127.0.0.1:10020`, TGG Source on `127.0.0.1:10030`, and TGG CONNECT on `127.0.0.1:10050`; only Deploy and the optional CONNECT hostname are routed through TGG Edge. Source and Projects remain private.

## Public HTTPS mode with TGG Edge

1. Set `TGG_DEPLOY_DOMAIN` to the primary deployment hostname, such as `deploy.your-domain.example`.
2. Set `TGG_DEPLOY_DOMAINS` to every hostname served by TGG Edge, comma-separated, such as `deploy.your-domain.example,hub.your-domain.example,world.your-domain.example,connect.your-domain.example`.
3. Set `TGG_CONNECT_DOMAIN` to the dedicated API hostname (for example `connect.your-domain.example`) and include it in `TGG_DEPLOY_DOMAINS`. Leave it empty to keep CONNECT local-only.
4. Point each hostname's A/AAAA records at the TGG host.
5. Allow inbound TCP ports 80 and 443 (plus UDP 443 for HTTP/3).
6. Set `TGG_DEPLOY_HOST_MAP` to a JSON hostname-to-project map, e.g. `{"hub.your-domain.example":"tgg-os","world.your-domain.example":"tgg-world"}`.
7. Set `TGG_DEPLOY_CORS_ORIGINS` to the exact HTTPS origin of TGG Hub, e.g. `https://hub.your-domain.example`.
8. Leave `TGG_DEPLOY_PUBLIC_URL` empty to derive `https://TGG_DEPLOY_DOMAIN`, or set it explicitly.
9. Optionally set `TGG_ACME_EMAIL` for certificate notices.
10. Run the bootstrap script. It starts the optional `public-edge` Compose profile.

TGG Edge is TGG's HTTPS ingress service built on Caddy. Its entrypoint validates the configured hostnames and generates one site block per hostname, obtains and renews certificates automatically, and routes the dedicated CONNECT hostname to the private `tgg-connect:10050` service; other configured hostnames route to TGG Deploy. The CONNECT service is also bound to host loopback at `127.0.0.1:10050` for local administration. Do not expose ports 8788, 10020, 10030 or 10050 directly. The browser Hub only reads status/release history; it never receives the deploy or CONNECT master token.

## Manual operations

```bash
curl http://127.0.0.1:8788/v1/health
curl http://127.0.0.1:8788/v1/status
curl http://127.0.0.1:10050/health
docker compose --env-file deployment/tgg-deploy.env -f deployment/TGGDeployCompose.yml up -d --build tgg-deploy tgg-projects tgg-source tgg-connect
docker compose --env-file deployment/tgg-deploy.env -f deployment/TGGDeployCompose.yml --profile public-edge up -d --build
docker compose --env-file deployment/tgg-deploy.env -f deployment/TGGDeployCompose.yml logs -f
```

Persistent release data is in `deployment/tgg-deploy-data`; TGG Projects state is in `deployment/tgg-projects-data`, TGG Source Git repositories and exports are in `deployment/tgg-source-data`, and CONNECT credentials, task records, transfers and artifacts are in `deployment/tgg-connect-data`. The host env file and data directories are ignored by Git. The bootstrap generates a CONNECT master token and a separate Source Git token into the protected env file; keep both on the trusted host and use the CONNECT master token only on the trusted host to issue per-adapter credentials with `node tgg-connect/cli.mjs credential-create`. Give FreeBuff and Kilo separate scoped tokens, never the master token. Create a verified snapshot before host replacement with `bash deployment/backup-tgg-deploy.sh`. This quiesces CONNECT, Source and Projects while copying their persistent data and writes separate service SHA-256 manifests inside the backup. Verify CONNECT data with `node tgg-connect/backup.mjs verify /path/to/tgg-deploy-backup tgg-connect TGG_CONNECT_BACKUP.json`; restore each service to a new, non-existing directory with `node tgg-connect/backup.mjs restore /path/to/tgg-deploy-backup /path/to/new-connect-data tgg-connect TGG_CONNECT_BACKUP.json` (use `tgg-source`/`TGG_SOURCE_BACKUP.json` or `tgg-projects`/`TGG_PROJECTS_BACKUP.json` for the other services). Restore never overwrites an existing data directory. TGG Deploy's release data can be restored separately with `npm run tgg:deploy:restore -- --source /path/to/tgg-deploy-backup --destination /path/to/restored-data`.

## Current boundary

The runtime, image, Compose topology and host bootstrap scripts are source-controlled and CI-validated. This does not mean a TGG host, DNS record or public HTTPS endpoint is already provisioned. Public activation requires a Docker host with a domain pointed to it.

## Multi-project routing

Each project has an independent release store, active pointer and rollback history. The default project is `tgg-os`. Configure `TGG_DEPLOY_HOST_MAP` as JSON to map each public hostname to a project id, e.g. `{"hub.example.com":"tgg-os","world.example.com":"tgg-world"}`. Include every hostname in `TGG_DEPLOY_DOMAINS` so TGG Edge provisions HTTPS for them. Unknown hostnames use `TGG_DEPLOY_DEFAULT_PROJECT`. Existing single-project data is read through a compatibility fallback and remains rollback-capable.

## Registered TGG World target

The deployment allowlist includes `tgg-world`, the browser-based TGG World Act I project in `tgg-game3d`. The pipeline runs its dependency install, game tests and production build before publishing an isolated release. This is the browser game target and does not replace or merge with the separate Unreal TGG World project. Map a hostname such as `world.your-domain.example` to `tgg-world` in `TGG_DEPLOY_HOST_MAP` to serve it through TGG Edge.

## Registered TGG Living City target

The current TGG Deploy allowlist also includes `tgg-living-city` as a separate browser-based production target. The unified local platform launcher and deployment CI build, test and publish it independently from TGG World Act I. It remains separate from the Unreal TGG World project and from TGG Graphics Studio.

## Scheduled backups (Linux systemd)

Run a one-time verified snapshot at any time:

```bash
bash deployment/backup-tgg-deploy.sh
```

For automatic daily snapshots, install the supplied systemd user-unit templates. Copy `deployment/tgg-deploy-backup@.service` and `deployment/tgg-deploy-backup@.timer` into `~/.config/systemd/user/`, then replace the `%h/tggm` paths in the service with the actual TGG repository path if it is different. Enable with:

```bash
systemctl --user daemon-reload
systemctl --user enable --now tgg-deploy-backup@$(id -un).timer
systemctl --user list-timers tgg-deploy-backup@$(id -un).timer
```

Backups default to `deployment/tgg-deploy-backups`; set `TGG_DEPLOY_BACKUP_ROOT` in the host env file to place them on a separate mounted disk. Copy verified snapshots off-host for disaster recovery. The scheduler does not delete older backups automatically.
