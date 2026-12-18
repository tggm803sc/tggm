# Phase 4.7 remediation — independent verification

**Kilo commit tested:** `4516f43030178240d7930dd238eaeae6bf577419`
(`fix(tgg-flow): Phase 4.7 audit remediation F1-F8`, 2026-11-30 18:13:26 +0000)

**Branch:** `kilo/tgg-flow-phase4-autonomous-coordination`

**Remote hash check:** `git rev-parse origin/kilo/tgg-flow-phase4-autonomous-coordination`
returned the same full hash; `6d91bd8` is an ancestor, so this is a linear
successor of the previously audited tip, not a rewrite.

**Method:** `git archive` of the exact commit into a scratch tree (Kilo's branch
was not modified), a scratch TGG FLOW root, and real child processes. No result
is taken from an operation's own success report: journal archives, task records,
lock stores and quarantine directories are read directly.

Commands:

```
TGG_FLOW_DIR=<tree>/tgg-flow node scripts/verify-kilo-remediation.mjs   # F1–F8
TGG_FLOW_DIR=<tree>/tgg-flow node scripts/verify-joint-locks.mjs        # joint probe
```

## F1–F8 results

| Finding | Verdict | Evidence |
| --- | --- | --- |
| F1 journal writes | **PASS** | Task creation produced a `committed` txn in `journal-archive/` whose operation targets the task file; task survived a SIGKILL restart (`200`, same id) |
| F2 empty/corrupt lock files | **PASS** | Zero-byte lock recovered in 24–34 ms (`200`); invalid-JSON lock recovered (`200`); no hang, no crash |
| F3 corrupt journal quarantine | **PASS** | Corrupt txn moved to `journal-quarantine/`, removed from `journal/`, status endpoint still `200` |
| F4 fencing / ownership | **PARTIAL** | Cases are now tested separately: an **online** holder keeps its expired lock (challenger `409`); fence-token mismatch rejected (`409 fence_token_mismatch`); a former holder cannot release the new owner's lock (`409 lock_not_owner`). But an **offline** holder's expired lock is never recoverable (F18), and stale writes are accepted (F17) |
| F5 DLQ counts | **PASS** | `status.dlq_pending` 2 → 1 matched stored queued items; replayed item counted once |
| F6 lease listing | **PASS** | After a 5 s clamped TTL: listed as `expired:true`; excluded by `include_expired=false`; present in `/leases/expired` |
| F7 atomic idempotency | **FAIL** | 12 concurrent identical submissions → 7 distinct task ids, 11 stored tasks, 6 responses `500` |
| F8 permission enforcement | **PARTIAL** | Unregistered caller `403`; explicit deny `403` (task + create). A registered agent with no grant mutated another agent's task (`200`) — default allow, no ownership scoping (F20) |

Score for F1–F8: **14/18**. The full verifier, now covering F1–F16, scores **15/26**.

### Corrections made to my own checks

Three initial failures were harness errors, not Kilo defects, and were fixed
before reporting: `acquireLease` clamps the TTL to 5 s (the 800 ms lease had not
expired); the "displaced holder" case assumed a takeover that the code never
performs; and one check demanded that a *live* agent's expired lock be stolen,
which C6 forbids. F4 now has distinct cases — an online holder must keep its lock,
an offline holder's lock must become recoverable — so the two requirements are
scored separately instead of contradicting each other.

### A false pass the probe nearly reported

With unregistered probe agents, `acquire-joint-lock` returned `409
permission_denied`, which a naive reading scores as "joint acquire refuses while
another process holds L1". After registering the agents (required by F8), the
same call returns `200` with `external_mutex.status: "acquired_via_reconcile"`.
The 409 was the permission gate, not joint locking. Core result is therefore
**6/11**, unchanged from `6d91bd8`.

## F10–F16 recheck

| Finding | Verdict | Evidence |
| --- | --- | --- |
| F10 real L1 acquisition | **FAIL** | With a live separate process holding L1: `200`, `acquired_via_reconcile`, note "FreeBuff durable mutex acquired before this call" |
| F11 honest release | **FAIL** | Release removes only L2 and returns `external_mutex: released_via_freebuff`; L1 stayed held |
| F12 execution respects locks | **FAIL** | While `agent-a` held the project lock, execute returned `201`, `auto_executed: true`, 1 pending / 0 running / 0 completed, and created an execution record |
| F13 real recovery | **FAIL** | `task_recovered:false`; stored task still `running`, still assigned |
| F14 evidence separated | **FAIL** | Joint-lock, joint-lock-release and auto-execute evidence are still written under `journal/` |
| F15 genuine multi-process tests | **FAIL** | `test-contention` remains single-process; execute spawns `node tgg-flow/worker.mjs` relative to the server's cwd |
| F16 no orphaned locks | **FAIL** | Reproduced: `500` with `ENOENT ... journal/txn-*.json` under two-process contention. `WorkflowStore.init()` still runs `journal.recover()` on every call with no once-only guard |

## Joint probe at `4516f43`

```
core 6/11 · extended 12/15     (three runs: 12/15, 12/15, 9/15)
```

The 9/15 run is the F16 journal-recovery race firing (winner count, loser
identity, server-error check). Core failures are F10–F13; extended failures are
the refusal-leak consequence of F10, the execute-created-execution consequence of
F12, and the unfenced stale write (F17).

Extended checks that pass now: reverse order bounded at ~420 ms, forward order,
recoverable L1 after SIGKILL, joint release leaving the caller's own L1, 12/12
contention rounds with one winner and correct loser identity, no leaked locks.

F10–F16 are now reproduced by the verifier itself, with fault injection rather
than only by the joint probe: a real L1 holder child for F10/F11, a held project
lock and a persisted task-count cross-check for F12, the recovery endpoint plus a
fresh task read for F13, a journal-directory scan for F14, one barrier-synchronised two-process
round compared against the server's own self-test for F15, and a read-only
`events/` / `journal/` injection for F16.

F13 is deterministic, not flaky: `test-recovery` sets `claimed_at` ten minutes in
the past through `updateTask`, then reads `task.claimed_at || task.created_at`
from the **pre-update** object, so the cutoff can never be met.

Raw output for this commit:
`docs/tgg-flow/evidence/2026-11-30-4516f43-raw-probe-and-verifier.txt`.

### Differential against `6d91bd8`

The same verifier run against the pre-remediation commit scores **5/26**; 12 of 26
checks change result — 11 in the fixed direction, one in the wrong direction:

| Check | `6d91bd8` | `4516f43` |
| --- | --- | --- |
| F1 committed journal transaction | FAIL | **PASS** |
| F2 zero-byte lock recovers | FAIL | **PASS** |
| F2 corrupt lock recovers | FAIL | **PASS** |
| F3 corrupt journal quarantined | FAIL | **PASS** |
| F4 online holder keeps its lock | FAIL | **PASS** |
| F4 offline holder's lock recoverable | **PASS** | **FAIL** |
| F4 fence-token mismatch rejected | FAIL | **PASS** |
| F5 DLQ count correct | FAIL | **PASS** |
| F6 lease listing (active + expired) | FAIL | **PASS** |
| F8 unregistered caller blocked | FAIL | **PASS** |
| F8 explicit deny blocks task | FAIL | **PASS** |
| F8 explicit deny blocks creation | FAIL | **PASS** |

**F18 is a regression, not just an omission.** At `6d91bd8` compare-and-steal
worked, so an offline holder's expired lock could be taken over; `4516f43` made
takeover impossible for every holder, live or dead, while making live-holder
protection pass. The fix has to gate takeover on liveness, not disable it.

Full raw comparison:
`docs/tgg-flow/evidence/2026-11-30-6d91bd8-vs-4516f43-verifier-differential.txt`.

### Simplifications after review

- Removed the second F10 check ("never claims an L1 it cannot verify" with L1
  free): the held case already proves the endpoint claims an L1 it never took.
- F15 runs one barrier-synchronised round instead of six; six duplicated the
  joint probe's contention block.
- F3 restarts the server after the fault and removes the injected file, so a
  store killed by a previous fault cannot silently turn later checks into
  measurements of a dead server — this was masking F4–F16 at `6d91bd8`.
- F12's truthfulness check now requires the control run to have produced a plan;
  a failed control previously passed vacuously.
- F14 generates its own evidence and requires that evidence to exist outside the
  journal; "no evidence at all" previously passed.
- F16 requires the injected fault to actually trigger (`>= 500`); a request that
  simply succeeded proved nothing about orphan handling.
- F6 creates an active lease as well, which is what makes it fail at `6d91bd8`
  (the old listing returned only expired leases).

## New defects for Kilo

**F17 (High) — writes are not fenced.** `PATCH /v1/flow/tasks/:id` accepts a stale
`fence_token` from an agent that no longer holds the lock; the task was stored as
`completed`. `lock_id`/`fence_token` are verified only on release.

**F18 (High) — an expired L2 lock can never be taken over.** The compare-and-steal
path opens the lock file with `wx` while that file still exists, so it always hits
`EEXIST` and returns `lock_held`. `stolen: true` is unreachable. A crashed agent's
project lock wedges the project until someone deletes the file by hand. The
"live holder keeps its lock" pass is therefore accidental, not designed.

**F19 (High) — F7's duplicate race also produces 500s.** 12 concurrent identical
submissions yielded 7 task ids, 11 stored tasks and 6 server errors; idempotency is
still check-then-create plus a post-write key record.

**F20 (Medium) — F8 defaults to allow.** `checkPermission` returns `default_allow`
for any registered agent; registration is self-service. Only explicit denies and
unregistered callers are blocked, so any agent can mutate any project's tasks.

Full reproduction steps for F16–F20 are in `docs/tgg-flow/KILO-DEFECT-BRIEF.md`.

## Verdict

**NO-GO for Phase 5.** F1, F2, F3, F5 and F6 are genuinely fixed and verified.
F4 and F8 are partial; F7 is not fixed; F10–F16 are all still open, including the
joint-lock bypass, the false execution report and the unfenced writes. No
cross-agent execution exists to certify, so integration remains uncertified.


## Kilo's own test counts at `4516f43`

Kilo reports "29 remediation tests" and "39 regression tests" at this commit.
Only the second number is reproducible.

- **39 regression tests: real.** `scripts/test-tgg-flow-phase4.mjs` contains 39
  `assert(...)` sites and reports `Passes: 39, Failures: 0`, exit 0, when run
  against a scratch `TGG_FLOW_ROOT`. The 40th `assert(` match in the source is
  the helper's own definition.
- **29 remediation tests: not in the repository.** No file or path in the
  `4516f43` tree mentions remediation; `test-tgg-flow-phase4.mjs` is the only
  TGG FLOW test script. The commit adds 9 lines to that suite — agent
  registration and permission grants for the F8 cases — and no assertion.
  The "29" therefore describes something not committed here and cannot be
  verified or reproduced.

The suite passing also tells us little about F1–F8: it is the Phase 4 feature
suite, and it passed at `6d91bd8` as well, before any of the reported defects
were fixed.

### Tightening the harness

Three checks could still pass without their fault firing; all three now require
the fault to be observable:

| Check | Was | Now also requires |
| --- | --- | --- |
| F2 empty/corrupt lock | `acquire` returned 200 | the resource is listed with `locked_by: agent-a`, so the stale file was replaced |
| F4 online holder | `acquire` 200, agent online, challenger 409 | `Date.now() >= expires_at`, so expiry had actually elapsed |
| Probe: stale writer | mutation rejected | `ownerNow === 'ttl-holder-b'`, so a new owner existed to be stale against |

Scores are unchanged by the tightening — `15/26` at `4516f43`, `5/26` at
`6d91bd8`, probe `6/11` core and `9/15` extended — which confirms the previous
differential was not resting on vacuous passes.

Raw output:
`docs/tgg-flow/evidence/2026-11-30-4516f43-kilo-suite-and-tightened-harness.txt`.
