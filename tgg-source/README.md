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

## Recover a standalone workspace

Run the intake from a trusted machine with both Git checkouts available. Use the
root of each checkout and pin the canonical commit to a full SHA taken from
the official repository. For example, compare a standalone game workspace with
the official World tree:

```sh
node tgg-source/recovery-intake.mjs \
  --source /work/recovered-world \
  --canonical /work/tggm \
  --canonical-commit 18821400d25b8d8481202248c8955673fcf89aa1 \
  --canonical-path world
```

Use `--source-path` when the recovered project is inside a larger repository.
The JSON report records the source ref and commit, the pinned baseline, and the
tracked paths under each tree. `ALREADY_PRESENT` requires an exact tree match.
For `REVIEW_REQUIRED`, review the source-only and modified paths in an isolated
worktree before preparing a PR. Preserve canonical-only paths unless their
removal is explicitly approved. Intake reads repository metadata and creates
no branches, commits, or files. Exit code 2 reports a blocked intake. Dirty
workspaces, empty source trees, unknown canonical targets and submodules in
scope require review before proceeding. Use a trusted unfiltered checkout when
Git content filters are configured.

The connected-city integration landed in [#300](https://github.com/tggm803sc/tggm/pull/300),
the Chester–I-77 handoff in [#317](https://github.com/tggm803sc/tggm/pull/317),
and the interstate return fixes in [#323](https://github.com/tggm803sc/tggm/pull/323).
Use those merged revisions to establish road-work provenance before reviewing
further recovery changes.
