#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
command -v pkg >/dev/null 2>&1 || { echo "Run this script inside Termux." >&2; exit 1; }
for tool in node git; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "Installing required Termux package: $tool"
    pkg install -y "$tool"
  }
done
node --version
git --version
cd "$ROOT"
node scripts/tgg-platform-start.mjs "$@"
