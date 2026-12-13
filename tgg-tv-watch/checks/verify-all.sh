#!/usr/bin/env bash
# Verification only. Does not publish, merge, or contact The-Studio.
set -euo pipefail
world="$(cd "${1:?Pass the browser game directory with installed Playwright}" && pwd)"
root="$(cd "$(dirname "$0")/.." && pwd)"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
cp -R "$root/dist" "$root/checks" "$stage/"
cd "$stage"
mkdir -p dist/clips
# A deterministic color clip verifies the delivery pipeline, not game content.
for item in 'e482dd2:0x223662' 'abcdef0:0x62431e'; do
  id=${item%%:*}; color=${item#*:}
  ffmpeg -hide_banner -loglevel error -y -f lavfi -i "color=c=$color:s=640x360:r=24:d=2" \
    -an -c:v libx264 -profile:v baseline -pix_fmt yuv420p -movflags +faststart "dist/clips/$id.mp4"
  ffmpeg -hide_banner -loglevel error -y -i "dist/clips/$id.mp4" -an -c:v libvpx -pix_fmt yuv420p "dist/clips/$id.webm"
done
checksum="$(sha256sum dist/clips/e482dd2.mp4 | cut -d' ' -f1)"
alternate="$(sha256sum dist/clips/e482dd2.webm | cut -d' ' -f1)"
printf '{"id":"e482dd2","clip":"clips/e482dd2.mp4","ready":true,"updatedAt":"2026-12-13T20:00:00Z","sha256":"%s","alternate":"clips/e482dd2.webm","alternateSha256":"%s"}\n' "$checksum" "$alternate" > dist/watch.json
node checks/watch.mjs
node checks/verify-clip.mjs
node checks/browser.mjs "$world"
