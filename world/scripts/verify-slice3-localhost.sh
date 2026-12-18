#!/usr/bin/env bash
# Run from any directory in the checkout. No GitHub or production actions.
set -euo pipefail
cd "$(dirname "$0")/../.."
test "$(git branch --show-current)" = feat/slice-3-sims-mogul-empire
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Commit the Slice 3 changes before building the final artifact." >&2
  exit 1
fi
tmp="$(mktemp -d)"
server_pid=""
cleanup() {
  if [[ -n "$server_pid" ]]; then kill "$server_pid" 2>/dev/null || true; fi
  rm -rf -- "$tmp"
}
trap cleanup EXIT
sha="$(git rev-parse HEAD)"
artifact="TGG-World-Slice-3-${sha:0:12}.zip"
out="$(realpath -m "${1:-/tmp/tgg-slice3-artifacts}")"
mkdir -p "$out"
npm --prefix world test | tee "$out/unit-${sha:0:12}.log"
VITE_TGG_SLICE3_PORTABLE=1 npm --prefix world run build | tee "$out/build-${sha:0:12}.log"
python3 world/scripts/package-slice3-localhost.py world/dist "$tmp/$artifact" "$sha" > "$tmp/build.json"
python3 -m zipfile -e "$tmp/$artifact" "$tmp/extracted"
python3 "$tmp/extracted/TGG-World-Slice-3/serve.py" > "$out/server-${sha:0:12}.log" 2>&1 &
server_pid=$!
base=http://127.0.0.1:43673
for _ in {1..20}; do
  kill -0 "$server_pid"
  if curl -fsS "$base/world.html" -o /dev/null; then break; fi
  sleep .25
done
curl -fsS "$base/world.html" -o "$tmp/served.html"
cmp "$tmp/served.html" "$tmp/extracted/TGG-World-Slice-3/game/world.html"
test "$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: invalid.example:43673' "$base/world.html")" = 421
TGG_SLICE3_NEW_LIFE_ONLY=0 node world/scripts/accept-slice3.mjs "$base/world.html" | tee "$out/browser-${sha:0:12}.log"
mv "$tmp/$artifact" "$out/$artifact"
cp "$tmp/build.json" "$out/receipt-${sha:0:12}.json"
printf '%s\n' "$out/$artifact"
