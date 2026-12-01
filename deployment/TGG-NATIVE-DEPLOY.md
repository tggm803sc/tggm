# TGG Native Deploy — self-hosted container

This runs TGG Native Deploy on a TGG-controlled Docker host. It does not require Oracle or GitHub Actions to serve already-built artifacts.

## One-command setup

After placing the TGG OS checkout beside the TGG repository, run the matching host script:

Linux/macOS:

\`\`\`bash
bash deployment/start-tgg-deploy.sh
\`\`\`

Windows PowerShell:

\`\`\`powershell
.\\deployment\\start-tgg-deploy.ps1
\`\`\`

The scripts create the persistent directories and private env file, generate a deployment token locally when needed, build and publish TGG OS, validate the isolated Compose file, start the TGG Deploy service, and wait for its health endpoint. The token is not printed. Set TGG_DEPLOY_PUBLIC_URL to the TGG Deploy HTTPS reverse-proxy URL and TGG_DEPLOY_CORS_ORIGINS to the exact TGG Hub origin in \`deployment/tgg-deploy.env\` before connecting the browser.

## Manual setup

1. Clone the TGG repository and TGG OS as sibling folders under one workspace root.
2. From the TGG repository root, create the persistent directories:

```bash
mkdir -p deployment/tgg-deploy-data deployment/tgg-deploy-artifacts
cp deployment/tgg-deploy.env.example deployment/tgg-deploy.env
openssl rand -hex 32
```

3. Set TGG_DEPLOY_UID and TGG_DEPLOY_GID to the host user's numeric IDs (`id -u` and `id -g`). Put the generated random value into `TGG_DEPLOY_TOKEN` in `deployment/tgg-deploy.env`. Set `TGG_DEPLOY_CORS_ORIGINS` to the exact HTTPS origin serving TGG Hub. Do not commit the env file.
4. Build TGG OS and publish to the same release store the container serves:

```bash
TGG_WORKSPACE_ROOT="$(dirname "$PWD")" TGG_DEPLOY_DATA="$PWD/deployment/tgg-deploy-data" npm run tgg:deploy:build -- tgg-os
```

5. Start only the TGG Deploy service:

```bash
docker compose --env-file deployment/tgg-deploy.env -f deployment/TGGDeployCompose.yml up -d --build
```

The service is bound to host loopback at port 8788. Put a trusted TLS reverse proxy in front of it; do not publish port 8788 directly to the internet. Configure the Hub build with `VITE_TGG_DEPLOY_URL=https://your-tgg-deploy-host.example`.

## Operations

```bash
curl http://127.0.0.1:8788/v1/health
curl http://127.0.0.1:8788/v1/status
docker compose --env-file deployment/tgg-deploy.env -f deployment/TGGDeployCompose.yml logs -f tgg-deploy
```

The bind-mounted `deployment/tgg-deploy-data` directory holds immutable releases, the current pointer and journal. Back it up before host replacement. This container config is checked into source; it is not proof that a TGG host has been provisioned or started.
