# TGG FLOW Phase 4.5 — FreeBuff integration audit

Date: 2026-11-30
Auditor: FreeBuff
Status: **not certified.** Kilo's delivery is real and its Phase 4 regression script
passes, but the transaction journal has no writer and four crash/ownership defects
are reproducible. FreeBuff's own crash matrix passes after one recovery fix.

## Refs reviewed

| Ref | Tip | Notes |
| --- | --- | --- |
| `origin/kilo/tgg-flow-phase4-autonomous-coordination` | `307bb32` | `3b237c5`, `bce1c92`, `acfb70f`, `290a65c`, `307bb32`, `f42327a` |
| `recovery/tgg-graphics-studio-1deb130` | `9c89b12` + this change | FreeBuff durable mutex, deploy/rollback/retention/backup journals |
| `origin/main` | `8cfa03a` line | unrelated to both branch lines (no merge-base with either) |

Files read in full or in the relevant windows: `tgg-flow/transaction-journal.mjs`
(260 lines), `tgg-flow/workflow-store.mjs` (949), `tgg-flow/server.mjs` (775),
`tgg-flow/worker.mjs` (367), `tgg-flow/project-planner.mjs` (321),
`tgg-flow/adapters.mjs` (228), `scripts/test-tgg-flow-phase4.mjs` (385),
`tgg-agent/coordination-protocol.md`.

## What was actually run

- Kilo's Phase 4 regression script, from a clean extraction of `307bb32`, with
  `TGG_FLOW_ROOT=/tmp/kilo-flow-tests`:
  `Passes: 39, Failures: 0` (exit 0).
- Kilo's HTTP surface live on port 10061 with a scratch root: DLQ enqueue,
  `coordination/status`, `coordination/reconcile`, `GET /v1/flow/leases`.
- Purpose-built probes against `FlowStore` for lock TTL, empty-file residue,
  journal residue and idempotency residue.
- FreeBuff crash matrix: real `SIGKILL` of separate processes during deploy,
  rollback, retention, backup and restore, followed by the real recovery path.

## Findings against Kilo's Phase 4.5

### F1 — The transaction journal has no writer (High)

`TransactionJournal.commit()` and `begin()` are never called. The only references
to the journal in `workflow-store.mjs` are construction, `init()` and `recover()`
(lines 70, 74, 75). Locks, leases, idempotency records, DLQ entries, tasks and
executions all write directly with `durableWrite` or `fs.open(..., 'wx')`.

Evidence: after a lock acquire and a DLQ enqueue, `coordination/status` reported
`journal_archived: 0`, and the journal directory is empty.

The header comment ("All state-changing operations ... are first journaled") and
the Phase 4.1 claim are therefore not in effect. Startup recovery scans a
directory nothing writes to. This is a correctness gap, not a style issue: crash
recovery for TGG FLOW state is unproven by construction.

### F2 — A zero-byte lock or lease file wedges the resource forever (High)

Acquisition is `fs.open(lockFile, 'wx')` followed by `h.writeFile(...)`
(`workflow-store.mjs:433`, lease equivalent near 666). A process killed between
those two calls leaves a 0-byte file. On the next acquire, `EEXIST` leads to
`getLock()`, whose `readJson` returns `null` for the empty file, which leads to
`return this.acquireLock(input)` — recursion with no retry cap
(`workflow-store.mjs:459-467`).

Observed: the call never returned; the probe was killed by timeout
(`{"outcome":"still-looping-after-2s"}`, exit 124). The lease path has the same
shape. Both resources are wedged until an operator deletes the file.

### F3 — A zero-byte journal file takes the whole store down (High)

`readJsonFile` wraps `fs.readFile(...).then(...)` in a synchronous `try/catch`
(`transaction-journal.mjs:42-47`); a rejection cannot be caught there. `recover()`
awaits it without a guard (`transaction-journal.mjs:164`), and every store method
calls `init()` → `journal.recover()`.

Observed with one empty file in `journal/`:
`init threw: Unexpected end of JSON input`, and the same failure surfaced from
`checkIdempotencyKey`. Every request fails while that file exists, so a crash
mid-journal-write is an outage that recovery cannot heal.

### F4 — TTL expiry breaks mutual exclusion for a live holder (High for the protocol)

`getLock` deletes any lock whose `expires_at` has passed, even when the holder is
alive and still working (`workflow-store.mjs:494-505`), and `acquireLock` then
grants it. Default TTL is 300 s and is renewed only by re-acquire.

Observed: agent A acquired with `ttl_ms: 1000` and never released; at 1.3 s agent
B acquired the same resource successfully. A's later release was refused
(`lock_not_owner`), so A's project ownership was silently revoked.

Two related races:

- Compare-and-steal is not compare-and-swap. `acquireLock` reads the lock, then
  `fs.rm(path)` deletes whatever is at that path at that moment
  (`workflow-store.mjs:477-489`). A concurrent steal can unlink the *new*
  holder's freshly created lock, and the unlinker then recreates its own.
- `releaseLock` has the same read-then-unlink shape (`workflow-store.mjs:508-517`),
  by path rather than by lock id.

FreeBuff's mutex deliberately never steals on time (same-host PID liveness only)
and releases only with a matching token, for exactly these reasons.

### F5 — `dlq_pending` is always 0 (Medium, wrong telemetry)

`coordination/status` counts `dlq` items with `status === 'pending'`
(`server.mjs:587`), but `enqueueDLQ` stores `status: 'queued'`. Observed: one
queued item, `dlq_pending: 0`. The coordination dashboard under-reports failed
work.

### F6 — `GET /v1/flow/leases` lists only expired leases (Medium)

`server.mjs:483-486` returns `store.listExpiredLeases()` and carries a
"placeholder - list all is not yet exposed" comment. A caller reading the route
as the lease inventory gets an empty list while leases are active (verified
empty on a fresh store).

### F7 — Idempotency is caller discipline, not enforcement (Medium)

`recordIdempotencyKey` is atomic (`wx`), but `createTask` takes no idempotency key
(`workflow-store.mjs:225-255`) and check/record are separate endpoints. Two agents
can both see `seen: false`, then both create work; only the record step is
serialized. "Duplicate task submission protection" therefore holds only if every
caller records before acting.

### F8 — Permissions do not gate API mutations (Medium)

`checkPermission` is called only by the worker when dispatching
(`worker.mjs:33`) and by the explicit check route (`server.mjs:562`). Task
create/claim/complete, lock acquire/release and lease acquire/release accept any
`agent_id`. The service also has no authentication, like the other TGG services.
The coordination API is trust-the-caller.

### F9 — Smaller defects (Low)

- `FlowStore({ root })` does not redirect paths: `workflow-store.mjs:6-18` reads
  `TGG_FLOW_ROOT` at import time. My probes had to set the env var; two stores in
  one process cannot use separate roots.
- Acquire writes the lock file and then records an event inside the same `try`;
  a non-`EEXIST` event failure rethrows after the lock exists, leaking the lock
  until TTL without returning its id (`workflow-store.mjs:434-459`).
- `recover()` runs on every store call (`workflow-store.mjs:74`), so each request
  pays a journal `readdir` and rename attempt.

## Lock protocol review

Proposed order: installation mutex → project lock → execute → evidence → release.

Verdict: **sound, provided three rules hold.**

1. *No inversion.* FreeBuff's critical sections take only the installation mutex
   and never call TGG FLOW, so today no path holds the mutex and waits on a
   project lock. Any future code that calls TGG FLOW from inside `withOperation`
   would create the deadlock the order exists to prevent.
2. *Both waits are bounded.* `TGG_LOCK_WAIT_MS` (30 s) bounds the mutex; project
   lock acquisition must also be bounded/retried, not recursively unbounded as in
   F2.
3. *Ownership is fenced.* Because project locks can be taken from a live holder
   after TTL (F4), a project lock alone does not prevent duplicate execution.
   Before each write or task transition, the holder must re-verify it still owns
   the lock (compare stored lock id), or the lock must adopt PID-liveness
   staleness like `server/lib/lock.mjs`. Without this, "two agents on one
   project" is only *usually* serialized.

Lock-leak risks in the current implementation: TTL recovery is the only reaper,
and the event-write path (F9) can leak; release is by resource name, so a holder
that lost the lock cannot release it safely; crashed holders block work for up to
300 s by default.

Ownership contract to implement on both sides:

| Layer | Owner | Protects | Staleness | Release |
| --- | --- | --- | --- | --- |
| L1 installation mutex | FreeBuff `DurableLocks` | `apps.json`, snapshots, backups, retention | same-host PID liveness + missing metadata > 30 s | token-checked `release(token)` |
| L2 project lock | TGG FLOW | task/agent coordination, evidence | TTL + **fencing check** | by lock id **and** owner |
| Order | L1 then L2 | — | never L2 then L1 | L2 released first, in `finally` |

L2 must never be described as protecting shared deployment files; that is L1's
job, and it is what lets the two systems coexist without duplicate locking.

## FreeBuff crash matrix (this branch)

Real `SIGKILL` of separate CLI/engine processes, then the production recovery
path (`DeploymentEngine.recover()`, `recoverBackups()`), then invariant checks:
current pointer resolves to a record whose entry exists, every listed deployment
exists on disk, no journals left, no staging or trash residue.

| Operation | Kills | Result |
| --- | --- | --- |
| Deploy (2,500-file copy) | 5 (10–130 ms) | registry unchanged, current intact, **abandoned staging copy pruned every time** |
| Rollback | 5 (0–20 ms) | 3 killed before journal, 2 completed; pointer always consistent |
| Retention `--keep 2` | 5 (5–140 ms) | 2 killed before/during staging, 3 completed; no journal, no missing snapshot |
| Full backup | 9 (3–75 ms) | 5 landed mid-copy: recovery discarded the partial each time, removed the `.partial-*` directory; all 6 complete backups verify |
| Restore | watch-triggered | mid-copy `SIGKILL` leaves a partial target (84 files), it does not verify as a backup, and a rerun is refused because the target exists |

Zero invariant violations across the deploy/rollback/retention/backup matrix.
Final liveness: a new deploy succeeded, the server served `/apps/crash-app/` 200,
`/api/v1/status` reported an empty recovery, and the full suite was green.

**Fixed during this audit:** a deploy killed during the copy left its
`apps/<id>/staging/<version>-*` directory behind; recovery only removed staging
named by a deploy journal, so early kills leaked a full build copy per crash
(5 kills → 5 orphan directories). Recovery now prunes abandoned staging copies
under the installation lock and reports them as `recovery.staging`.

**Restore limitation (not fixed):** a killed restore leaves a target tree that no
journal owns and no recovery resumes. It is inert (never registered, does not
verify as a backup) and a rerun is refused rather than silently mixed with it, so
the operator must delete it. Restore was never claimed resumable; this is recorded
so nobody assumes otherwise.

## Integration sequence

1. Kilo fixes F1–F4 on `kilo/tgg-flow-phase4-autonomous-coordination`: wire the
   journal or drop the claim; make empty-file residue recoverable; adopt
   PID-liveness or fencing so a live holder is never stolen.
2. FreeBuff publishes this branch (blocked: no GitHub credentials in this
   environment) so both sides can read the mutex rather than the summary.
3. Both sides implement the contract as one shared helper
   (`withLocks(resource, fn)`): acquire L1, acquire L2 with fencing, run, record
   evidence, release L2 in `finally`, release L1 with its token.
4. `coordination/reconcile` should accept the peer's lock metadata (holder, pid,
   host, token id) and cross-check it, instead of returning a recommendation
   string that neither side is obliged to follow.
5. Joint tests, with real processes: two agents on one project, simultaneous
   backup + deploy, agent killed mid-task, duplicate submission races, interrupted
   retention, stale-lock takeover, and application availability throughout.
6. Regressions on both branches, then browser checks where panels change, then a
   written certification with counts.

The formal clauses, ownership table and integration test matrix are in
[`LOCK-OWNERSHIP-CONTRACT.md`](./LOCK-OWNERSHIP-CONTRACT.md).

## Certification status

| Claim | Status |
| --- | --- |
| Kilo Phase 4 regression script passes | **verified** (39/39) |
| Phase 4 lock/lease primitives are atomic | **partly** — creation is `O_EXCL`; theft and release are not |
| Write-ahead journal covers state changes | **not verified — no writer (F1)** |
| Crash recovery of TGG FLOW state | **not verified** — nothing to replay (F1) |
| Live holder cannot lose a project lock | **false (F4)** |
| FreeBuff deploy/rollback/retention/backup crash recovery | **verified** (24 kills: deploy 5, rollback 5, retention 5, backup 9; 0 violations) |
| FreeBuff restore interrupted | **verified as inert residue, not resumable** |
| Real Kilo + FreeBuff task execution through TGG FLOW | **not run** — no Kilo runtime and no TGG services in this environment |
| Production certification | **not claimed** |


## Addendum — `6d91bd8` (joint-lock endpoints, auto-execute)

Probe: `scripts/verify-joint-locks.mjs`, run against this tip with the real FreeBuff
mutex held by a separate live process. Result on the original core set:
**6/11 checks pass, 5 fail** (revision 2 adds extended checks; see below).
Kilo's Phase 4 script still passes 39/39 at this tip.

**F10 (Critical) — `acquire-joint-lock` never acquires or verifies L1.** With another
live process holding `<data>/.locks/data`, it returned `200` and
`locks.external_mutex.status: "acquired_via_reconcile"`. Any agent can hold a
"joint" lock while the installation mutex is held elsewhere. This is the bypass the
protocol exists to prevent, asserted by the response itself.

**F11 (High) — `release-joint-lock` claims an L1 release it does not perform.** It
removes only the TGG FLOW lock and returns
`external_mutex.status: "released_via_freebuff"`. The probe confirmed L1 was still
held after the call; a caller that trusts the response leaks the mutex.

**F12 (High) — `/v1/flow/execute` ignores project-lock contention and overstates
execution.** With `agent-a` holding `tgg-world:exec1`, `agent-b`'s execute returned
`201` with `auto_executed: true` and a plan of 3 tasks (0 running, 0 completed). It
also spawns `node tgg-flow/worker.mjs` relative to the server's working directory,
and grants permissions to hardcoded `kilo-agent-1`/`freebuff-agent-1` while
`registerAgentIfMissing` creates generated agent ids, so those grants are inert and
their failures are swallowed by `.catch(() => {})`.

**F13 (High) — `coordination/test-recovery` can never report recovery.** It reads
`task.claimed_at` from the pre-update object, so the value falls back to
`created_at` (now) and is never older than the cutoff. `task_recovered` was `false`
on every run; the endpoint returns 200 regardless, so "disconnection recovery" is
untested rather than passing.

**F14 (Medium) — journal evidence is written inside the journal directory.** The
joint-lock and execute paths journal a file under `journal/`; `recover()` treats
every `*.json` there as a transaction, and these have no `status`, so they are
neither archived nor removed and are counted as recovered on every init. Task,
lock and lease state remain unjournaled (F1 stands).

**F15 (Low) — the new self-tests are single-process sequential checks.**
`test-contention` starts two acquisitions in one process and `test-duplicate` calls
`record` twice; neither can detect the empty-file wedge (F2) or the check-then-create
race (F7).

L1 behaviour verified in the same run: the joint endpoints never displaced the real
holder, the holder survived `release-joint-lock`, and our mutex was recoverable once
the holder exited.

### Probe revision 2 — tightened checks, IT-01 and IT-08 cases

The original eleven checks were kept by name, and each was tightened so it cannot
pass for the wrong reason:

- The L1 holder's pid must be present **and live** in the lock store immediately
  before the refusal check; a holder that died early fails the check instead of
  making it vacuous.
- Refusal requires `409` *and* no L1 acquisition claim; release requires `200`
  *and* no release claim. Both are re-verified by re-reading `<data>/.locks`.
- Execute refusal requires `409` **and** zero new executions for that project.
  The executions endpoint ignores `project_id`, so the probe filters client-side.
- Recovery is verified against a fresh `GET /v1/flow/tasks/:id`, not against the
  endpoint's own `task_recovered` field.
- The stale-takeover check `SIGKILL`s the holder, so it exercises stale recovery
  instead of the holder's graceful `SIGTERM` release.
- A refusal must leave no half-acquired L2 lock; the probe must leave no lock on
  either layer; contention rounds record per-agent status, server errors and
  orphaned locks, and start from a GO-file barrier rather than timed spawns.

Result at `6d91bd8`, stable across five runs of 12 rounds plus one 40-round stress
run:

```
core 6/11 · extended 12/14 · 7 failed   (exit 1)
```

The seven failures are exactly F10–F13; none is attributable to the harness.

**IT-08 (ordering) — measured, not asserted.** With L2 held by the probe and L1
held by a separate live process, `DurableLocks.acquire` fails with
`TGG_LOCK_BUSY` in 412–428 ms at a 400 ms wait, never hanging. Forward order (L1
held, then `/v1/flow/locks/acquire`) succeeds, and `release-joint-lock` leaves the
caller's own L1 intact. No circular wait in 40 rounds.

**IT-01 (contention) — cross-process.** Two child processes released from a file
barrier race for the same resource: 12/12 (40/40 in the stress run) had exactly
one `200`, one `409`, the loser carrying the winner's identity, and no lock left
after release. This covers the L2 primitive only; the two-agent project workflow
in the IT-01 row still depends on F10–F13.

**F16 (Medium, intermittent) — a failed acquire can orphan the lock.** In one
8-round run an agent's `acquire-joint-lock` returned `500` while its lock
remained on disk (`locked_by: agent-a`), so the other agent was refused and the
lock stayed stranded until its TTL. The handler rolls back only on the journal
commit path; a failure after acquisition (for example in `recordEvent`) reaches
the generic 500 with no release, and `releaseLock` removes the file before its
own event write. Observed once; not reproduced in 52 later rounds. The probe now
records such a round as a failure (`acquire never errors after taking the lock`,
`a failed acquire leaves no orphaned lock`) and clears the scratch lock so later
rounds stay meaningful.

### Revised probe metrics are not a certification

Core 6/11 with 12 extended checks passing mostly is still a **NO-GO** for Phase 5:
the five core failures are the bypass itself (F10–F13), and a green contention
primitive does not demonstrate coordinated execution.

### Probe revision 3 — redundancy cut, TTL and fencing cases

Removed as redundant: the reverse-order "probe released its L2 lock" self-check
(the final leak check covers it) and the "control run produced a plan" check (its
`task_count` is already a condition of core check 9, and now appears in that
check's detail). Core checks 2 and 3 were made distinct — process-level liveness
versus store-level liveness — instead of asserting the same fact twice. The eleven
core names are unchanged.

Added, with a separate process per role:

- **Live-holder TTL expiry.** A child holds an L2 lease with a 1.2 s TTL and stays
  alive; a second child requests the same resource after the stored `expires_at`.
  Result: the challenger got `200` and the lock was reassigned while the original
  holder's process was alive (`holderAlive: true`). F4 reproduced across
  processes: the lease is a timer, not ownership.
- **Stale writer after fencing.** With another process owning the resource, the
  displaced holder PATCHed a task and attempted a release. The release was refused
  (`409 lock_not_owner`, new owner intact), but the task mutation was **accepted**
  (`200`) and the stored task became `completed`.

**F17 (High) — protected task mutations are not fenced.** `PATCH
/v1/flow/tasks/:id` succeeds for an agent that holds no project lock and whose
`lock_id` is stale, so a writer fenced by a newer holder can still commit state.
`lock_id` is stored on the lock but never verified on writes; release is the only
path that checks ownership.

**F16 root cause, now observed.** Under two-process contention one acquire
returned `500` with `ENOENT ... journal/txn-<id>.json`. `WorkflowStore.init()`
runs `journal.recover()` on **every** store call, with no once-only guard, so one
request's recovery moves or removes another request's in-flight transaction file.
It fired in 1 of 3 twelve-round runs (and once earlier), matching the
intermittency. Recovery should run once per process, or under the journal's own
lock, and must ignore live transactions.

Results at `6d91bd8`, three runs: core **6/11 every time**; extended **11/15** when
the journal race did not fire, **8/15** when it did (that run loses
exactly-one-winner, loser identity and no-server-error). The variance is the
defect, not harness noise: rounds are barrier-synchronised and the only concurrent
actors are the two agents.

## Phase 4.7 remediation audit (`4516f43`)

Verified independently against `4516f43030178240d7930dd238eaeae6bf577419`
(remote hash confirmed, direct successor of `6d91bd8`). Full finding-by-finding
record: `docs/tgg-flow/PHASE-4.7-VERIFICATION.md`; harness:
`scripts/verify-kilo-remediation.mjs`.

Summary: F1, F2, F3, F5 and F6 pass; F4 and F8 are partial; F7 fails; F10–F16 all
remain open. Joint probe: core **6/11** (unchanged), extended **12/15** (9/15 when
the journal-recovery race fires). New defects: F17 (unfenced task writes), F18
(expired L2 locks can never be taken over), F19 (duplicate race also returns
500s), F20 (permissions default to allow). Phase 5 remains blocked.

One false pass was caught in this round: with unregistered probe agents,
`acquire-joint-lock` returns `409 permission_denied`, which looks like a correct
refusal. After registration it returns `200` with a claimed L1 acquisition, so
F10 is intact.
