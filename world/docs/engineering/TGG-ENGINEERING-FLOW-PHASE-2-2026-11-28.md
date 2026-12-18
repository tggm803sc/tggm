# TGG Engineering — Flow Phase 2

**Date:** 2026-11-28
**Protected baseline:** `1d4b635`
**Phase 2 code:** `e5e8c72`

## Scope

This phase extends the certified Phase 1 engine without changing its history
format or replay decisions. Flow remains a local, single-writer execution
runtime. Server mode, distributed workers and a shared transactional database
are not implemented and are not claimed.

## Delivered

- **Workers and queues:** registration, identity, named queues, lease tokens,
  claim contention, heartbeat renewal, concurrency limits, graceful shutdown,
  stale-worker recovery, deduplication and bounded retries.
- **Durable timers:** sleep, activity deadlines, recurring schedules,
  cancellation, restart reconciliation and firing deduplication.
- **Signals and approvals:** correlation IDs, duplicate signal protection,
  durable pending approvals, reviewer decisions, expiration, pause/resume and
  cancellation while waiting.
- **Children and sagas:** durable parent/child relationships, child completion
  and failure propagation, forward step records, reverse compensation,
  interrupted compensation recovery and partial-compensation reports.
- **Security:** scoped worker identities, default-deny Flow actions using the
  existing Engineering roles, and structured allow/deny events.
- **Observability:** structured runtime events plus optional Pulse and Sentinel
  adapters that the core does not import.

## Verification

| Check | Result |
|---|---|
| Engineering tests | **53 passed / 0 failed** |
| Full repository | **1,120 passed / 0 failed** |
| Production build | **Passed in 5.31 s** |
| Diff check | Passed |
| Phase 2 tests | **10 passed** |
| Phase 1 Flow tests preserved | **8 passed** |

Browser verification is not applicable: no Flow Console or dashboard exists in
this phase.

## Recovery certification

All 12 required cases are covered in
`test/engineering-flow-runtime.test.js`:

1. worker crash simulation and stale-worker release;
2. lease expiry;
3. replacement worker claim;
4. completed-activity skipping;
5. overdue timer firing after restart;
6. pending approval after reload;
7. signal deduplication;
8. cancellation while waiting;
9. child failure propagation;
10. reverse-order compensation with partial and resumed results;
11. default-deny worker authorization;
12. corrupted timer/queue fail-safe behavior.

## Honest test boundary

These are real Node code and persistence tests, but not real process crashes or
distributed contention. Restarts are new runtime instances over
`EngineeringMemoryStorage`; crashes are simulated through heartbeat timeout and
the injectable clock. No multi-process or distributed safety is claimed.

## Status

Local commits only. No push, deployment, marketing site or decorative dashboard.
