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

- **@tgg/sandbox-manager** — environment lifecycle, snapshots, restore, clone and drift detection with deterministic SHA-256 checksums, versioned state contracts, secret exclusion by default, a durable local `DiskProvider` (versioned checksummed records, atomic per-record replacement, process lock, restrictive permissions, symlink/path protections, and fail-closed detection of abandoned temporary writes) plus `InMemoryProvider`. Local-only: no cloud adapter or multi-host lock is claimed. Multi-record manager operations do not yet have a transaction journal or automatic crash replay; a crash between record writes can leave partial state requiring operator inspection. Checksums detect accidental corruption but are not authenticated against an attacker with write access. Encryption-at-rest, backup automation, and physical Windows/Android validation remain outstanding.
- **@tgg/fastlane** — job queue, bounded parallel scheduling, injected trusted-runner contract, per-job timeout/AbortSignal signaling, and test reports. Without a runner, execution fails closed rather than reporting simulated success. A runner that ignores cancellation can continue in the background after timeout. Cache reads/writes require an adapter; the local `FileCacheAdapter` provides hashed keys, TTL expiry, atomic file replacement, and private permissions, but is not a shared multi-host cache. The workspace toolchain is pinned to Vitest 4.1.12 and Vite 6.4.5; verify the exact branch-head audit in CI.
- **@tgg/merge-intelligence** — dependency graph, impact analysis and advisory merge recommendations. Same-path conflict detection normalizes Git path separators and preserves multiple overlaps. `parseGitNameStatus` converts NUL-delimited `git diff --name-status` output (including both source/destination paths for rename and copy records) into operation metadata; rename and delete-versus-modify conflicts are then detected. An integration test creates a temporary Git repository and validates add/modify/delete/rename parsing from real staged Git diff output, including paths containing spaces and rename-conflict detection. Legacy path-only changes are conservatively treated as content overlaps. Dependency validation rejects unknown nodes, duplicate IDs, and cycles before recommending a merge. It never auto-merges; Git diff metadata quality still determines rename classification.
- **@tgg/release-guard** — release lifecycle, approval policy and audit trail. Creator self-approval is prohibited, including admin role. `rollbackWithVerification` requires an injected adapter to perform and verify the actual rollback before success is recorded; the legacy rollback API is bookkeeping-only. `FileReleaseStore` persists checksummed release records locally using atomic per-record replacement, and `ReleaseGuardService` persists lifecycle transitions. This is not a transactional multi-host database: concurrent read-modify-write transitions are not coordinated. Actor strings are audit labels, not authenticated identities; production identity, authorization, shared durable storage, and deployment adapters remain integration requirements.
- **@tgg/orchestrator** — capability matching, duplicate detection, dependency-aware next-safe-task selection, and `claimNextSafeTask`. Exclusive task claiming is delegated to an injected `TaskClaimStore` that must implement an atomic claim (for example, database compare-and-set or a unique constraint). `FileTaskClaimStore` provides an atomic local single-host claim ledger (exclusive file creation, hashed task IDs, and fail-closed validation). It is not a shared multi-host backend; the CLI can use it for durable local claims, but task definitions/queue state are not persisted by this adapter.

## Principles

TGG Source + TGG Projects are the canonical TGG project control plane; GitHub is the bootstrap/import and review lane. Kilo and FreeBuff work on separate branches. No fabricated results. Keep TGG World Unreal separate from browser-based TGG Graphics Studio.

Every package ships tests. TypeScript strict mode is used. Run `npm ci && npm run verify` from `tgg-forge/` for the single consolidated build, test, and blocking high-severity dependency-audit gate. See [RELEASE_READINESS.md](./RELEASE_READINESS.md) for the single promotion checklist.

## Status

Phase 1 foundation and local persistence adapters are implemented. CI evidence is commit-specific: check TGG FORGE CI against the exact branch head before treating a change set as verified. A successful earlier commit does not certify later commits.

### Outstanding production gates

1. Add a recoverable multi-record Sandbox Manager transaction journal and crash-recovery tests.
2. Integrate a trusted Fastlane process runner with enforced process-tree cancellation; supply shared cache only if multi-host builds require it.
3. Add authenticated identity/authorization and concurrency-safe shared Release Guard storage; integrate real deployment and rollback adapters.
4. Supply a concrete shared atomic task-claim backend and multi-agent concurrency tests.
5. Complete exact-head consolidated CI, Windows/Android validation, and cross-package integration/regression/security certification.

CLI release create/approve/list commands use the durable local Release Guard service. CLI task assignment uses the local atomic claim ledger. CLI job execution remains intentionally unavailable until an authorized trusted runner is injected; it fails closed rather than simulating success. The `--memory` option applies to Sandbox Manager only; Release Guard and task claims remain under `TGG_FORGE_HOME`.

No automatic merge, deployment, or production-readiness claim is made.
