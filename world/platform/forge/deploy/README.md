# Running TGG FORGE persistently

Layout on the host:

| Path | Contents |
| --- | --- |
| `/srv/tgg-forge` | engine data: sqlite database, repositories, LFS |
| `/srv/tgg-forge/app` | this repository (the FORGE application layer) |
| `/etc/tgg-forge/app.ini` | engine configuration |
| `/etc/tgg-forge/forge.env` | `FORGE_ENGINE_URL`, `FORGE_PORT`, `FORGE_SERVICE_TOKEN` (mode `0600`) |
| `/etc/tgg-forge/act_runner.yaml` | Actions runner configuration |
| `/var/log/tgg-forge` | audit log and service output |

## 1. Install

```bash
useradd --system --home /srv/tgg-forge --shell /usr/sbin/nologin tggforge
install -d -o tggforge -g tggforge /srv/tgg-forge /var/log/tgg-forge
install -d -m 0750 -o root -g tggforge /etc/tgg-forge
install -m 0755 forgejo /usr/local/bin/forgejo            # Forgejo 17.x linux-amd64

install -m 0644 platform/forge/deploy/forgejo.service   /etc/systemd/system/
install -m 0644 platform/forge/deploy/tgg-forge.service /etc/systemd/system/
install -m 0644 platform/forge/deploy/tgg-forge-backup.service /etc/systemd/system/
install -m 0644 platform/forge/deploy/tgg-forge-backup.timer   /etc/systemd/system/

systemctl daemon-reload
systemctl enable --now forgejo tgg-forge
systemctl enable --now tgg-forge-backup.timer
```

The engine must be initialised once before the app starts: `forgejo admin user
create --admin ...` and a service token in `/etc/tgg-forge/forge.env`.

## 2. TLS

`Caddyfile` terminates TLS: `forge.tgg` -> application on 3400, `git.forge.tgg`
-> engine on 3300. Both upstreams receive `X-Forwarded-Proto: https`, which is
what makes the session cookie `Secure`. Never expose 3300 or 3400 directly.

## 3. Actions runner

`act_runner` registers against the engine with a runner token created in
Site administration -> Actions -> Runners. The token is a credential; it is
never committed. Registration command and the full config are in
`act_runner.yaml`:

```bash
act_runner register --no-interactive --instance https://git.forge.tgg \
  --token <runner-token> --name tgg-forge-1 \
  --labels ubuntu-latest:docker://node:20-bookworm
act_runner daemon --config /etc/tgg-forge/act_runner.yaml
```

Until a runner is registered the engine reports zero runners and FORGE says so
on the Actions tab instead of pretending a build ran.

## 4. Backups

`tgg-forge-backup.timer` runs daily:

```bash
node platform/forge/scripts/backup.mjs --forgejo /usr/local/bin/forgejo \
  --config /etc/tgg-forge/app.ini --out /backups/tgg-forge --keep 7
```

Each run writes `<archive>.tar.gz` plus a manifest with measured bytes, sha256
and the archive's entry count, and only reports success when `tar -tzf` lists
cleanly. Re-verify any archive with `--verify <file>`.

## 5. Upgrade

```bash
git -C /srv/tgg-forge/app pull --ff-only
systemctl restart tgg-forge       # application layer only
systemctl restart forgejo         # engine only when its binary changed
```

The application layer can be restarted on its own: it holds no repository data,
only in-memory sessions.
