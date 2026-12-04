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
| Sandbox Manager | Durable local checksummed records, atomic per-record writes, process lock, path/symlink checks, secret filtering, snapshots/restore/clone/drift, checksummed before-image transaction journal, idempotent startup rollback/replay, journaled manager create/snapshot/restore/clone flows, and Windows-safe directory durability handling | Broader crash-stage fault injection, backup/encryption strategy, and Android validation |
| Fastlane | Bounded scheduling, injectable runner, allowlisted no-shell process runner, fixed executable/argv/cwd/env, bounded output, timeout/abort signaling, POSIX process-group cancellation tests, Windows taskkill process-tree cancellation verified on windows-latest, durable local TTL cache, CLI `--trusted-config` wiring, Windows-safe cache durability handling | Android target-host process-tree cancellation validation; shared cache only if multi-host builds are required |
| Merge Intelligence | Normalized path conflicts, rejects absolute paths, validates Git similarity scores, Git NUL-delimited parser, rename/copy/delete metadata, dependency validation, and real Git repository diff integration | Broader end-to-end graph/merge scenarios; remain advisory, never auto-merge |
| Release Guard | Separation-of-duties policy, durable local checksummed store, serialized single-host lifecycle transitions, authenticated-service adapter boundary, verified rollback adapter contract | Connect a real host identity provider and authorization policy; shared multi-host store and real deployment/rollback adapters |
| Orchestrator | Dependency-aware task selection, atomic local claim ledger, hashed task IDs, fail-closed claim validation, durable checksummed task definitions, serialized single-host updates, Windows-safe directory durability handling, and PostgreSQL unique-constraint multi-host claims with expiring leases, owner-checked renew/release, and migration | Provision/connect shared DB, apply migration, and complete multi-agent production validation |

## Latest exact-head verification

- TGG FORGE CI **run #94 (push)** passed on PR #102 head `d6ebceb9acbf8e0820ac6e849dc417db7c028cef`; merge commit `0916552f83b20d1a3eef492072d00f18ac122ad5` also passed its CI run.
- Follow-up TGG FORGE CI **run #47021746318 (push)** passed on implementation commit `938b84cf97ac9935a59c2c9563ca9a1cff0196fe`.
- Sandbox transaction journal implementation and manager integration passed TGG FORGE CI **run #47022701764 (#135)** on source head `2b6161a7429a73743b4c8d160d05e87b5b18e32d`.
- PostgreSQL shared task-claim and Release Guard store adapters passed TGG FORGE CI **run #47022953290 (#146)** on source head `33fe80b16b25af1329edce23b386a37412d12051`.
- RS256 JWT authentication and verified two-phase deployment lifecycle passed TGG FORGE CI **run #47023276192 (#161)** on source head `3cb845a989ccb4d96e730ed7c03c73fea088e4ff`.
- Bounded Windows taskkill fallback hardening passed TGG FORGE CI **run #47023422858 (#165)** on source head `59e2f87e9e45306a05daca7e9093411194281ab4`.
- PostgreSQL claim lease expiry, renewal, and owner-checked release passed TGG FORGE CI **run #47023586227 (#172)** on source head `b14bca0b4a7c274d9806a03d40a4ff136daf8ba6`.
- The Windows Fastlane process-tree job passed TGG FORGE CI **run #47023840886 (#179)** on source head `3551509eafd8d5fa1488ca4b4355700fe80f1560`; it ran 21 tests successfully and skipped the POSIX-only process-group test.
- Windows full-workspace build plus Fastlane process-tree verification passed TGG FORGE CI **run #47023994179 (#183)** on source head `ee3ce17cf3467d654f6390fc32ea394e99f3e4f6`; all seven workspace builds passed and the Windows Fastlane suite passed 21 tests (one POSIX-only test skipped).
- Windows storage-provider regression tests passed TGG FORGE CI **run #47024243541 (#192)** on source head `904e76604bbc8ede0a59d6c08592e00440bbba95`; Orchestrator 24, Release Guard 22, Sandbox Manager 110, plus Fastlane 21 passed (one POSIX-only test skipped).
- All seven workspace build targets passed.
- **197 tests passed** across the five workspaces: Fastlane 21, Merge Intelligence 20, Orchestrator 24, Release Guard 22, Sandbox Manager 110.
- npm audit: **0 vulnerabilities**.
- Fastlane process-runner tests include real child-process execution and POSIX process-group cancellation.
- Merge Intelligence integration tests execute a real Git repository diff in CI.
- The follow-up run verifies CLI trusted-config wiring, local queue concurrency, serialized Release Guard transitions, and merge-path/parser edge cases.
- Run #135 additionally verifies transaction rollback, durable journal replay after simulated interruption, corrupt-journal fail-closed behavior, and manager create/snapshot/restore/clone transaction integration.
- Run #146 verifies PostgreSQL task claim uniqueness and Release Guard row-lock/commit/rollback behavior using adapter contract tests; it does not claim a live production database was provisioned or migrated.
- Run #161 verifies JWT signature/issuer/audience/expiry/role checks and the two-phase deployment success/failure lifecycle. A real OIDC provider and deployment host still need configuration.
- Run #165 verifies the bounded Windows process-tree termination fallback compiles with the full workspace. Run #179 exercised Windows taskkill tree termination and Windows-safe cache behavior on windows-latest. Run #183 built all seven TGG FORGE workspaces on Windows. Run #192 passed Windows Fastlane, Orchestrator, Release Guard, and Sandbox Manager tests; Android execution remains outstanding.
- Run #172 verifies active-lease exclusivity, expiry recovery, owner-only renewal, and owner-only release in the PostgreSQL claim adapter.

## Safety boundaries

- Local file adapters are single-host tools, not distributed databases or locks.
- Actor names are audit labels until connected to authenticated identities.
- A rollback is successful only when a real deployment adapter verifies it.
- Fastlane executes only explicitly configured commands; it never invokes a shell or interpolates job input into argv.
- Merge Intelligence never merges code automatically.
- No branch is promoted or deployed by this verification command.

## Promotion checklist

- [x] Latest implementation head has successful push and pull-request CI runs (runs #78 and #79).
- [x] Sandbox transaction journal rollback, crash replay, corrupt-journal rejection, and manager integration tests pass; broader crash-stage fault injection remains a hardening follow-up.
- [x] Trusted command allowlist is wired into CLI; process-tree cancellation still needs Windows/Android target-host validation.
- [x] Merge Intelligence has real Git-diff integration coverage.
- [ ] Release Guard has a configured real OIDC issuer/key, a provisioned shared PostgreSQL database with migration applied, and real deployment/rollback adapters; the JWT, DB, and verified deployment boundaries are implemented and tested.
- [ ] Orchestrator's PostgreSQL leased-claim adapter is connected to a provisioned shared database and multi-agent production validation is complete; adapter, lease expiry, renewal/release, and migration are implemented.
- [ ] Android target-host checks pass; all seven Windows workspace builds plus Fastlane, Orchestrator, Release Guard, and Sandbox Manager Windows tests are green.
- [ ] Cross-package regression, security review, and release-owner approval are complete.

## Current review lane

The five systems are consolidated in the TGG FORGE reliability review lane (PR #103). Keep it in draft until every applicable promotion checklist item is supported by evidence. A green build/test/audit gate verifies the tested commit only; it does not close the production gates above.
