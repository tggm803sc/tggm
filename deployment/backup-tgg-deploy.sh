#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/deployment/tgg-deploy.env"
DATA_DIR="$ROOT/deployment/tgg-deploy-data"
CONNECT_DATA_DIR="$ROOT/deployment/tgg-connect-data"
COMPOSE_FILE="$ROOT/deployment/TGGDeployCompose.yml"
read_env() {
  python3 - "$ENV_FILE" "$1" <<'PY'
import sys
key=sys.argv[2]
try:
    lines=open(sys.argv[1],encoding='utf-8')
except FileNotFoundError:
    lines=[]
for line in lines:
    if line.startswith(key+'='):
        print(line.split('=',1)[1].strip())
        break
PY
}
if [[ -f "$ENV_FILE" ]]; then
  configured_data="$(read_env TGG_DEPLOY_DATA)"
  configured_backup="$(read_env TGG_DEPLOY_BACKUP_ROOT)"
  [[ -z "$configured_data" ]] || DATA_DIR="$configured_data"
else
  configured_backup=""
fi
BACKUP_ROOT="${TGG_DEPLOY_BACKUP_ROOT:-$configured_backup}"
[[ -n "$BACKUP_ROOT" ]] || BACKUP_ROOT="$ROOT/deployment/tgg-deploy-backups"
if [[ "$BACKUP_ROOT" != /* ]]; then BACKUP_ROOT="$ROOT/$BACKUP_ROOT"; fi
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DEST="$BACKUP_ROOT/tgg-deploy-$STAMP"
mkdir -p "$BACKUP_ROOT"
chmod 700 "$BACKUP_ROOT"
CONNECT_WAS_RUNNING=0
if [[ -f "$ENV_FILE" ]] && command -v docker >/dev/null 2>&1 && docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps --status running -q tgg-connect 2>/dev/null | grep -q .; then
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" stop tgg-connect >/dev/null
  CONNECT_WAS_RUNNING=1
fi
restart_connect() {
  if [[ "$CONNECT_WAS_RUNNING" -eq 1 ]]; then docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" start tgg-connect >/dev/null || true; fi
}
trap restart_connect EXIT
cd "$ROOT"
echo "Creating verified TGG Deploy backup: $DEST"
npm run tgg:deploy:backup -- --data "$DATA_DIR" --output "$DEST"
npm run tgg:deploy:backup:verify -- --source "$DEST"
mkdir -p "$DEST/tgg-connect"
chmod 700 "$DEST" "$DEST/tgg-connect"
if [[ -d "$CONNECT_DATA_DIR" ]]; then cp -a "$CONNECT_DATA_DIR/." "$DEST/tgg-connect/"; fi
node "$ROOT/tgg-connect/backup.mjs" manifest "$DEST/tgg-connect" "$DEST/TGG_CONNECT_BACKUP.json"
node "$ROOT/tgg-connect/backup.mjs" verify "$DEST"
echo "TGG Deploy and TGG CONNECT data backup verified: $DEST"
