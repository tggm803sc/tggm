#!/bin/sh
set -eu

raw="$(printf '%s' "${TGG_DEPLOY_DOMAINS:-${TGG_DEPLOY_DOMAIN:-}}" | tr '[:upper:]' '[:lower:]')"
connect_host="$(printf '%s' "${TGG_CONNECT_DOMAIN:-}" | tr -d '[:space:]' | tr '[:upper:]' '[:lower:]')"
if [ -z "$raw" ]; then
  echo "TGG_DEPLOY_DOMAINS must contain at least one public hostname" >&2
  exit 1
fi
if [ -n "$connect_host" ]; then
  case ",$raw," in *",$connect_host,"*) ;; *) echo "TGG_CONNECT_DOMAIN must also appear in TGG_DEPLOY_DOMAINS" >&2; exit 1 ;; esac
fi
config=/etc/caddy/Caddyfile
: > "$config"

email="${TGG_ACME_EMAIL:-}"
if [ -n "$email" ]; then
  case "$email" in *[!A-Za-z0-9@._+-]*) echo "Invalid TGG_ACME_EMAIL characters" >&2; exit 1 ;; esac
  {
    printf "{\n"
    printf "  email %s\n" "$email"
    printf "}\n\n"
  } >> "$config"
fi

old_ifs="$IFS"
set -f
IFS=','
set -- $raw
IFS="$old_ifs"
set +f
count=0
for candidate in "$@"; do
  host="$(printf '%s' "$candidate" | tr -d '[:space:]' | tr '[:upper:]' '[:lower:]')"
  if ! printf '%s' "$host" | grep -Eq '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'; then
    echo "Invalid TGG Edge hostname: $host" >&2
    exit 1
  fi
  upstream="tgg-deploy:8788"
  if [ -n "$connect_host" ] && [ "$host" = "$connect_host" ]; then upstream="tgg-connect:10050"; fi
  {
    printf "%s {\n" "$host"
    printf "  encode zstd gzip\n"
    printf "  header {\n"
    printf "    Strict-Transport-Security \"max-age=31536000; includeSubDomains\"\n"
    printf "    X-Content-Type-Options \"nosniff\"\n"
    printf "    Referrer-Policy \"strict-origin-when-cross-origin\"\n"
    printf "    -Server\n"
    printf "  }\n"
    printf "  reverse_proxy %s\n" "$upstream"
    printf "}\n\n"
  } >> "$config"
  count=$((count + 1))
done

if [ "$count" -eq 0 ]; then
  echo "No valid TGG Edge hostnames were configured" >&2
  exit 1
fi

if [ "${TGG_EDGE_PRINT_CONFIG:-0}" = "1" ]; then cat "$config"; exit 0; fi

if [ "${TGG_EDGE_PRINT_CONFIG:-0}" = "1" ]; then cat "$config"; exit 0; fi

if [ "${TGG_EDGE_VALIDATE_ONLY:-0}" = "1" ]; then
  exec caddy validate --config "$config" --adapter caddyfile
fi
exec caddy run --config "$config" --adapter caddyfile
; then
    echo "Invalid TGG CONNECT hostname: $connect_host" >&2
    exit 1
  fi
  case ",$raw," in *",$connect_host,"*) ;; *) echo "TGG_CONNECT_DOMAIN must also appear in TGG_DEPLOY_DOMAINS" >&2; exit 1 ;; esac
fi

config=/etc/caddy/Caddyfile
: > "$config"

email="${TGG_ACME_EMAIL:-}"
if [ -n "$email" ]; then
  case "$email" in *[!A-Za-z0-9@._+-]*) echo "Invalid TGG_ACME_EMAIL characters" >&2; exit 1 ;; esac
  {
    printf "{\n"
    printf "  email %s\n" "$email"
    printf "}\n\n"
  } >> "$config"
fi

old_ifs="$IFS"
set -f
IFS=','
set -- $raw
IFS="$old_ifs"
set +f
count=0
for candidate in "$@"; do
  host="$(printf '%s' "$candidate" | tr -d '[:space:]' | tr '[:upper:]' '[:lower:]')"
  if ! printf '%s' "$host" | grep -Eq '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'; then
    echo "Invalid TGG Edge hostname: $host" >&2
    exit 1
  fi
  upstream="tgg-deploy:8788"
  if [ -n "$connect_host" ] && [ "$host" = "$connect_host" ]; then upstream="tgg-connect:10050"; fi
  {
    printf "%s {\n" "$host"
    printf "  encode zstd gzip\n"
    printf "  header {\n"
    printf "    Strict-Transport-Security \"max-age=31536000; includeSubDomains\"\n"
    printf "    X-Content-Type-Options \"nosniff\"\n"
    printf "    Referrer-Policy \"strict-origin-when-cross-origin\"\n"
    printf "    -Server\n"
    printf "  }\n"
    printf "  reverse_proxy %s\n" "$upstream"
    printf "}\n\n"
  } >> "$config"
  count=$((count + 1))
done

if [ "$count" -eq 0 ]; then
  echo "No valid TGG Edge hostnames were configured" >&2
  exit 1
fi

if [ "${TGG_EDGE_VALIDATE_ONLY:-0}" = "1" ]; then
  exec caddy validate --config "$config" --adapter caddyfile
fi
exec caddy run --config "$config" --adapter caddyfile
