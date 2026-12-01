# TGG Native Deploy — self-hosted deployment platform

TGG Deploy publishes TGG applications from a TGG-owned host. It uses immutable SHA-256-verified releases, persistent local storage, an atomic active-release pointer, health/status APIs and verified rollback. It does not require Oracle or GitHub Actions to serve built releases.

## One-command host setup

Place the TGG repository and TGG OS checkout in sibling folders, then run:

Linux/macOS: `bash deployment/start-tgg-deploy.sh`

Windows PowerShell: `.\deployment\start-tgg-deploy.ps1`

The bootstrap scripts prepare persistent storage, generate a strong token locally, build TGG OS through the allowlisted project runner, validate Compose, start the TGG Native Deploy container and wait for its health endpoint.

## Private/local mode

Leave `TGG_DEPLOY_DOMAIN` and `TGG_DEPLOY_PUBLIC_URL` empty. The service is available only on host loopback at `127.0.0.1:8788`.

## Public HTTPS mode with TGG Edge

1. Set `TGG_DEPLOY_DOMAIN` to a DNS name such as `deploy.your-domain.example`.
2. Point its A/AAAA records at the TGG host.
3. Allow inbound TCP ports 80 and 443 (plus UDP 443 for HTTP/3).
4. Set `TGG_DEPLOY_CORS_ORIGINS` to the exact HTTPS origin of TGG Hub, e.g. `https://hub.your-domain.example`.
5. Leave `TGG_DEPLOY_PUBLIC_URL` empty to derive `https://TGG_DEPLOY_DOMAIN`, or set it explicitly.
6. Run the bootstrap script. It starts the optional `public-edge` Compose profile.

TGG Edge is TGG's HTTPS ingress configuration built on Caddy. It obtains and renews certificates automatically and proxies to the private TGG Deploy container. The deploy service remains on a private Docker network and loopback-only host port. Do not expose port 8788 publicly. The browser Hub only reads status/release history; it never receives the deploy token or performs privileged mutations.

## Manual operations

```bash
curl http://127.0.0.1:8788/v1/health
curl http://127.0.0.1:8788/v1/status
docker compose --env-file deployment/tgg-deploy.env -f deployment/TGGDeployCompose.yml up -d --build tgg-deploy
docker compose --env-file deployment/tgg-deploy.env -f deployment/TGGDeployCompose.yml --profile public-edge up -d --build
docker compose --env-file deployment/tgg-deploy.env -f deployment/TGGDeployCompose.yml logs -f
```

Persistent release data is in `deployment/tgg-deploy-data`; the host env file and artifacts are ignored by Git. Back it up before host replacement.

## Current boundary

The runtime, image, Compose topology and host bootstrap scripts are source-controlled and CI-validated. This does not mean a TGG host, DNS record or public HTTPS endpoint is already provisioned. Public activation requires a Docker host with a domain pointed to it.

## Multi-project routing

TGG Deploy keeps a separate active release and rollback history for each project. The default project is `tgg-os`. Register additional buildable projects in `tgg-deploy/projects.json` only when their trusted worktree and build command are available.

For public host routing, set `TGG_DEPLOY_DOMAINS` to a comma-separated list of hostnames covered by TGG Edge certificates. Set `TGG_DEPLOY_HOST_MAP` to a JSON object mapping each hostname to a project id, for example:

```json
{"hub.your-domain.example":"tgg-os","world.your-domain.example":"tgg-world"}
```

Requests arriving on a mapped hostname serve that project's active release. Unknown hostnames use `TGG_DEPLOY_DEFAULT_PROJECT`. Each project's release store and rollback pointer are isolated.

For multiple TGG apps, set `TGG_DEPLOY_DOMAINS` to a comma-separated list of hostnames covered by TGG Edge certificates and `TGG_DEPLOY_HOST_MAP` to a JSON object such as:

```json
{"hub.your-domain.example":"tgg-os","world.your-domain.example":"tgg-world"}
```

The default host maps to `TGG_DEPLOY_DEFAULT_PROJECT` (normally `tgg-os`). Each project's active release and rollback history is isolated.
