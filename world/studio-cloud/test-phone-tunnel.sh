#!/usr/bin/env bash
set -euo pipefail
script="$(cd -- "$(dirname -- "$0")" && pwd)/TGG-Phone-Tunnel.sh"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
export HOME="$tmp/home" TGG_SSH_ARGS="$tmp/arguments"
export PATH="$tmp/bin:$PATH"
mkdir -p "$HOME/.ssh" "$tmp/bin"
touch "$HOME/.ssh/tgg_studio" "$HOME/.ssh/alternate identity"
cat > "$tmp/bin/ssh" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$@" > "$TGG_SSH_ARGS"
MOCK
chmod +x "$tmp/bin/ssh"

bash -n "$script"
bash "$script" --check studio host.example
grep -Fxq "$HOME/.ssh/tgg_studio" "$TGG_SSH_ARGS"
grep -Fxq StrictHostKeyChecking=yes "$TGG_SSH_ARGS"
grep -Fxq ForwardAgent=no "$TGG_SSH_ARGS"
[[ "$(tail -n 2 "$TGG_SSH_ARGS")" == $'studio@host.example\nwhoami' ]]
if grep -Fxq BatchMode=yes "$TGG_SSH_ARGS"; then exit 1; fi

bash "$script" --identity "$HOME/.ssh/alternate identity" --batch --check studio host.example
grep -Fxq "$HOME/.ssh/alternate identity" "$TGG_SSH_ARGS"
grep -Fxq BatchMode=yes "$TGG_SSH_ARGS"
[[ "$(tail -n 2 "$TGG_SSH_ARGS")" == $'studio@host.example\nwhoami' ]]

bash "$script" --identity "$HOME/.ssh/alternate identity" --batch studio host.example
grep -Fxq '127.0.0.1:11435:127.0.0.1:11434' "$TGG_SSH_ARGS"
grep -Fxq ExitOnForwardFailure=yes "$TGG_SSH_ARGS"
grep -Fxq -- -N "$TGG_SSH_ARGS"
if grep -Fxq whoami "$TGG_SSH_ARGS"; then exit 1; fi

expect_failure() {
  local expected="$1" actual=0
  shift
  rm -f "$TGG_SSH_ARGS"
  bash "$script" "$@" > "$tmp/stdout" 2> "$tmp/stderr" || actual="$?"
  [[ "$actual" == "$expected" && ! -e "$TGG_SSH_ARGS" ]]
}
expect_failure 2 --identity
expect_failure 2 --identity --batch studio host.example
expect_failure 2 --identity "$HOME/.ssh/tgg_studio" --identity "$HOME/.ssh/alternate identity" studio host.example
expect_failure 2 studio 'bad host'
expect_failure 1 --identity "$HOME/.ssh/missing" studio host.example
echo 'PASS: legacy and explicit identity, batch mode, strict SSH, loopback forwarding, and argument rejection'
