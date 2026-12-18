# Lock ownership and transaction-boundary contract

TGG FLOW Phase 4.5 · draft for Kilo agreement · 2026-11-30
FreeBuff side implemented: `recovery/tgg-graphics-studio-1deb130`
Kilo side reviewed: `kilo/tgg-flow-phase4-autonomous-coordination` @ `307bb32`

Status: **proposal.** Nothing here is integrated. FreeBuff has not published its
branch yet (no credentials in the build environment), and Kilo has not agreed to
these clauses. The evidence behind each requirement is in
[`PHASE-4.5-INTEGRATION-AUDIT.md`](./PHASE-4.5-INTEGRATION-AUDIT.md).

## 1. Purpose

Two systems coordinate agents and mutate shared state. They must not compete to
own the same lock, must not deadlock against each other, and must each be able to
recover its own half-finished work without reading or deleting the other's
journal. This contract assigns every protected resource to exactly one owner,
fixes the acquisition order, and defines what each side must expose for the other
to verify ownership.

## 2. Definitions

| Term | Meaning |
| --- | --- |
| **L1** | FreeBuff installation mutex: one lock per data directory at `<data>/.locks/data` |
| **L2** | TGG FLOW project lock: one lock per project resource under `<flow-root>/locks/` |
| **T1** | FreeBuff operation journal: `apps/<id>/deploy.json`, `apps/<id>/rollback.json`, `apps/<id>/retention.json`, `backups/.journal.json` |
| **T2** | TGG FLOW transaction journal: `<flow-root>/journal/` |
| **Holder** | The process or agent that acquired a lock, identified by pid + host (L1) or agent id + lock id (L2) |
| **Fencing** | Re-proving ownership immediately before a protected write, so a stale holder cannot act after someone else took over |

## 3. Ownership clauses

**C1 — One owner per resource.** L1 protects everything under `<data>/`:
`apps.json`, deployment snapshots, retention and quarantine paths, backups.
L2 protects TGG FLOW coordination records: tasks, executions, leases,
idempotency keys, DLQ entries, permissions, events.

**C2 — No shared files.** L2 must never guard a path under `<data>/`; L1 must
never guard a TGG FLOW record. A resource belongs to one layer or the other,
never both. Today FreeBuff's `server/` contains zero references to TGG FLOW
(`grep -ril 'tgg-flow|tgg_flow' server/` → 0 files), which is what makes the
ordering below deadlock-free.

**C3 — Journals are private.** Each layer reads, replays and deletes only its own
journal. FreeBuff excludes T1 files from backups and never inspects T2; TGG FLOW
never inspects or removes T1. A journal in conflict is left in place for an
operator, never discarded silently.

**C4 — Global order is L1 → L2.** No code path may acquire L1 while holding L2,
and no L1 critical section may call TGG FLOW. If a future operation needs both,
it takes L1 first and releases it before any long-running work, or it splits into
phases (see C7).

**C5 — Bounded waits.** L1 waits at most `TGG_LOCK_WAIT_MS` (default 30 s) and
then fails `409 TGG_LOCK_BUSY`. L2 acquisition must likewise be bounded: no
unbounded recursive retry on `EEXIST` (audit F2), and a documented retry budget
when a project lock is held.

**C6 — Ownership is provable at the point of mutation.** L1 already requires the
release token; a stale holder cannot release another process's lock. L2 must
reach the same standard: before each state transition or protected write the
holder re-reads its lock and compares the lock id, **or** L2 replaces TTL-only
staleness with L1's rule (same host + pid no longer alive). A lock may never be
taken from a holder whose process is provably alive (audit F4).

**C7 — Transactions stay inside their boundary.** Each layer owns the atomic
unit it can recover:

| Operation | Owner | Journal | Recovery point |
| --- | --- | --- | --- |
| create app, deploy, rollback, retention, protect | L1 | T1 | startup + before each mutation, under L1 |
| full backup, restore target | L1 | T1 (backup) / none (restore) | startup, under L1 |
| task/execution transition, lease, DLQ, idempotency | L2 | T2 | TGG FLOW store init |
| build-and-publish across both | split: plan under L2, publish under L1, evidence under L2 | T1 + T2 in their own phases | each layer recovers its phase |

An agent executing work must **not** hold L1. L1 is held only for the publish
phase. A long L1 hold blocks backups and every other app; that is a design error,
not a tuning problem.

**C8 — Idempotency is enforced at creation.** L1 survives replay by journaling
each mutation in order. L2 must make the *creation* step atomic with the
idempotency key (task creation takes the key and uses `O_EXCL` on it), not just
the recording step (audit F7). A duplicate submission is a `409`/`created:false`,
never a second task.

**C9 — Recovery is local and idempotent.** L1 recovery runs at startup and before
every mutation while holding L1, and skips when a live process holds the lock. L2
recovery runs at store init and must tolerate residue from its own crashes
(audit F3 requires a corrupt journal to be quarantined, not fatal). Running
recovery twice changes nothing.

**C10 — Verification is exposed, not implied.** Each layer reports its own lock
state (`GET /api/v1/status.locks`, `GET /v1/flow/coordination/status`) including
holder identity, age and liveness where known. Cross-checking is a read of both,
never a mutation by one of the other's state.

## 4. Operation protocol

```
infra-only operation (deploy, rollback, retention, protect, backup, restore):
  acquire L1 (bounded) → recover own journals → mutate → verify → release L1 (token)

coordination-only operation (plan, claim, transition, evidence, DLQ):
  acquire L2 (bounded, fenced) → mutate coordination records → record evidence → release L2 (id + owner)

combined operation (agent builds, then publishes):
  acquire L2 → plan/claim task → release L2
  execute outside any lock
  acquire L1 → deploy/retention → release L1
  acquire L2 → record result/evidence → release L2
```

Rules for every release: in `finally`; L2 before L1; release by identity, not by
resource name alone; a release that does not match the held token/id is reported,
not forced.

## 5. Failure semantics

| Event | Required behaviour |
| --- | --- |
| L1 holder dies | Next recovery steals only on same-host dead pid or missing metadata > 30 s; never on timestamp alone |
| L2 holder dies | Lease/lock expires; takeover allowed only under C6; the new holder re-checks task status before acting |
| L2 holder alive but slow | Lock must not be stolen (C6). If TTL policy is kept, every mutation must be fenced or refused |
| Crash mid-L1 mutation | T1 recovered: deploy registered or discarded, rollback applied or discarded, retention restored or finished, backup completed or removed, staging pruned |
| Crash mid-L2 mutation | T2 recovered: pending transaction rolled forward or marked; corrupt journal quarantined, service stays up |
| Duplicate submit | Atomic at creation (C8); second caller gets the existing record |
| Two agents on one project | Exactly one holds L2; the other gets `lock_held` with holder identity and must not execute |
| Mutex stale on another host | Never stolen automatically; operator removes after verifying the host |

## 6. Required changes on Kilo's side before integration

Mapped to audit findings; each has an acceptance test.

| Clause | Change | Acceptance |
| --- | --- | --- |
| C3, C7 | Wire `journal.commit` into the state changes it claims to cover, or remove the claim | Killing the store mid-transition leaves a journal entry that recovery replays; `journal_archived > 0` after a task transition |
| C9 | Empty/corrupt journal file must be quarantined, not thrown from `init()` | A 0-byte journal file leaves the service up and the file moved aside |
| C5 | Remove unbounded `acquireLock`/`acquireLease` recursion | A 0-byte lock file yields a bounded error, not a hang |
| C6 | Fenced ownership or liveness staleness | A live holder with an elapsed TTL is never displaced; a stale holder's write is refused |
| C6 | Token-checked release and CAS steal | Concurrent steal cannot unlink the new holder's lock |
| C8 | Task creation takes the idempotency key atomically | N concurrent identical submissions → one task |
| C10 | `dlq_pending` counts the real queued status; `GET /leases` lists active leases | Status matches store contents |
| C10 | `reconcile` accepts peer lock metadata and returns a verdict | Verdict distinguishes `coherent`, `mutex_only`, `flow_only`, `conflict` |
| C4, C6 | `acquire-joint-lock` requires proof of L1 (token or holder) or refuses with 409; it may never claim an L1 it did not take | probe: acquire is 409 and the response contains no L1 claim |
| C6, C7 | `release-joint-lock` releases only what it owns and says exactly that | probe: response does not claim `released_via_freebuff`; L1 untouched |
| C7, C10 | `/execute` refuses when the project lock is held, and reports dispatched work separately from executed work | probe: 409 on contention; no `auto_executed: true` without completed evidence |
| C9 | recovery self-test asserts recovery from a fresh read of the record | probe: `task_recovered: true` for a genuinely stuck task |

## 7. Integration test matrix

Harness shape: FreeBuff operations run as real child processes against a scratch
data directory; TGG FLOW runs as its own server process on a scratch root; agents
are HTTP callers with distinct ids. Crash injection is `SIGKILL` triggered by a
**phase anchor** (the lock file, the deploy target, or the journal appearing),
not by sleep. Observations come only from the two status endpoints, the two
store APIs and the filesystem; nothing is asserted from an operation's own
report. No test passes if a process is still running or a lock file remains.

| ID | Test | Setup | Steps | Pass criteria | Owner | Status |
| --- | --- | --- | --- | --- | --- | --- |
| IT-01 | Two agents, one project | L2 up, project P, agents A and B | A acquires L2(P); B acquires L2(P) concurrently ×20 | Exactly one holder per round; B gets `lock_held` with A's identity; no duplicate task execution | Joint | **probe-covered (L2 only)**: 12/12 rounds plus a 40-round stress run, one `200` and one `409` per round, loser carries the winner's identity, no lock left after release. Revision 3 adds TTL-expiry and post-fencing writer cases (see the audit): a live holder loses its lease at TTL, and a fenced writer can still mutate a task. The two-agent project workflow still needs F10–F17 fixed |
| IT-02 | Backup vs deploy | L1 data dir, app with history | Start deploy and full backup concurrently ×10 | One wins, the other returns `409 TGG_LOCK_BUSY` or waits; backup verifies; every listed deployment exists | FreeBuff | **partly covered**: "a backup cannot start while a deployment holds the data lock…", "a full backup refuses a data directory already held by another operation" |
| IT-03 | Agent dies mid-task | L2 up, task claimed by A | `SIGKILL` A after claim, before completion | Lease expires; task returns to `pending` exactly once; retry creates no second completion; DLQ or attempt count reflects reality | Kilo | not run |
| IT-04 | Duplicate submission race | L2 up | 20 concurrent identical submissions with one idempotency key | Exactly one task; 19 duplicates; no orphan task or key | Kilo | not run |
| IT-05 | Retention vs deploy | L1 data dir, 6 snapshots | Apply retention while a deploy runs | Snapshots never deleted while the registry references them; current serves; no journal left | FreeBuff | **engine covered** ("retention previews, protects…", "a CLI cleanup is blocked…"); cross-process run pending |
| IT-06 | Process kill per L1 operation | L1 data dir | `SIGKILL` deploy/rollback/retention/backup at phase anchors | Registry consistent, no journals, no staging/trash residue, no listed deployment missing | FreeBuff | **measured**: 24 kills (5/5/5/9), 0 violations; automated suite covers deploy/rollback/retention/backup recovery |
| IT-07 | Lock ownership and stale recovery | L1 | Kill holder; keep another alive; expire a timestamp on a live holder | Dead holder recovered; live holder never stolen; other-host lock never stolen; stale holder cannot release | FreeBuff | **covered**: "an expired timestamp does not steal a lock whose owner is alive", "a lock owned by a dead process is recovered", "metadata that never appeared is honoured briefly and then recovered", "a lock from another host is never stolen automatically", "a stale holder cannot release the lock after another process took it" |
| IT-08 | Lock ordering and deadlock probe | Both up | Hold L1 from one process, request L2 from it (must be impossible by code); hold L2 and request L1 in a second process | The first path does not exist in code (grep gate); the second completes within `TGG_LOCK_WAIT_MS` or fails 409, never hangs; no circular wait observed over 100 rounds | Joint | **probe run**: core 6/11, extended 12/14 at Kilo `6d91bd8`. Reverse order fails `TGG_LOCK_BUSY` in 412–428 ms at a 400 ms wait; forward order succeeds; no hang or circular wait in 40 rounds. L1→L2 path still absent from `server/` (grep gate). Revision 3: core 6/11, extended 11/15 (8/15 when the journal-recovery race fires) |
| IT-09 | App availability throughout | L1 + running server | Hit `/apps/<id>/` continuously during deploy, rollback, retention, backup | 200 throughout; no 5xx; no period where `current` points at a missing entry | FreeBuff | not run continuously; single-point check passed |
| IT-10 | Cross-layer crash recovery | Both up, one journal in each | `SIGKILL` L1 holder and L2 holder; restart both | Each replays only its own journal; neither deletes the other's; both status endpoints show empty recovery afterwards | Joint | not run |
| IT-11 | Interrupted retention during concurrent agent work | Both up | Kill retention mid-apply while an agent holds L2(P) | Retention recovered locally; the agent's task state unaffected; L2 not blocked by L1 recovery | Joint | not run |
| IT-12 | End-to-end objective | Both up, real Kilo + FreeBuff agents | Submit one objective; observe plan → claim → execute → publish → evidence | One task tree, one deploy, evidence in TGG Source/Projects, terminal state honest; no duplicate execution | Joint | not run |

Notes on the harness: the L2 side must expose holder identity in `lock_held` and
in `coordination/status` for IT-01 and IT-08 to be decidable; T2 must be
non-empty for IT-10 to mean anything; IT-03 needs an attempt counter that survives
the kill. Where a test cannot distinguish "never ran" from "passed", it fails.

Phase 4.7 note (`4516f43`): the eleven core checks still score 6/11, so IT-01 and
IT-08 remain uncertified; see `docs/tgg-flow/PHASE-4.7-VERIFICATION.md`.

Probe coverage note (revision 3): `scripts/verify-joint-locks.mjs` keeps the eleven
core checks by name and reports extended checks separately; every failure exits
non-zero. IT-01's exclusion property and IT-08's ordering property are now
measured with separate processes, including a live-holder TTL expiry and a stale
writer after fencing. A green L2 primitive still does not certify joint
L1/L2 execution.

## 8. Certification gates

1. All C-clauses have an implementation on both sides, and the §6 table is green.
2. IT-01…IT-12 run from a clean checkout with recorded output; no skips without a
   written exception.
3. FreeBuff suite green (currently 1,545), Kilo's Phase 4 + 4.1 scripts green,
   both builds pass.
4. No merge of the two histories: TGG Server is ported into the `origin/main`
   layout, and TGG FLOW stays the orchestration layer.
5. Browser checks only where a panel changes.
6. Writing the word "certified" requires 1–5 above and links to the evidence.

## 9. Open decisions for Kilo

- **D1 — Staleness model for L2.** Adopt L1's pid-liveness rule, or keep TTL with
  mandatory fencing on every write? Fencing alone is weaker for reads and evidence
  writes; pid-liveness alone does not cover remote agents.
- **D2 — `reconcile` authority.** Advisory string (today) or a gate both sides
  must call before a combined operation? A gate needs the peer's lock metadata in
  the request; this contract assumes the gate.
- **D3 — Host model.** L1 assumes one host per data directory. Are TGG FLOW agents
  ever remote? If yes, L2 needs host identity on every lock and lease.
- **D4 — Journal retention.** T2 archives committed transactions; T1 deletes after
  completion. Decide which one keeps an audit trail, and for how long.
