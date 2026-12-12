#!/usr/bin/env bash
set -euo pipefail

usage() {
  printf 'Usage: bash %s [--check] [--identity FILE] [--batch] WINDOWS_USER TAILNET_HOST\n' "${0##*/}" >&2
  exit 2
}

check=false
batch=false
identity_set=false
key="$HOME/.ssh/tgg_studio"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --check) check=true; shift ;;
    --batch) batch=true; shift ;;
    --identity)
      if $identity_set || [[ $# -lt 2 || -z $2 || $2 == -* ]]; then usage; fi
      key="$2"
      identity_set=true
      shift 2
      ;;
    --) shift; break ;;
    -*) usage ;;
    *) break ;;
  esac
done

if [[ $# != 2 || ! $1 =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ || ! $2 =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]]; then
  usage
fi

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

if $batch; then ssh_options+=(-o BatchMode=yes); fi

if $check; then
  exec ssh "${ssh_options[@]}" -- "$destination" whoami
fi

# Leave the studio's Ollama listener on loopback.
exec ssh "${ssh_options[@]}" -N -o ExitOnForwardFailure=yes \
  -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
  -L 127.0.0.1:11435:127.0.0.1:11434 -- "$destination"
