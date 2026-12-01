#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/deployment/tgg-deploy.env"
DATA_DIR="$ROOT/deployment/tgg-deploy-data"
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
cd "$ROOT"
echo "Creating verified TGG Deploy backup: $DEST"
npm run tgg:deploy:backup -- --data "$DATA_DIR" --output "$DEST"
npm run tgg:deploy:backup:verify -- --source "$DEST"
echo "Backup verified: $DEST"
