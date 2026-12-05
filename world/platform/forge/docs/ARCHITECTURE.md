# TGG FORGE — architecture

## Layers

| Layer | File(s) | Owns |
| --- | --- | --- |
| Engine | Forgejo 17 (external binary) | Git objects, smart HTTP, accounts, permissions, PRs, issues, releases, Actions |
| Adapter | `platform/forge/engine.mjs` | The only code that knows engine endpoints |
| Application | `platform/forge/server.mjs` | Branded API, identity, audit, import/export, static client |
| Experience | `platform/forge/web/` | Android-first UI, source browser, editor, PRs, issues, Actions, settings |
| Operation | `docs/OPERATIONS.md` | Backup, export, restore, migration |

Repository data never passes through the application layer: `git` talks to the
engine directly. The app layer reads metadata and writes through the engine API
with the caller's own token, so an app-layer bug cannot grant permissions the
engine would refuse.

## Why Forgejo

Evaluated against the requirement "self-hosted, replaceable Git engine":

| Candidate | Verdict |
| --- | --- |
| **Forgejo 17** | Chosen. Single static binary, sqlite or Postgres, Gitea-compatible v1 API, smart HTTP, PRs/issues/releases/branch protection, Forgejo Actions, active governance, no licence fee. |
| Gitea | Same API, but the project is the upstream Forgejo forked from; Forgejo is the community-governed build we can pin and audit. |
| GitLab CE | Complete, but heavy (Rails + Redis + Sidekiq + Postgres) and its feature surface duplicates work we want to own. |
| Gogs | Too small: no reviews, no Actions, thin API. |
| Bare Git + `git-http-backend` | Honest but insufficient: PRs, permissions, audit and Actions would all have to be written before the product exists. |

The engine is pinned by version (`17.0.2+gitea-1.22.0`) and configured from
`app.ini` in the deployment, not by patching source.

## Replacing the engine

`engine.mjs` is the seam. It exposes a small vocabulary — `repo`, `contents`,
`putFile`, `commits`, `branches`, `createBranch`, `pulls`, `mergePull`,
`reviewPull`, `issues`, `createIssue`, `comments`, `labels`, `milestones`,
`releases`, `runs`, `protections`, `protect`, `createRepo` — plus `api()` for
anything the product needs before the seam grows. To move engines, implement the
same methods against the new host and point `FORGE_ENGINE_URL` at it. The server,
client, tests and audit log do not change.

What must survive a migration: Git history (clone with `--mirror`), PRs and
issues (export via API), and the audit log (ours, append-only JSONL). See
`OPERATIONS.md`.

## Request path

```
GET /api/repos/:owner/:repo/tree
  → bearer token → engine /user (cached 30 s)
  → adapter GET /api/v1/repos/:owner/:repo/contents
  → shaped JSON → audit line → response
```

Mutating routes require a resolved user (`auth: true`); the admin-only routes
require `is_admin` from the engine. The audit log records `ts, user, method,
path, status, ms` for every API call, including refusals.

## Data and state

- Git repositories: engine `[repository] ROOT` on disk.
- Metadata (users, PRs, issues, releases): engine database (sqlite by default).
- FORGE audit: `FORGE_AUDIT_LOG` JSONL, `0600`.
- No FORGE-side database. The app layer is stateless apart from the audit file
  and temporary export/import directories.

## Deployment shape

Forgejo speaks HTTP on 3300; FORGE serves the product on 3400 and proxies
metadata. In production both sit behind one TLS terminator (Caddy, nginx or a
cloud load balancer) with the engine on a private network and the product on the
public host. The engine's own UI can stay disabled for users; it is the admin
console.
