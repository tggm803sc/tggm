# TGG FORGE — operations

## 1. Whole-platform backup (engine)

```bash
node platform/forge/scripts/backup.mjs --forgejo /usr/local/bin/forgejo \
  --config /etc/tgg-forge/app.ini --out /backups/tgg-forge --keep 7
```

`dump` archives the database (users, teams, PRs, issues, releases, tokens) and
every repository under `[repository] ROOT`. The script writes a manifest with
measured bytes, sha256 and entry count, reports success only when `tar -tzf`
lists cleanly, and prunes older archives. `tgg-forge-backup.timer` runs it daily.

Re-check any archive without restoring it:

```bash
node platform/forge/scripts/backup.mjs --verify /backups/tgg-forge/<archive>.tar.gz
```

## 2. Whole-platform restore

```bash
systemctl stop tgg-forge
forgejo restore --config /srv/tgg-forge/app.ini /backups/tgg-forge-2026-12-01.zip
systemctl start tgg-forge
```

Restore into an empty data directory. Never restore over a live database.

## 3. Single-repository export (product feature)

`GET /api/repos/:owner/:repo/export` clones the repository with `--mirror` and
streams a Git bundle containing **every ref** — branches, tags, notes, PR refs.

```bash
curl -H "Authorization: Bearer $TGG_TOKEN" -o repo.bundle \
  https://forge.tgg/api/repos/tgg/world/export

git bundle verify repo.bundle        # must be run inside any git repository
git clone repo.bundle restored       # complete history, offline
```

Verified in the suite: the clone's `HEAD` equals the engine's `refs/heads/main`.

## 4. Import / migration into FORGE

`POST /api/repos/:owner/:repo/import {"clone_addr": "https://host/owner/repo.git"}`
uses Git plumbing: `git clone --mirror` the source, then `git push --mirror` into
the target repository. It works for https, ssh, `git@` and `file://` sources, so
it moves repositories from GitHub, GitLab or a bare directory without an engine
migration plugin.

The target repository must exist and be empty (`auto_init: false`).

## 5. Moving the engine itself

1. Export each repository (step 3) or `git clone --mirror` from the engine host.
2. Export metadata you care about through the engine API (issues, PRs, labels,
   milestones) — there is no metadata import in FORGE yet; keep the dump from
   step 1 as the authoritative record.
3. Stand up the replacement engine, create users/teams, push each mirror with
   `git push --mirror`.
4. Point `FORGE_ENGINE_URL` at the new engine; nothing else changes.
5. Verify: branch heads, tag lists and default branches match; open a PR; run
   `npm run forge:test` against the new engine.

## 6. Routine verification

```bash
curl -s https://forge.tgg/api/health            # engine version
FORGE_ENGINE_URL=... FORGE_SERVICE_TOKEN=... npm run forge:test
```

Sixteen integration tests, including anonymous-push refusal and cross-user write
refusal. A green run is the only evidence that Git hosting still works.

## 7. Retention

- Audit log: plain JSONL at `FORGE_AUDIT_LOG`; ship and rotate externally.
- Temporary export/import directories live under `os.tmpdir()` and are removed
  when the request finishes.
- Engine backups: daily dump + weekly off-site copy; test a restore monthly.
