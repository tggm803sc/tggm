# TGG FORGE Consolidated Release Readiness

This is the canonical readiness index for the FORGE workspace now integrated under `tgg-forge/` on `main`. It records implementation evidence separately from production promotion. It is **not** a production certification.

## Canonical source and verification

- Canonical workspace: `tgg-forge/` on repository `tggm803sc/tggm`, branch `main`.
- Integration: PR #198, merge commit `bb88b2cf57224f9b4982adfdaf011685ffa90b19`.
- Verified CI: TGG FORGE CI run #47562821144 completed successfully. Both the Linux consolidated build/test/security gate and Windows Fastlane process-tree gate passed.
- The old pre-transplant feature branches are historical inputs, not release branches. Do not merge them wholesale into main. Issues #90 and #101 were closed as implementation tasks superseded by the canonical workspace; this does not close the production gates below.

Run the workspace's documented verification command from `tgg-forge/`:

```sh
npm ci
npm run verify
```

CI is the authoritative evidence for the exact commit it tested. A local run should use the lockfile and the same command.

## Workstream status

| System | Implemented foundation | Remaining promotion gate |
|---|---|---|
| Sandbox Manager | Durable local checksummed records, atomic writes, process lock, path/symlink protections, secret filtering, snapshots/restore/clone/drift, checksummed transaction journal, startup recovery/replay, journaled manager mutations, Windows-safe directory durability | Broader crash-stage fault injection, backup/encryption strategy, Android validation |
| Fastlane | Bounded scheduling, injectable runner, trusted allowlisted no-shell execution, fixed executable/argv/cwd/env, bounded output, timeout/abort, process-tree cancellation, durable local TTL cache, CLI trusted-config wiring, Windows-safe cache durability | Android target-host process-tree validation; shared cache only if multi-host builds are required |
| Merge Intelligence | Normalized path conflicts, rejects absolute paths, validates Git similarity, NUL-delimited Git parser, rename/copy/delete metadata, dependency validation, real Git diff integration | Broader end-to-end graph/merge scenarios; remain advisory and never auto-merge |
| Release Guard | Separation-of-duties policy, durable local checksummed store, serialized single-host lifecycle transitions, authenticated-service boundary, verified rollback adapter contract | Configure real OIDC identity and authorization; provision shared multi-host store; connect real deployment/rollback adapters |
| Orchestrator | Dependency-aware task selection, atomic local claim ledger, hashed task IDs, fail-closed claim validation, durable checksummed definitions, serialized single-host updates, PostgreSQL unique-constraint claim adapter with expiring leases and owner-checked renew/release, migration | Provision/connect shared database, apply migration, complete multi-agent production validation |

The workspace contains seven build targets across the five systems. The merged CI evidence includes the consolidated Linux build/test/security gate and Windows-specific process-tree/storage checks. Refer to the exact run linked from the merge commit for the authoritative job-level results; older branch run numbers below are historical evidence only.

## Safety boundaries

- Local file adapters are single-host tools, not distributed databases or locks.
- Actor names remain audit labels until connected to authenticated identities.
- A rollback is successful only when a real deployment adapter verifies it.
- Fastlane executes only explicitly configured commands; it does not invoke a shell or interpolate job input into argv.
- Merge Intelligence is advisory and never merges code automatically.
- PostgreSQL adapters and migrations are implementation contracts until a real shared database is provisioned and validated.
- No branch is promoted or deployed by the verification command.

## Promotion checklist

- [x] Canonical FORGE workspace integrated into `main` through PR #198.
- [x] Exact merged implementation commit passed the Linux consolidated build/test/security gate.
- [x] Windows Fastlane process-tree gate passed.
- [x] Durable local Sandbox Manager provider, transaction journal, recovery, and corruption protections are present in canonical mainline.
- [x] Trusted command allowlist, Merge Intelligence Git-diff integration, Release Guard lifecycle boundary, and Orchestrator PostgreSQL lease adapter are included in the integrated workspace.
- [ ] Broader fault injection across write, fsync, rename, and directory-fsync crash stages.
- [ ] Backup and encryption strategy approved and implemented.
- [ ] Android target-host validation completed.
- [ ] Real OIDC issuer/keys and authenticated identity mapping configured.
- [ ] Shared PostgreSQL database provisioned, migration applied, and multi-agent behavior validated.
- [ ] Real deployment and rollback adapters connected and independently verified.
- [ ] Cross-package security review and release-owner approval completed.

## Release decision

**Implementation integrated; production promotion remains HOLD.** Do not describe FORGE as production-ready until every applicable promotion item has direct evidence, and do not treat closure of implementation issues #90/#101 as release approval.
