# TGG Video AI internal API authentication

The Video AI service is private behind the TGG App same-origin proxy. The proxy first checks the signed player session and FLOW operator allowlist, then adds a separate service-to-service bearer token. The Video AI API rejects every non-health request unless that token is configured and valid.

## Generate the shared secret

Generate at least 32 random bytes. Do not commit the value, paste it into source files, or place it in a public issue.

The TGG local secret bootstrap now generates this token and the Steam player-session signing key automatically, alongside the database and coordination credentials:

```sh
node scripts/bootstrap-tgg-local-secrets.mjs
```

It writes `.env.tgg.local` with mode `0600`, refuses to overwrite an existing file, and never prints secret values. Use that file as the Compose environment file:

```sh
docker compose --env-file .env.tgg.local -f deployment/DockerComposeTopology.yml config
docker compose --env-file .env.tgg.local -f deployment/DockerComposeTopology.yml up -d --build web video-ai video-ai-worker
```

The same generated token is injected into the `web` and `video-ai` services. The bootstrap does not create vendor API keys. Keep `.env.tgg.local` private.

## Kubernetes

Create the namespace-local secret from a generated value:

```sh
TGG_VIDEO_AI_INTERNAL_TOKEN="$(openssl rand -hex 32)"
kubectl create secret generic tgg-video-ai-secrets \
  --from-literal=TGG_VIDEO_AI_INTERNAL_TOKEN="$TGG_VIDEO_AI_INTERNAL_TOKEN" \
  --dry-run=client -o yaml | kubectl apply -f -
unset TGG_VIDEO_AI_INTERNAL_TOKEN
```

Apply `deployment/k8s-deployment.yml` after the secret exists. Both the TGG App proxy and Video AI API read the same key from `tgg-video-ai-secrets`. Keep this Secret in the same namespace as those workloads.

## Verification

- `GET /health` remains available to container/Kubernetes health probes and does not expose project data.
- All other Video AI API routes require the internal bearer token.
- The public TGG App proxy requires a valid signed player session and a configured FLOW operator allowlist before forwarding.
- Missing or shorter-than-32-byte secrets fail closed.
- Rotate by updating the secret and restarting both workloads together.

The CI token is ephemeral test data only. It is never used by a production deployment.
