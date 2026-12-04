# TGG FORGE

**Build faster. Refresh instantly. Deploy safely.**

The unified TGG development, sandbox management, CI/CD, release automation and AI engineering platform.

## Packages

| Package | Purpose | Status |
|---|---|---|
| `@tgg/sandbox-manager` | Snapshots, restore, clone, drift detection, durable local disk provider | Implemented + tested |
| `@tgg/fastlane` | Parallel CI jobs, caching, test reports | Implemented + tested |
| `@tgg/merge-intelligence` | Dependency graphs, conflict detection, merge strategy | Implemented + tested |
| `@tgg/release-guard` | Approvals, audit trail, verified rollback, separation of duties | Implemented + tested |
| `@tgg/orchestrator` | Agent coordination, duplicate detection, next-safe-task | Implemented + tested |

## Apps

| App | Purpose |
|---|---|
| `@tgg/cli` | Command-line interface |
| `@tgg/dashboard` | Headless HTML dashboard renderer (real state, no mock data) |

## Design principles

1. TGG Source + TGG Projects are the canonical TGG project control plane; GitHub is the bootstrap/import and review lane.
2. Agent separation — Kilo (engineering) and FreeBuff (build/verification) work on separate branches/components.
3. Preserve working systems.
4. Explicit approval for destructive refreshes and production deploys.
5. Separation of duties — a release creator cannot approve their own release.
6. Real functionality, no mockups or fabricated results.
7. Test coverage on every package.

## Development

```bash
npm install
npm run build
npm run test
```

## Sandbox storage

The CLI stores sandbox environments, live state, and snapshots under `~/.tgg-forge` by default. Set `TGG_FORGE_HOME` to choose another local directory. Secret-pattern files are excluded from persistent live state by default; enabling `DiskProvider` secret persistence is an explicit opt-in. Use `tgg-forge ... --memory` for process-only storage. Disk checksums detect accidental corruption, not malicious changes by an actor who can rewrite the storage directory. The local adapter does not provide encryption-at-rest, backups, cloud replication, or multi-host locking.

## License

TGG proprietary — all rights reserved.