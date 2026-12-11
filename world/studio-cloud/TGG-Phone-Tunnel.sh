#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 || ! $1 =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ || ! $2 =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]]; then
  printf 'Usage: bash %s WINDOWS_USER TAILNET_HOST\n' "${0##*/}" >&2
  exit 2
fi

key=~/.ssh/tgg_studio
if [[ ! -f $key ]]; then
  printf 'Run the phone key setup first. Expected %s\n' "$key" >&2
  exit 1
fi

# Leave the studio's Ollama listener on loopback and require a pinned SSH host key.
exec ssh -N -T -i "$key" -o IdentitiesOnly=yes \
  -o StrictHostKeyChecking=yes -o PreferredAuthentications=publickey \
  -o ExitOnForwardFailure=yes -o ConnectTimeout=10 \
  -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
  -L 127.0.0.1:11435:127.0.0.1:11434 -- "$1@$2"
