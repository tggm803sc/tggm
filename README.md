# TGG FORGE

**Build faster. Refresh instantly. Deploy safely.**

The unified TGG development, sandbox management, CI/CD, release automation and AI engineering platform.

## Packages

| Package | Purpose | Status |
|---|---|---|
| `@tgg/sandbox-manager` | Snapshots, restore, clone, drift detection | Implemented + tested |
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

1. GitHub is the source of truth.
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

## License

TGG proprietary — all rights reserved.