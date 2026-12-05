# TGG Engineering — Flow Phase 2 gap closure

**Date:** 2026-11-28
**Protected Phase 1 baseline:** `1d4b635`
**Phase 2 code:** `e5e8c72` · **Phase 2 acceptance:** `483e24c`
**Follow-up:** `docs/acceptance/TGG-ENGINEERING-FLOW-PHASE-2-GAPS-2026-11-28.json`

## What was fixed

Two Phase 2 gaps were real defects, not missing polish. Both are closed
without changing the Phase 1 history format, the replay projection or the
existing runtime contracts.

### 1. Child workflow creation is now one transaction

Previously `FlowRuntime.startChildWorkflow` created the child workflow (one
persist) and then wrote the parent/child relationship and the
`ChildWorkflowStarted` event (a second persist). A failure between the two
writes left a child workflow with no parent link.

Now:

- `FlowStore.createWorkflow` accepts `persist: false`;
- `EngineeringFlowEngine.createWorkflow` exposes a synchronous creator, and
  `start()` delegates to it;
- `startChildWorkflow` creates the child inside the runtime's single
  `transaction()`, so the child record, the relationship and the parent
  history event commit or roll back together;
- an engine that does not share the runtime's `FlowStore` is rejected with
  `flow_store_mismatch` instead of silently writing two documents and
  pretending the operation was atomic.

### 2. Flow authorization and administrative decisions reach the audit log

The runtime made authorization decisions and emitted observer events, but
never persisted them through the Engineering audit chain. Because runtime
operations are synchronous and the hash-chained audit log is asynchronous, the
bridge is a durable outbox inside the existing Flow document
(`runtime.audit`, additive and versioned):

- every allow and deny from `FlowRuntime.require()` is queued with role,
  action, scopes, reason and actor; a denied call persists its own denial
  before throwing, so the record survives the caller's rollback;
- administrative decisions are queued too: worker registration and shutdown,
  approval grant/reject/expiry, workflow pause/resume/cancel, child
  started/completed/failed, and saga compensation result;
- `flushAudit()` drains pending entries into `EngineeringAuditLog`, recording
  each entry's audit sequence and hash back into the Flow document, and skips
  entries the audit log already holds under the same `eventId`.

Authorization decisions now also persist for the five worker operations
(`heartbeat`, `claim`, `heartbeatTask`, `completeTask`, `failTask`,
`shutdown`) whose permission checks moved out of their transaction bodies so a
denial can be written without a mid-transaction storage write.

## New focused tests

`test/engineering-flow-runtime-integrity.test.js` — 5 tests:

| Test | Covers |
|---|---|
| child workflow creation and parent relationship commit atomically | failing storage write leaves no child, no relationship, no parent event, and nothing on reload; store mismatch rejected; successful creation is one document |
| authorization and administrative decisions persist to the Engineering audit log | durable denial across reload, flush into the hash-chained log, `verify()` ok, sequence/hash reconciliation, no duplicate on re-flush, flush without a log fails |
| concurrent claims never double-lease and respect worker concurrency | two workers get disjoint tasks, extra claims return `concurrency_exhausted`, stale token completion rejected, queue drains once |
| retries are bounded by `maxAttempts` | requeue until the budget is spent, then `failed` plus `WorkflowFailed`, recovery does not resurrect, non-retryable failure fails immediately |
| activity deadlines release stale leases and bound a stalled activity | deadline timer releases the lease with `activity_deadline`, requeues once, second lapse fails the workflow, stale heartbeat rejected |

## Verification

| Check | Result |
|---|---|
| New focused test file | **5 passed / 0 failed** |
| Engineering suite (`node --test test/engineering*.test.js`) | **58 passed / 0 failed** |
| Full repository (`npm test`) | **1,125 passed / 0 failed** |
| Production build (`npm run build`) | **Passed in 6.00 s** |
| Diff check | Passed |

## Honest boundary

- Still a local, single-writer runtime. One storage document, one Node process.
  No cross-process lock, no shared transactional database, no distributed
  lease arbitration, and no claim of either.
- The audit outbox is durable but the flush is an explicit asynchronous step
  (`flushAudit()`); nothing schedules it automatically yet. Entries remain
  pending in the Flow document until a caller flushes them.
- Flush is at-least-once with `eventId` reconciliation, not an exactly-once
  guarantee: a crash after the audit append but before the flush marks entries
  leaves them pending, and the next flush recognises the existing records
  instead of duplicating them.
- Worker crashes, lease expiry and restarts are simulated with the injectable
  clock and new runtime instances over `EngineeringMemoryStorage`. No OS process
  was killed and no multi-process contention was tested.
- No browser verification: Flow still has no console or dashboard route.

## Status

Local commit only. Nothing pushed, nothing deployed. No bundle was produced for
this follow-up; `artifacts/backup/tggm-freebuff-483e24c.bundle` still describes
Phase 2 acceptance and does not contain this fix.
