# TGG Source

TGG Source is the TGG-owned source-control service and primary TGG code-host direction.

## Current foundation
- Git-backed repositories, clone/fetch and token-authenticated push (smart HTTP)
- branches, commits, history, trees/files, multi-file commits and compare/diff
- code search, tags/releases, issues and pull requests
- merge operations, repository policies and check-run receipts
- repository bundles, export/restore and automatic TGG Projects checkpoints
- health endpoint, OpenAPI contract and web dashboard

Default port: `10030`; default data root: `/data/tgg-source`.

## Start with the coordinated TGG platform

From the TGG monorepo:
`npm run tgg:platform:start`

The one-shot launcher starts TGG Source, TGG Projects and TGG Native Deploy on loopback, builds TGG OS/Hub and the browser TGG World release, and runs live certification. Android Termux and Windows PowerShell wrappers are in `deployment/`.

## Security boundary

The coordinated launcher binds the REST API to `127.0.0.1` and creates a local Git-push token stored privately under the TGG platform data directory. Do not expose the REST API on a public interface yet: full user/account authorization, teams and permission-scoped REST access are not complete. For public use, keep the service private behind an authenticated TGG gateway.

TGG Source is the TGG-owned replacement path for the GitHub product experience. Remaining parity work includes account and team management, inline review, webhooks, workflows, packages/artifacts, notifications and repository-level audit policy.
