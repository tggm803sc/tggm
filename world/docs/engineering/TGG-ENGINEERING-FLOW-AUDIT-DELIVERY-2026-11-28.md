# TGG Engineering — Flow audit delivery gate

**Date:** 2026-11-28
**Previous gap closure:** `263508f` (implementation), `6b86343` (evidence)
**Protected Phase 1 baseline:** `1d4b635`

## What changed

### The outbox now delivers itself

`FlowRuntime` used to queue authorization and administrative decisions durably
but only reach the Engineering audit chain when a caller invoked
`flushAudit()`. An outbox nobody flushes is not an audit integration, so delivery
is now automatic:

- **Scheduled at safe lifecycle points.** A flush is queued after every
  successful runtime transaction, after a denial persisted on its own
  (`persistAudit`), and on construction when a restarted runtime finds pending
  entries. Delivery runs on a microtask; no polling loop and no wall-clock
  timer in the normal path.
- **Single-flight.** A run already scheduled or in flight folds a new request
  into the next pass, and concurrent explicit `flushAudit()` calls queue behind
  each other instead of appending twice.
- **Bounded retry with backoff.** A failed delivery records `flushAttempts` and
  `lastFlushError` on the affected entries and retries after
  `flushRetryDelayMs * 2^(attempt-1)`, up to `maxAuditFlushAttempts`
  (5 by default). After that the outbox is marked stalled: entries stay
  durable and pending, and a restart or an explicit flush resumes delivery.
- **Shutdown does not discard work.** `shutdown()` stops scheduling, clears
  timers, waits for an in-flight flush, makes one final attempt and reports
  `{ flushed, pending, durable, closed, error }`. Pending entries remain in the
  Flow document for the next runtime.
- **Reconciliation is unchanged.** A record already in the chain under the same
  `eventId` is adopted (sequence and hash copied onto the outbox entry) rather
  than appended again, so a crash between the audit append and outbox settlement
  is repaired on restart.
- **Manual flush stays available** for callers that need the chain current
  before reporting, and `whenAuditIdle()` waits for scheduled work to settle.

### Routine worker allows no longer flood the chain

Every allowed `require()` used to produce an audit entry, so heartbeats and
claims inflated the hash-chained log continuously. `FLOW_ROUTINE_ACTIONS`
(`flow.worker.heartbeat`, `flow.worker.claim`, `flow.worker.inspect`,
`flow.workflow.inspect`, `flow.queue.inspect`) is now audited on **denial only**.
Every other allow — worker registration and shutdown, workflow modification,
cancellation, approval requests and decisions, communications, compensation —
is still audited, and every denial of every action is still audited.

## Tests added

`test/engineering-flow-audit-delivery.test.js` — 7 tests:

| Test | Covers |
|---|---|
| pending decisions reach the audit log automatically and routine allows stay out of the chain | no manual flush, chain verifies, routine claim/heartbeat allows produce no rows, administrative rows and denied routine claims do |
| a flush interrupted between the audit append and outbox settlement reconciles on restart | crash after append, stalled outbox with `flushAttempts`, restart adopts the existing record with no duplicate |
| decisions wait durably without an audit sink and are delivered after recovery | no sink, pending survives on disk, restart delivers |
| a transient audit-storage failure is retried automatically until delivery succeeds | two failures, exponential retry, delivery without intervention, failure history retained |
| concurrent flush requests deliver each decision exactly once | three overlapping flushes, two records, unique eventIds |
| shutdown attempts a final delivery and never discards pending decisions | offline sink at shutdown keeps the entry durable, restart delivers, clean shutdown closes the outbox |
| malformed outbox data fails safely without rewriting storage | `invalid_flow_runtime`, no write, no scheduling |

`test/engineering-flow-runtime-integrity.test.js` still covers atomic child
creation, the store-mismatch rejection, concurrency, bounded retries and
activity deadlines.

## Verification

| Check | Result |
|---|---|
| Both Flow focused files | **12 passed / 0 failed** |
| Engineering suite (`node --test test/engineering*.test.js`) | **65 passed / 0 failed** |
| Full repository (`npm test`) | **1,132 passed / 0 failed** |
| Production build (`npm run build`) | **Passed in 4.88 s** |
| Diff check | Passed |

## Honest boundary

- Local single-writer runtime only. One storage document, one Node process. No
  cross-process lock, shared transactional database or distributed claim.
- Delivery is at-least-once with `eventId` reconciliation, not exactly-once.
- Automatic delivery needs an audit sink on the runtime. A runtime constructed
  without one still records decisions durably but cannot deliver them until a
  sink is supplied (a later runtime, or an explicit flush with a log).
- After `maxAuditFlushAttempts` consecutive failures the outbox stalls by design
  and waits for a restart or manual flush; entries are never dropped.
- Worker crashes, lease expiry and restarts remain simulated with the injectable
  clock and new runtime instances in one Node process. No OS process was killed
  and no multi-process contention was tested.
- No browser verification applies: Flow has no console or dashboard route.

## Status

Local commits only. Nothing pushed, nothing deployed.
