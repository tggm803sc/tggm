#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORKSPACE_ROOT="$(dirname "$ROOT")"
ENV_FILE="$ROOT/deployment/tgg-deploy.env"
COMPOSE_FILE="$ROOT/deployment/TGGDeployCompose.yml"
DATA_DIR="$ROOT/deployment/tgg-deploy-data"
ARTIFACT_DIR="$ROOT/deployment/tgg-deploy-artifacts"

for command in node npm docker curl python3; do
  command -v "$command" >/dev/null 2>&1 || { echo "Missing required command: $command" >&2; exit 1; }
done
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is required" >&2; exit 1; }
[[ -d "$WORKSPACE_ROOT/tgg-os" ]] || {
  echo "TGG OS worktree not found at $WORKSPACE_ROOT/tgg-os" >&2
  echo "Place the trusted tgg-os checkout beside the tggm repository, then rerun." >&2
  exit 1
}
mkdir -p "$DATA_DIR" "$ARTIFACT_DIR"
if [[ ! -f "$ENV_FILE" ]]; then
  cp "$ROOT/deployment/tgg-deploy.env.example" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
fi
python3 - "$ENV_FILE" "$(id -u)" "$(id -g)" <<'PY'
import pathlib, secrets, sys
p = pathlib.Path(sys.argv[1])
uid, gid = sys.argv[2], sys.argv[3]
lines = p.read_text().splitlines()
values = {}
for line in lines:
    if '=' in line and not line.lstrip().startswith('#'):
        k, v = line.split('=', 1)
        values[k] = v
token = values.get('TGG_DEPLOY_TOKEN', '')
if not token or token.startswith('replace-with-'):
    values['TGG_DEPLOY_TOKEN'] = secrets.token_hex(32)
values['TGG_DEPLOY_UID'] = uid
values['TGG_DEPLOY_GID'] = gid
written, seen = [], set()
for line in lines:
    if '=' in line and not line.lstrip().startswith('#'):
        k, _ = line.split('=', 1)
        if k in values:
            written.append(k + '=' + values[k])
            seen.add(k)
        else:
            written.append(line)
    else:
        written.append(line)
for k, v in values.items():
    if k not in seen:
        written.append(k + '=' + v)
p.write_text('\n'.join(written) + '\n')
p.chmod(0o600)
print('TGG Deploy host environment prepared; token stored locally.')
PY
export TGG_WORKSPACE_ROOT
export TGG_DEPLOY_DATA="$DATA_DIR"
TGG_DEPLOY_PUBLIC_URL="$(python3 - "$ENV_FILE" <<'PY'
import sys
for line in open(sys.argv[1], encoding='utf-8'):
    if line.startswith('TGG_DEPLOY_PUBLIC_URL='):
        print(line.split('=', 1)[1].strip())
        break
PY
)"
export VITE_TGG_DEPLOY_URL="$TGG_DEPLOY_PUBLIC_URL"
cd "$ROOT"
echo "[1/4] Building and publishing TGG OS through TGG Deploy..."
npm run tgg:deploy:build -- tgg-os
echo "[2/4] Validating the dedicated TGG Deploy container configuration..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" config --quiet
echo "[3/4] Building and starting the TGG-owned deployment service..."
if [[ -n "$TGG_DEPLOY_DOMAINS" ]]; then
  echo "Public HTTPS edge enabled for $TGG_DEPLOY_DOMAINS. Confirm DNS and ports 80/443 first."
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" --profile public-edge up -d --build
else
  echo "No TGG_DEPLOY_DOMAIN set; starting private loopback-only mode."
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --build tgg-deploy
fi
echo "[4/4] Waiting for the local health endpoint..."
for attempt in $(seq 1 30); do
  if curl --fail --silent http://127.0.0.1:8788/v1/health >/dev/null; then
    echo "TGG Native Deploy is healthy at http://127.0.0.1:8788"
    echo "Persistent releases: $DATA_DIR"
    echo "Set VITE_TGG_DEPLOY_URL in the TGG Hub build to the HTTPS reverse-proxy URL."
    exit 0
  fi
  sleep 2
done
echo "TGG Deploy container did not pass its health check." >&2
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" logs --tail=80 tgg-deploy >&2 || true
exit 1
