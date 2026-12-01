#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORKSPACE_ROOT="$(dirname "$ROOT")"
ENV_FILE="$ROOT/deployment/tgg-deploy.env"
COMPOSE_FILE="$ROOT/deployment/TGGDeployCompose.yml"
DATA_DIR="$ROOT/deployment/tgg-deploy-data"
ARTIFACT_DIR="$ROOT/deployment/tgg-deploy-artifacts"
CONNECT_DATA_DIR="$ROOT/deployment/tgg-connect-data"
SOURCE_DATA_DIR="$ROOT/deployment/tgg-source-data"
PROJECTS_DATA_DIR="$ROOT/deployment/tgg-projects-data"

for command in node npm docker curl python3 git; do
  command -v "$command" >/dev/null 2>&1 || { echo "Missing required command: $command" >&2; exit 1; }
done
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is required" >&2; exit 1; }

TGG_OS="$WORKSPACE_ROOT/tgg-os"
if [[ ! -d "$TGG_OS" ]]; then
  echo "TGG OS checkout not found; cloning the official TGG OS repository..."
  git clone --depth 1 --branch main https://github.com/tggm803sc/tgg-os.git "$TGG_OS"
fi
[[ -f "$TGG_OS/package.json" ]] || { echo "TGG OS checkout is incomplete at $TGG_OS" >&2; exit 1; }

mkdir -p "$DATA_DIR" "$ARTIFACT_DIR" "$CONNECT_DATA_DIR" "$SOURCE_DATA_DIR" "$PROJECTS_DATA_DIR"
chmod 700 "$CONNECT_DATA_DIR" "$SOURCE_DATA_DIR" "$PROJECTS_DATA_DIR"
if [[ ! -f "$ENV_FILE" ]]; then
  cp "$ROOT/deployment/tgg-deploy.env.example" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
fi
python3 - "$ENV_FILE" "$(id -u)" "$(id -g)" <<'PY'
import pathlib, secrets, sys
p=pathlib.Path(sys.argv[1]); uid,gid=sys.argv[2:4]; lines=p.read_text().splitlines(); values={}
for line in lines:
    if '=' in line and not line.lstrip().startswith('#'):
        k,v=line.split('=',1); values[k]=v
if not values.get('TGG_DEPLOY_TOKEN') or values['TGG_DEPLOY_TOKEN'].startswith('replace-with-'): values['TGG_DEPLOY_TOKEN']=secrets.token_hex(32)
if not values.get('TGG_CONNECT_TOKEN') or values['TGG_CONNECT_TOKEN'].startswith('replace-with-'): values['TGG_CONNECT_TOKEN']=secrets.token_hex(32)
if not values.get('TGG_SOURCE_GIT_TOKEN') or values['TGG_SOURCE_GIT_TOKEN'].startswith('replace-with-'): values['TGG_SOURCE_GIT_TOKEN']=secrets.token_hex(32)
values['TGG_DEPLOY_UID']=uid; values['TGG_DEPLOY_GID']=gid
values['TGG_CONNECT_UID']=uid; values['TGG_CONNECT_GID']=gid
values['TGG_SOURCE_UID']=uid; values['TGG_SOURCE_GID']=gid
values['TGG_PROJECTS_UID']=uid; values['TGG_PROJECTS_GID']=gid
out=[]; seen=set()
for line in lines:
    if '=' in line and not line.lstrip().startswith('#'):
        k,_=line.split('=',1)
        if k in values: out.append(k+'='+values[k]); seen.add(k)
        else: out.append(line)
    else: out.append(line)
for k,v in values.items():
    if k not in seen: out.append(k+'='+v)
p.write_text('\n'.join(out)+'\n'); p.chmod(0o600)
print('TGG Deploy host environment prepared; token stored locally.')
PY
read_env() {
  python3 - "$ENV_FILE" "$1" <<'PY'
import sys
key=sys.argv[2]
for line in open(sys.argv[1],encoding='utf-8'):
    if line.startswith(key+'='): print(line.split('=',1)[1].strip()); break
PY
}
DOMAIN="$(read_env TGG_DEPLOY_DOMAIN)"
DOMAINS="$(read_env TGG_DEPLOY_DOMAINS)"
PUBLIC_URL="$(read_env TGG_DEPLOY_PUBLIC_URL)"
CONNECT_DOMAIN="$(read_env TGG_CONNECT_DOMAIN | tr '[:upper:]' '[:lower:]')"
CONFIGURED_DEPLOY_DOMAIN="$(read_env TGG_DEPLOY_DOMAIN | xargs)"
if [[ -z "$DOMAINS" ]]; then DOMAINS="$DOMAIN"; fi
if [[ -z "$DOMAIN" && -n "$DOMAINS" ]]; then DOMAIN="${DOMAINS%%,*}"; fi
DOMAIN="$(printf '%s' "$DOMAIN" | xargs)"
if [[ -n "$CONNECT_DOMAIN" && ( -z "$CONFIGURED_DEPLOY_DOMAIN" || "$DOMAIN" == "$CONNECT_DOMAIN" ) ]]; then
  echo "Set a separate TGG_DEPLOY_DOMAIN and include TGG_CONNECT_DOMAIN in TGG_DEPLOY_DOMAINS." >&2
  exit 1
fi
if [[ -z "$PUBLIC_URL" && -n "$DOMAIN" ]]; then PUBLIC_URL="https://$DOMAIN"; fi
HOST_MAP="$(read_env TGG_DEPLOY_HOST_MAP)"
CORS_ORIGINS="$(read_env TGG_DEPLOY_CORS_ORIGINS)"
if [[ -n "$DOMAINS" ]]; then
  echo "Validating TGG public host routing, HTTPS origins and DNS..."
  python3 "$ROOT/deployment/validate-tgg-public-config.py" --domains "$DOMAINS" --host-map "$HOST_MAP" --cors-origins "$CORS_ORIGINS" --connect-domain "$CONNECT_DOMAIN" --check-dns
fi
export TGG_WORKSPACE_ROOT
export TGG_DEPLOY_DATA="$DATA_DIR"
export VITE_TGG_DEPLOY_URL="$PUBLIC_URL"
cd "$ROOT"
echo "[1/5] Building and publishing TGG OS through TGG Deploy..."
npm run tgg:deploy:build -- tgg-os
echo "[2/5] Testing, building and publishing TGG World Act I..."
npm run tgg:deploy:build -- tgg-world
echo "[3/6] Testing, building and publishing TGG Living City..."
npm run tgg:deploy:build -- tgg-living-city
echo "[4/6] Validating TGG Deploy container configuration..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" config --quiet
echo "[5/6] Building and starting TGG Deploy..."
if [[ -n "$DOMAINS" ]]; then
  echo "Public HTTPS edge enabled for $DOMAINS. Confirm DNS and ports 80/443 first."
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" --profile public-edge up -d --build
else
  echo "No TGG_DEPLOY_DOMAIN set; starting private loopback-only mode."
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --build tgg-deploy tgg-projects tgg-source tgg-connect
fi
echo "[6/6] Waiting for the local health endpoints..."
for attempt in $(seq 1 30); do
  if curl --fail --silent http://127.0.0.1:8788/v1/health >/dev/null && curl --fail --silent http://127.0.0.1:10020/health >/dev/null && curl --fail --silent http://127.0.0.1:10030/health >/dev/null && curl --fail --silent http://127.0.0.1:10050/health >/dev/null; then
    echo "TGG Native Deploy is healthy at http://127.0.0.1:8788"
    echo "TGG CONNECT is healthy at http://127.0.0.1:10050"
    echo "TGG Projects is healthy at http://127.0.0.1:10020"
    echo "TGG Source is healthy at http://127.0.0.1:10030"
    if [[ -n "$DOMAIN" ]]; then echo "HTTPS endpoint: https://$DOMAIN"; fi
    echo "Persistent releases: $DATA_DIR"; exit 0
  fi
  sleep 2
done
echo "TGG Deploy or TGG CONNECT container did not pass its health check." >&2
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" logs --tail=80 tgg-deploy tgg-projects tgg-source tgg-connect >&2 || true
exit 1
