#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/deployment/tgg-deploy.env"
DATA_DIR="$ROOT/deployment/tgg-deploy-data"
CONNECT_DATA_DIR="$ROOT/deployment/tgg-connect-data"
SOURCE_DATA_DIR="$ROOT/deployment/tgg-source-data"
PROJECTS_DATA_DIR="$ROOT/deployment/tgg-projects-data"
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
RUNNING_SERVICES=()
if [[ -f "$ENV_FILE" ]] && command -v docker >/dev/null 2>&1; then
  for service in tgg-connect tgg-source tgg-projects; do
    if docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps --status running -q "$service" 2>/dev/null | grep -q .; then RUNNING_SERVICES+=("$service"); fi
  done
  if [[ "${#RUNNING_SERVICES[@]}" -gt 0 ]]; then
    docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" stop tgg-connect tgg-source tgg-projects >/dev/null
  fi
fi
restart_platform() {
  for service in tgg-projects tgg-source tgg-connect; do
    if [[ " ${RUNNING_SERVICES[*]} " == *" $service "* ]]; then
      docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" start "$service" >/dev/null || true
    fi
  done
}
trap restart_platform EXIT
cd "$ROOT"
echo "Creating verified TGG Deploy backup: $DEST"
npm run tgg:deploy:backup -- --data "$DATA_DIR" --output "$DEST"
npm run tgg:deploy:backup:verify -- --source "$DEST"
for service in tgg-connect tgg-source tgg-projects; do mkdir -p "$DEST/$service"; chmod 700 "$DEST/$service"; done
chmod 700 "$DEST"
[[ ! -d "$CONNECT_DATA_DIR" ]] || cp -a "$CONNECT_DATA_DIR/." "$DEST/tgg-connect/"
[[ ! -d "$SOURCE_DATA_DIR" ]] || cp -a "$SOURCE_DATA_DIR/." "$DEST/tgg-source/"
[[ ! -d "$PROJECTS_DATA_DIR" ]] || cp -a "$PROJECTS_DATA_DIR/." "$DEST/tgg-projects/"
for service in tgg-connect tgg-source tgg-projects; do
  manifest_name="${service//-/_}"
  manifest_name="${manifest_name^^}_BACKUP.json"
  node "$ROOT/tgg-connect/backup.mjs" manifest "$DEST/$service" "$DEST/$manifest_name"
  node "$ROOT/tgg-connect/backup.mjs" verify "$DEST" "$service" "$manifest_name"
done
echo "TGG Deploy, Source, Projects and CONNECT data backups verified: $DEST"
