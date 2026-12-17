#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
archive="$(realpath "${1:?provide the localhost ZIP}")"
scratch="$(mktemp -d)"
pid=""
cleanup() {
  if test -n "$pid"; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
  rm -rf "$scratch"
}
trap cleanup EXIT
unzip -q "$archive" -d "$scratch"
serve() {
  if test -n "$pid"; then kill "$pid"; wait "$pid" || true; fi
  node "$scratch/scripts/slice5-localhost.mjs" "$1" "$2" &
  pid=$!
  entry="http://127.0.0.1:$2/world.html"
  for _ in {1..20}; do
    if curl -fsS --noproxy '*' "$entry" -o /dev/null 2>/dev/null; then return; fi
    kill -0 "$pid"
    sleep 0.25
  done
  return 1
}
serve --solo 48674
node scripts/check-slice5-solo.mjs "$entry"
node scripts/check-world-tour.mjs "$entry"
serve --coop 48675
node scripts/check-slice5-stress.mjs "$entry"
serve --coop 48676
TGG_VERIFY_SLICE5=1 node scripts/check-private-coop.mjs "$entry" "$scratch/coop.png"
