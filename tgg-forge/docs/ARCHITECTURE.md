# TGG FORGE Architecture

## Monorepo layout

```
tgg-forge/
├── packages/   # Reusable subsystems
├── apps/       # CLI + dashboard
├── docs/
└── .github/workflows/
```

## Packages

- **@tgg/sandbox-manager** — real environment lifecycle: snapshots, restore, clone and drift detection with deterministic SHA-256 checksums, versioned state contracts (`STATE_VERSION`), secret exclusion by default, a durable local `DiskProvider` (versioned checksummed records, atomic per-record replacement, local process lock, restrictive permissions, symlink/path protections, secret exclusion by default) plus `InMemoryProvider` for ephemeral use. The disk adapter is local-only; no cloud/production adapter is claimed.
- **@tgg/fastlane** — CI/CD execution: job queue, parallel execution, cache, test reports.
- **@tgg/merge-intelligence** — dependency graph, impact analysis, conflict detection, merge strategy.
- **@tgg/release-guard** — release lifecycle with approvals, audit trail, separation of duties, rollback.
- **@tgg/orchestrator** — agent registry, task assignment by capability, duplicate detection, next-safe-task.

## Principles

TGG Source + TGG Projects are the canonical TGG project control plane; GitHub is the bootstrap/import and review lane. Kilo and FreeBuff work on separate branches. No fabricated results.
Every package ships tests. Build is TypeScript strict.

## Status

Phase 1 foundation and local disk persistence: implemented; exact-head workspace CI currently verifies 106 tests.

Sandbox Manager (issue #87): real implementation on `feat/tgg-forge-sandbox-manager-real` — deterministic SHA-256 checksums over a collision-safe length-prefixed encoding, versioned state contracts, in-memory provider, secret exclusion by default (snapshots, clones and drift), snapshot integrity checksums binding identity/version/metadata/content, drift that fails closed on missing live state, typed failures, 62 dedicated tests. Known limitations: the local disk adapter does not yet provide a multi-record transaction journal, encryption-at-rest, backups, or distributed/network-filesystem locking. Checksums detect accidental corruption but are not authenticated against an attacker with write access. Physical Windows/Android validation remains outstanding.