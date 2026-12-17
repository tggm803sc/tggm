#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
out="${1:-artifacts/slice5/tgg-world-slice5-localhost.zip}"
mkdir -p "$(dirname "$out")"
out="$(realpath -m "$out")"
test ! -e "$out"
test -s dist/world.html
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
mkdir -p "$dir/scripts" "$dir/server/lib" "$dir/src/world/game" "$dir/notices"
cp -R dist "$dir/dist"
cp scripts/slice5-localhost.mjs "$dir/scripts/"
cp scripts/slice5-launchers/* "$dir/"
cp server/lib/coop-rooms.mjs "$dir/server/lib/"
cp src/world/game/coop-profile.mjs "$dir/src/world/game/"
cp node_modules/three/LICENSE "$dir/notices/three-LICENSE.txt"
cp src/world/assets/characters/LICENSE.md "$dir/notices/CHARACTERS.md"
cp src/world/assets/characters/identity/LICENSE.txt "$dir/notices/CASUAL-MAN-LICENSE.txt"
cp docs/SLICE-5-LOCALHOST.md "$dir/START-HERE.md"
cp ../LICENSE "$dir/LICENSE" 2>/dev/null || true
git rev-parse HEAD > "$dir/BUILD-COMMIT.txt"
(cd "$dir" && zip -qr "$out" .)
(cd "$(dirname "$out")" && sha256sum "$(basename "$out")") > "$out.sha256"
