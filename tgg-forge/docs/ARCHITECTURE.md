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
- **@tgg/fastlane** — job queue, bounded parallel scheduling and test reports. A trusted runner must be injected; without one, execution fails closed. The current cache functions remain placeholders and are not a working cache.
- **@tgg/merge-intelligence** — dependency graph, impact analysis and advisory merge recommendations. Same-path conflict detection normalizes Git path separators and reports every overlapping change; rename/delete-modify inference and graph validation remain outstanding. Never auto-merges.
- **@tgg/release-guard** — in-memory release lifecycle and audit trail. Creator self-approval is prohibited, including admin role. Rollback is currently a state-recording operation only; no deployment or rollback adapter is executed or verified, and approval identities are not authenticated here.
- **@tgg/orchestrator** — capability matching, duplicate detection and next-safe-task selection. Dependency-aware selection now permits work only when all prerequisite IDs are marked complete. Coordination is in-memory and has no atomic shared claim, so it is not a distributed multi-agent scheduler.

## Principles

TGG Source + TGG Projects are the canonical TGG project control plane; GitHub is the bootstrap/import and review lane. Kilo and FreeBuff work on separate branches. No fabricated results.
Every package ships tests. Build is TypeScript strict.

## Status

Phase 1 foundation and local disk persistence: implemented; exact-head workspace CI currently verifies 106 tests.

Sandbox Manager (issue #87): real implementation on `feat/tgg-forge-sandbox-manager-real` — deterministic SHA-256 checksums over a collision-safe length-prefixed encoding, versioned state contracts, in-memory provider, secret exclusion by default (snapshots, clones and drift), snapshot integrity checksums binding identity/version/metadata/content, drift that fails closed on missing live state, typed failures, 62 dedicated tests. Known limitations: the local disk adapter does not yet provide a multi-record transaction journal, encryption-at-rest, backups, or distributed/network-filesystem locking. A process crash between manager-level writes may leave partial state; operator recovery is manual. Checksums detect accidental corruption but are not authenticated against an attacker with write access. Physical Windows/Android validation remains outstanding.