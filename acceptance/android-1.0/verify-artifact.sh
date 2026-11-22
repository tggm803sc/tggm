#!/bin/sh
# Verify an acceptance-run artifact against the frozen 1.0 release candidate.
# Usage: ./verify-artifact.sh [path]
# For a later hardened build, override both values:
#   EXPECTED_SHA256=<hash> EXPECTED_SIZE=<bytes> ./verify-artifact.sh <path>

set -eu

DEFAULT_SHA256=b8caca81ba5258aa369a24cd3c5973ea8d8b9f536ea4ea8270bb85ab4b903054
DEFAULT_SIZE=1305718
DEFAULT_PATH=checkpoints/tgg-1.0-rc-2026-11-21.html

file=${1:-$DEFAULT_PATH}
expected_sha=${EXPECTED_SHA256:-$DEFAULT_SHA256}
expected_size=${EXPECTED_SIZE:-$DEFAULT_SIZE}

if [ ! -f "$file" ]; then
  printf 'FAIL: file not found: %s\n' "$file" >&2
  exit 2
fi

size=$(wc -c < "$file" | tr -d ' ')
if command -v sha256sum >/dev/null 2>&1; then
  actual_sha=$(sha256sum "$file" | awk '{print $1}')
elif command -v shasum >/dev/null 2>&1; then
  actual_sha=$(shasum -a 256 "$file" | awk '{print $1}')
else
  printf 'FAIL: no SHA-256 tool found (sha256sum or shasum)\n' >&2
  exit 2
fi

printf 'file:     %s\n' "$file"
printf 'size:     %s (expected %s)\n' "$size" "$expected_size"
printf 'sha256:   %s\n' "$actual_sha"
printf 'expected: %s\n' "$expected_sha"

if [ "$size" != "$expected_size" ]; then
  printf 'FAIL: size mismatch\n' >&2
  exit 1
fi
if [ "$actual_sha" != "$expected_sha" ]; then
  printf 'FAIL: hash mismatch\n' >&2
  exit 1
fi

printf 'PASS: artifact matches the frozen release candidate.\n'
