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
| Fastlane | Bounded scheduling, injectable runner, allowlisted no-shell process runner, fixed executable/argv/cwd/env, bounded output, timeout/abort signaling, POSIX process-group cancellation tests, durable local TTL cache | Explicit CLI command allowlist wiring, Windows/Android process-tree cancellation validation, shared cache only if multi-host builds are required |
| Merge Intelligence | Normalized path conflicts, Git NUL-delimited parser, rename/copy/delete metadata, dependency validation, and real Git repository diff integration covering add/modify/delete/rename and rename conflicts | Broader end-to-end graph/merge scenarios; remain advisory, never auto-merge |
| Release Guard | Separation-of-duties policy, durable local checksummed store, lifecycle service, verified rollback adapter contract | Authenticated actor identity, authorization policy, concurrency-safe shared store, real deployment/rollback adapters |
| Orchestrator | Dependency-aware task selection, atomic local claim ledger, hashed task IDs, fail-closed claim validation | Shared multi-host claim backend, durable task queue, multi-agent concurrency and recovery tests |

## Latest exact-head verification

- TGG FORGE CI **run #78 (push) and run #79 (pull request)** passed on implementation head `3d0736f8f8994b316f437c7842576cc257668206`.
- All seven workspace build targets passed.
- All **165 tests passed**: Fastlane 17, Merge Intelligence 18, Orchestrator 15, Release Guard 9, Sandbox Manager 106.
- npm audit: **0 vulnerabilities**.
- Fastlane process-runner tests include real child-process execution and POSIX process-group cancellation.
- Merge Intelligence integration tests execute a real Git repository diff in CI.

## Safety boundaries

- Local file adapters are single-host tools, not distributed databases or locks.
- Actor names are audit labels until connected to authenticated identities.
- A rollback is successful only when a real deployment adapter verifies it.
- Fastlane executes only explicitly configured commands; it never invokes a shell or interpolates job input into argv.
- Merge Intelligence never merges code automatically.
- No branch is promoted or deployed by this verification command.

## Promotion checklist

- [x] Latest implementation head has successful push and pull-request CI runs (runs #78 and #79).
- [ ] Sandbox transaction journal and crash-recovery tests pass.
- [ ] Trusted command allowlist is wired into CLI and process-tree cancellation is validated on Windows/Android target hosts.
- [x] Merge Intelligence has real Git-diff integration coverage.
- [ ] Release Guard has authenticated identity, shared concurrency-safe storage, and verified deployment adapters.
- [ ] Orchestrator has shared atomic claims and durable task definitions.
- [ ] Windows and Android checks pass on supported target environments.
- [ ] Cross-package regression, security review, and release-owner approval are complete.

## Current review lane

The five systems are consolidated in the TGG FORGE reliability PR. Keep it in draft until every applicable promotion checklist item is supported by evidence. A green build/test/audit gate verifies the tested commit only; it does not close the production gates above.
