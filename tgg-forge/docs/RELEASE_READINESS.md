# TGG FORGE Consolidated Release Readiness

This is the single release-readiness index for the five TGG FORGE workstreams. It describes the current implementation and the evidence required to promote it. It is not a production certification.

## One command

From the `tgg-forge/` directory:

```sh
npm ci
npm run verify
```

`npm run verify` runs all workspace TypeScript builds, all workspace tests, and a blocking high-severity dependency audit. CI invokes this same command so local and hosted verification use the same gate.

## Workstream status

| System | Implemented foundation | Remaining promotion gate |
|---|---|---|
| Sandbox Manager | Durable local checksummed records, atomic per-record writes, process lock, path/symlink checks, secret filtering, snapshots/restore/clone/drift | Multi-record transaction journal, crash replay/fault injection, backup/encryption strategy, Windows/Android validation |
| Fastlane | Bounded queue execution, injected runner contract, timeout/abort signal, failed-job reporting, durable local TTL cache | Trusted process-tree runner integrated with CLI, cancellation proof on supported OSes, shared cache only if multi-host builds are required |
| Merge Intelligence | Normalized path conflicts, Git NUL-delimited parser, rename/copy/delete metadata, dependency validation, and real Git repository diff integration covering add/modify/delete/rename and rename conflicts | Broader end-to-end graph/merge scenarios; remain advisory, never auto-merge |
| Release Guard | Separation-of-duties policy, durable local checksummed store, lifecycle service, verified rollback adapter contract | Authenticated actor identity, authorization policy, concurrency-safe shared store, real deployment/rollback adapters |
| Orchestrator | Dependency-aware task selection, atomic local claim ledger, hashed task IDs, fail-closed claim validation | Shared multi-host claim backend, durable task queue, multi-agent concurrency and recovery tests |

## Latest exact-head verification

- TGG FORGE CI run **#67** passed on exact PR head `722916586e7a328cb41c420237c9dc9a2a1ab15f`.
- All seven workspace build targets passed.
- All **160 tests passed**: Fastlane 12, Merge Intelligence 18, Orchestrator 15, Release Guard 9, Sandbox Manager 106.
- npm audit: **0 vulnerabilities**.
- The Merge Intelligence integration test executed a real Git repository diff in CI.

## Safety boundaries

- Local file adapters are single-host tools, not distributed databases or locks.
- Actor names are audit labels until connected to authenticated identities.
- A rollback is successful only when a real deployment adapter verifies it.
- Fastlane does not run arbitrary shell commands; without an explicitly trusted runner, it fails closed.
- Merge Intelligence never merges code automatically.
- No branch is promoted or deployed by this verification command.

## Promotion checklist

- [x] Latest PR head has a successful consolidated CI run (run #67, exact head above).
- [ ] Sandbox transaction journal and crash-recovery tests pass.
- [ ] Trusted Fastlane runner and process-tree cancellation are integrated and tested.
- [x] Merge Intelligence has real Git-diff integration coverage.
- [ ] Release Guard has authenticated identity, shared concurrency-safe storage, and verified deployment adapters.
- [ ] Orchestrator has shared atomic claims and durable task definitions.
- [ ] Windows and Android checks pass on supported target environments.
- [ ] Cross-package regression, security review, and release-owner approval are complete.

## Current review lane

The five systems are consolidated in the TGG FORGE reliability PR. Keep it in draft until every applicable promotion checklist item is supported by evidence. A green build/test/audit gate verifies the tested commit only; it does not close the production gates above.
