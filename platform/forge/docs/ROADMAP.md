# TGG FORGE — delivery status

Evidence for every "real" row is `npm run forge:test` (16 integration tests) plus
a manual `git` session; nothing below is marked done on the strength of a UI.

| # | Requirement | Status | What exists / what is missing |
| --- | --- | --- | --- |
| 1 | Git hosting: create, import, clone, push, pull, branch, commit, merge, tags, releases | **Real** | Forgejo smart HTTP; create via API; import and merge verified; tags via `git push --tags`; releases via API. |
| 2 | Repository dashboards, source browser, editor, history, diffs | **Real** | Repo header + branches + latest commit; tree and blob views; editor commits through the engine contents API; commit list and per-file patches. |
| 3 | Pull requests, reviews, merge conflicts, branch protection | **Mostly real** | PR create/list, review (second account), merge and branch protection are tested. Merge-conflict *resolution UI* does not exist; the engine refuses conflicting merges and the UI reports the refusal. |
| 4 | Issues, labels, milestones, discussions, project boards | **Partial** | Issues, labels, milestones and comments are real and tested. Discussions and first-class boards are not built; the board view is not claimed. |
| 5 | TGG Actions | **Partial** | Run history and declared workflows are read from the engine and shown. Execution needs a connected `act_runner`; FORGE does not ship one, and the UI says so. |
| 6 | AI developer agents (bug detection, repair, test generation, certification) | **Not built** | The API is the substrate these agents will call. No agent is implemented and none is simulated. |
| 7 | Accounts, permissions, teams, audit logs, visibility | **Real (teams UI missing)** | Username/password sign-in with a server-side session (password never stored, five-failure throttle, 12-hour expiry) replaces token pasting; engine accounts and permissions are enforced and tested (anonymous push refused, cross-user write refused under a session too); audit log is admin-only and tested; visibility honoured by the engine. Teams exist in the engine API but have no FORGE screen. |
| 8 | Android-first responsive UI, full PC support | **Real, not visually certified** | Mobile-first CSS with a bottom tab bar on phones and a sidebar layout above 860 px; every control is ≥40 px tall. Not yet screenshot-certified on a real device. |
| 9 | TGG Hub integration | **Not built** | FORGE is a standalone origin today. The hub is a generated app shell; a real entry needs the hub's registry, which this repository does not own. |
| 10 | Backup, export, restore, migration | **Real** | Engine `dump`/`restore` documented and repository bundle export/import implemented and tested end to end. |

## Platform operations delivered

Persistent deployment is written as runnable units, not prose: `deploy/forgejo.service`,
`deploy/tgg-forge.service`, `deploy/Caddyfile` (TLS, HSTS, separate git host),
`deploy/act_runner.yaml` (runner config; registration needs a token created in
the engine UI and is deliberately not automated with a stored credential) and
`deploy/tgg-forge-backup.{service,timer}` with `scripts/backup.mjs`, which
verifies the archive and records bytes and sha256 before reporting success.

FORGE stays a separate product: `platform/forge/**` imports nothing from
`src/world`, `src/graphics` or `src/forge` (the 3D asset tool), and its engine
data lives in its own directory.

## Next, in order

1. Connect an `act_runner` so Actions execute; show live logs.
2. Teams and organisation screens on top of the engine API.
3. Conflict-resolution view for pull requests (three-way diff, resolve in the editor).
4. Discussions and a board built on labels + milestones.
5. Audit hash-chaining.
6. The AI developer agents, starting with bug detection over the diff feed.
7. Hub registration once the hub exposes a product registry.
