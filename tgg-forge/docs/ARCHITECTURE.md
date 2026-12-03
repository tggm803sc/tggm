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

- **@tgg/sandbox-manager** — real environment lifecycle: snapshots, restore, clone and drift detection with deterministic SHA-256 checksums, versioned state contracts (`STATE_VERSION`), secret exclusion by default, a durable local `DiskProvider` (versioned checksummed records, atomic per-record replacement, local process lock, restrictive permissions, symlink/path protections, and fail-closed detection of abandoned temporary writes) plus `InMemoryProvider` for ephemeral use. The disk adapter is local-only; no cloud/production adapter is claimed.
- **@tgg/fastlane** — job queue, bounded parallel scheduling, per-job timeout/abort signaling, and test reports. A trusted runner must be injected; without one, execution fails closed. Cache reads/writes require an adapter; a durable local `FileCacheAdapter` ships with hashed keys, TTL expiry, atomic writes and private permissions. It is local-only, not a shared cache. The workspace test toolchain is pinned to patched Vitest 4.1.12 and Vite 6.4.5. Timed-out runners that ignore AbortSignal may continue executing in the background, so production runners must honor cancellation.
- **@tgg/merge-intelligence** — dependency graph, impact analysis and advisory merge recommendations. Same-path conflict detection normalizes Git path separators and reports every overlapping change. Dependency validation rejects unknown nodes, duplicate IDs, and cycles before recommending a merge. Explicit Git operation metadata detects rename and delete-modify conflicts; legacy path-only changes remain conservatively classified as content overlaps. Never auto-merges.
- **@tgg/release-guard** — in-memory release lifecycle and audit trail. Creator self-approval is prohibited, including admin role. The legacy rollback function remains state-recording only; the new `rollbackWithVerification` requires an injected adapter to perform and verify the actual rollback before success is recorded. Releases are not yet persisted and approver identities are not authenticated here.
- **@tgg/orchestrator** — capability matching, duplicate detection and next-safe-task selection. Dependency-aware selection permits work only when all prerequisite IDs are marked complete. `claimNextSafeTask` delegates exclusive claiming to an injected atomic claim store; no concrete shared backend ships yet, so the default in-memory workflow is not a distributed multi-agent scheduler.

## Principles

TGG Source + TGG Projects are the canonical TGG project control plane; GitHub is the bootstrap/import and review lane. Kilo and FreeBuff work on separate branches. No fabricated results.
Every package ships tests. Build is TypeScript strict.

## Status

Phase 1 foundation and local disk persistence: implemented. The dependency audit after the Vitest 4.1.12 / Vite 6.4.5 upgrade reports zero vulnerabilities. CI evidence is commit-specific; check the TGG FORGE CI run for the exact branch head before treating a change set as verified.

Sandbox Manager (issue #87): real implementation on `feat/tgg-forge-sandbox-manager-real` — deterministic SHA-256 checksums over a collision-safe length-prefixed encoding, versioned state contracts, in-memory provider, secret exclusion by default (snapshots, clones and drift), snapshot integrity checksums binding identity/version/metadata/content, drift that fails closed on missing live state, typed failures, 62 dedicated tests. Known limitations: the local disk adapter does not yet provide a multi-record transaction journal, encryption-at-rest, backups, or distributed/network-filesystem locking. A process crash between manager-level writes may leave partial state; abandoned temporary record files now cause fail-closed startup/operation and require operator inspection, but no automated journal replay exists. Checksums detect accidental corruption but are not authenticated against an attacker with write access. Physical Windows/Android validation remains outstanding.