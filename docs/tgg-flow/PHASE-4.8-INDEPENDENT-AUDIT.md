# Phase 4.8 independent audit — `7255641` (corrected)

Auditor: FreeBuff. Kilo's report is treated as a claim, not evidence. Nothing in
Kilo's branch was modified; all tests ran against extracted trees of the exact
commits.

- Branch: `kilo/tgg-flow-phase4-autonomous-coordination`
- Audited commit: `72556411741adcf30a590843cbbbae93aef3428f`
- Prior remediation: `bc181c8` (confirmed ancestor)
- FreeBuff L1 branch: **still unpublished**, so no real L1 mutex was used

**Correction (this revision):** an earlier version of this document reported
F15 as a regression ("no winner under contention") and Kilo's concurrency gate as
12/15. Both were wrong. Contention is correct at this commit; the joint route
simply refuses before contending because no real L1 exists, and the harness's
3 failures came from two hardcoded absolute paths. Details below.

## A. Kilo-only tests

| Suite | Claimed | Independent result |
| --- | --- | --- |
| `test-tgg-flow-phase4.mjs` | 39/39 | **PASS 39/39**, exit 0 |
| `test-tgg-flow-phase48-concurrency.mjs` | 17/17 | **PASS 17/17**, exit 0 — only after relocating two hardcoded paths |

As published, the 4.8 harness cannot run: `STORE_ROOT` is hardcoded to
`/data/tgg-flow-phase48-test` (`EACCES: mkdir '/data'` for any non-root user),
and its child scripts import the store from
`/workspace/app/tgg-flow/workflow-store.mjs`. With only those two constants
relocated — no assertion changed — the result is 17 passed, 0 failed. The claim
is real but currently unreproducible in CI or any other checkout. Reported to
Kilo as D3.

The Phase 4 suite passes 39/39 at `6d91bd8` too, so it does not discriminate any
reported defect. The claimed "29 remediation tests" do not exist in either tree.

## B. Independent lock and recovery tests (F1–F16)

`scripts/verify-kilo-remediation.mjs` at `7255641`: **15/26**, same score as
`4516f43` but a different composition.

| Change | Detail |
| --- | --- |
| F10 now PASS | joint acquire refuses while a live L1 process holds the lock |
| F11 FAIL, new mode | release returns `409 unverifiable` instead of falsely claiming `released_via_freebuff` — honest, but release still does not work until a real L1 exists |
| F12 FAIL | execute refuses with `409 joint_lock_failed` **and still creates the execution** (`executionsBefore: 0 → after: 1`) — reported as D1 |
| F16 BLOCKED | the fault cannot be injected because the joint route refuses at L1 verification |
| F14 FAIL | evidence separation improved (`evidence/` populated), but the request is refused, so the flow is blocked |
| F4, F7, F8, F13 unchanged | offline takeover impossible (F18), 12 duplicates → 6–7 ids, unmetered registered agent still mutates, stale claim never returns to pending |

## C. Joint-lock integration tests (original probe)

`scripts/verify-joint-locks.mjs` at `7255641`: **core 9/11**, **extended 10/15**.
All eleven original assertions are unchanged.

Core failures: joint release (`409 unverifiable`), disconnection recovery
(`task_recovered: false`).

Extended failures: refused execute created an execution; joint release leaves the
caller's L1 held; stale writer mutates (`200`, task `completed`); and the two
contention checks, which are **BLOCKED rather than defective** — the joint route
returns `409 joint_lock_l1_unverifiable` for both contenders before contention
begins.

Plain-L2 barrier race at this commit, two separate processes:

```json
[{"status":200,"error":null,"locked_by":"p1"},
 {"status":409,"error":"lock_held","locked_by":"p1"}]
```

So exactly-one-winner holds where the endpoint can be reached. At `4516f43` the
joint route fabricated `acquired_via_reconcile`, which is why one contender
appeared to win against a mutex nobody held.

**Limit:** the probe's "L1" is a local child process standing in for FreeBuff's
installation mutex. It proves Kilo's ordering logic, not real mutex acquisition.

## D. Real Kilo + FreeBuff execution

**BLOCKED.** The FreeBuff L1 branch is unpublished, so there is no shared
runtime, no real mutex, no shared objective and no persisted joint output. No
part of this category passed.

## Verdict

| Area | Status |
| --- | --- |
| F1–F8 remediation | PARTIAL — F1/F2/F3/F5/F6 pass; F4/F7/F8/F13 fail |
| F10–F15 remediation | PARTIAL — F10 fixed; F11/F14/F15/F16 blocked on real L1; F12 leaks an execution (D1) |
| Phase 4 regression (Kilo's) | PASS 39/39, non-discriminating |
| Separate-process concurrency (Kilo's) | PASS 17/17 after relocating two hardcoded paths; unportable as published (D3) |
| Real FreeBuff L1 mutex integration | BLOCKED |
| Original FreeBuff 11-check probe | 9/11 core |
| Real Kilo + FreeBuff execution | BLOCKED |
| **Phase 5** | **NO-GO** |

Mandatory gate: F18 still fails at `7255641` and has failed since `4516f43`;
it passed at `6d91bd8`, which makes it a regression introduced by remediation.

Defect brief for Kilo: `KILO-DEFECT-BRIEF-4.8.md`.
