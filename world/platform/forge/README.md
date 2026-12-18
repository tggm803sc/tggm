# TGG FORGE

TGG's own GitHub-style source-control platform: a real Git server (Forgejo) under a
TGG-branded application layer that owns the experience, the audit trail and the
workflows.

Nothing in this directory pretends. Every claim below is covered by
`npm run forge:test`, which drives **real `git` over HTTP** against a real Forgejo
instance — clone, commit, push, branch, pull request, review, merge, tag, release,
bundle export and import.

## What runs

```
browser ──▶ TGG FORGE server (platform/forge/server.mjs)
                 │  branded API, per-user tokens, audit log, import/export
                 ▼
            engine adapter (platform/forge/engine.mjs)
                 │  the only file that knows the engine's shape
                 ▼
            Forgejo 17 (git smart-HTTP, permissions, PRs, issues, releases, Actions)
```

`git clone http://forge.tgg/<owner>/<repo>.git` is served by Forgejo, not by the
TGG UI. The UI is the product layer; the engine is the Git truth.

## Run it

```bash
# engine (one binary, sqlite, no container needed)
forgejo web --config /path/to/app.ini

# application layer
FORGE_ENGINE_URL=http://127.0.0.1:3300 \
FORGE_SERVICE_TOKEN=<admin token> \
npm run forge:serve            # http://127.0.0.1:3400
```

Sign in from the header with your FORGE username and password. The server
exchanges them once for an engine token, keeps that token in memory against an
opaque session id, and returns an HttpOnly cookie. The password is never stored
or logged, and every API call still runs with that user's own token, so FORGE
cannot exceed the engine's permissions. Scripted clients may keep using
`Authorization: Bearer <token>`.

## Verify it

```bash
FORGE_ENGINE_URL=http://127.0.0.1:3300 \
FORGE_SERVICE_TOKEN=<admin token> \
npm run forge:test
```

16 integration tests: repository creation, real clone/push, editor commits,
branches, pull request + review + merge, issues/labels/milestones/comments,
releases, declared workflows and Actions run history, anonymous push refusal,
cross-user write refusal, bundle export, bundle import, audit log, audit
authorization, and branch protection.

## Capabilities

| Area | Status |
| --- | --- |
| Git hosting (clone/push/pull/branch/tag/merge) | real, Forgejo smart HTTP |
| Source browser, file view/editor, commit history, diffs | real |
| Pull requests, reviews, merge, branch protection | real |
| Issues, labels, milestones, comments | real |
| Actions | run history + declared workflows read from the repo; needs `act_runner` to execute |
| Releases | real |
| Accounts, teams, permissions, audit | engine accounts + TGG audit log |
| Import / export / migration | `git` plumbing: mirror import and full-ref bundle export |
| Android-first UI | responsive client, bottom navigation on phones, sidebar layout on desktop |
| Sign-in | username + password -> server-side session cookie; bearer tokens still work for scripts |
| Operations | systemd units, Caddy TLS example, act_runner config, verified daily backup with retention |

## Not built yet

- Discussion threads and project boards (Forgejo has neither as a first-class
  board; milestones + labels are exposed instead).
- Teams UI (the engine API supports teams; no FORGE screen yet).
- A hosted Actions runner. Runs require a separately connected `act_runner`.
- AI developer agents. The FORGE API is the substrate they will call; no agent
  is implemented here and none is claimed.
- TLS termination, SSO and 2FA policy. Deploy behind a real TLS terminator.

See `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/OPERATIONS.md` and
`docs/ROADMAP.md`.
