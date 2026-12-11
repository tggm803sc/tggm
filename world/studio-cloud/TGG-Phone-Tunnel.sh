#!/usr/bin/env bash
set -euo pipefail

check=false
if [[ ${1:-} == --check ]]; then
  check=true
  shift
fi

if [[ $# != 2 || ! $1 =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ || ! $2 =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]]; then
  printf 'Usage: bash %s [--check] WINDOWS_USER TAILNET_HOST\n' "${0##*/}" >&2
  exit 2
fi

key=~/.ssh/tgg_studio
if [[ ! -f $key ]]; then
  printf 'Run the phone key setup first. Expected %s\n' "$key" >&2
  exit 1
fi

destination="$1@$2"
ssh_options=(
  -F /dev/null -T -i "$key"
  -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes
  -o PreferredAuthentications=publickey -o ForwardAgent=no
  -o ConnectTimeout=10
)

if $check; then
  exec ssh "${ssh_options[@]}" -- "$destination" whoami
fi

# Leave the studio's Ollama listener on loopback.
exec ssh "${ssh_options[@]}" -N -o ExitOnForwardFailure=yes \
  -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
  -L 127.0.0.1:11435:127.0.0.1:11434 -- "$destination"
