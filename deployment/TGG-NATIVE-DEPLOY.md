# TGG Native Deploy — self-hosted container

This runs TGG Native Deploy on a TGG-controlled Docker host. It does not require Oracle or GitHub Actions to serve already-built artifacts.

## One-command host setup

After placing the TGG OS checkout beside the TGG repository, run:

\`\`\`bash
bash deployment/start-tgg-deploy.sh
\`\`\`

The script creates a private host env file, generates a deployment token locally if needed, sets container UID/GID, builds and publishes TGG OS, validates the isolated Compose configuration, starts the service, and waits for the health endpoint. It never prints the generated token. Set the actual Hub origin in \`deployment/tgg-deploy.env\` before connecting the browser.

## Manual host setup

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
docker compose --env-file deployment/tgg-deploy.env -f deployment/DockerComposeTopology.yml logs -f tgg-deploy
```

The bind-mounted `deployment/tgg-deploy-data` directory holds immutable releases, the current pointer and journal. Back it up before host replacement. This container config is checked into source; it is not proof that a TGG host has been provisioned or started.
