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

- **@tgg/sandbox-manager** — environment lifecycle: snapshot, restore, clone, drift detection.
- **@tgg/fastlane** — CI/CD execution: job queue, parallel execution, cache, test reports.
- **@tgg/merge-intelligence** — dependency graph, impact analysis, conflict detection, merge strategy.
- **@tgg/release-guard** — release lifecycle with approvals, audit trail, separation of duties, rollback.
- **@tgg/orchestrator** — agent registry, task assignment by capability, duplicate detection, next-safe-task.

## Principles

GitHub is the source of truth. Kilo and FreeBuff work on separate branches. No fabricated results.
Every package ships tests. Build is TypeScript strict.

## Status

Phase 1 foundation: complete (5 packages, 2 apps, 29 tests).