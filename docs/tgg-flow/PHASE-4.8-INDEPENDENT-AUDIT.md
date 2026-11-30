# Phase 4.8 independent audit — `7255641`

Auditor: FreeBuff. Kilo's report is treated as a claim, not evidence. Nothing in
Kilo's branch was modified; all tests ran against extracted trees of the exact
commits.

- Branch: `kilo/tgg-flow-phase4-autonomous-coordination`
- Audited commit: `72556411741adcf30a590843cbbbae93aef3428f`
- Prior remediation: `bc181c8` (confirmed ancestor of `7255641`)
- FreeBuff L1 branch: **still unpublished**, so no real L1 mutex was used

Results are split by what they actually prove. A Kilo-only test is never treated
as joint certification.

## A. Kilo-only tests

| Suite | Claimed | Independent result |
| --- | --- | --- |
| `test-tgg-flow-phase4.mjs` | 39/39 | **PASS 39/39**, exit 0 |
| `test-tgg-flow-phase48-concurrency.mjs` | 17/17 | **FAIL 12 passed, 3 failed**, exit 1 |

At `4516f43` the same Phase 4 suite also reported 39/39, so it does not
discriminate any of the reported defects. The claimed "29 remediation tests" do
not exist in either tree; only 9 setup lines were added to the Phase 4 suite.

The 4.8 concurrency harness **cannot run as published** outside a root-owned
`/data`:

```
Error: EACCES: permission denied, mkdir '/data'
  at .../test-tgg-flow-phase48-concurrency.mjs:161
```

`STORE_ROOT` is hardcoded to `/data/tgg-flow-phase48-test` and ignores
`TGG_FLOW_ROOT`. With only that constant relocated (no assertion touched) it
still fails:

- IT-01 exactly one acquirer — **FAIL** (both processes refused)
- IT-01 at least one acquirer — **FAIL**
- IT-03 both duplicate writers get a response — **FAIL**

## B. Independent lock and recovery tests (F1–F16)

`scripts/verify-kilo-remediation.mjs` at `7255641`: **15/26**, same score as
`4516f43` but a different composition.

| Change | Detail |
| --- | --- |
| F10 now PASS | joint acquire refuses while a live L1 process holds the lock |
| F15 now FAIL | independent race: both contenders get `409`; no winner exists |
| F11 still FAIL, new mode | release returns `409 unverifiable` instead of falsely claiming `released_via_freebuff` — honest, but release still does not work |
| F16 now FAILS precondition | fault cannot be injected because the joint route returns `409 joint_lock_l1_unverifiable` |
| F12 still FAIL, new defect | execute refuses with `409 joint_lock_failed` **but has already created an execution** (`createdExecutions: 1`) |
| F14 still FAIL | evidence is now separated into `evidence/` (improvement), but the request returns `409`, so the flow is blocked |
| F4, F7, F8, F13 unchanged | offline takeover still impossible; 12 duplicates still yield 6–7 ids; unmetered registered agent still mutates; stale claim never returns to pending |

F12's control request returned no response (`controlStatus: 0`) while the
preceding check leaked an execution — the server appears to stall after the
refused execute.

## C. Joint-lock integration tests (original probe)

`scripts/verify-joint-locks.mjs` at `7255641`: **core 9/11** (was 6/11 at
`4516f43`), **extended 10/15** (was 9/15). All eleven original assertions are
unchanged; the only harness change accepts an honest `202` as a plan.

Core failures:

- joint release does not claim the external mutex — `409 unverifiable`
- disconnection test recovers a stuck task — `task_recovered: false`

Extended failures:

- refused execute created no execution — `createdExecutions: 1`
- joint release leaves the caller's own L1 held — `409`
- stale writer cannot mutate after losing the lock — mutation `200`, task
  `completed`
- cross-process contention produces exactly one winner — **no winner in any of
  12 rounds**
- contention loser is told who holds the lock — same cause

**Important limit:** the "L1" in this probe is a local child process standing in
for FreeBuff's installation mutex. It proves Kilo's ordering logic; it does not
prove Kilo can acquire FreeBuff's real mutex.

## D. Real Kilo + FreeBuff execution

**BLOCKED.** The FreeBuff L1 branch is unpublished, so there is no shared
runtime, no real mutex, no shared objective and no persisted joint output. No
part of this category passed.

## Verdict

| Area | Status |
| --- | --- |
| F1–F8 remediation | PARTIAL — F1/F2/F3/F5/F6 pass; F4/F7/F8/F13 fail |
| F10–F15 remediation | PARTIAL — F10 fixed; F11 honest but broken; F12 leaks an execution; F15 regressed to no winner |
| Phase 4 regression (Kilo's) | PASS 39/39, but non-discriminating |
| Separate-process concurrency (Kilo's) | FAIL 12/15 independently; unportable as published |
| Real FreeBuff L1 mutex integration | BLOCKED |
| Original FreeBuff 11-check probe | 9/11 core |
| Real Kilo + FreeBuff execution | BLOCKED |
| **Phase 5** | **NO-GO** |

Regression gate: F18 remains mandatory and still fails at both commits.
