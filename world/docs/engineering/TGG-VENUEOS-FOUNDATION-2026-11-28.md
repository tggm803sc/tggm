# TGG VenueOS — foundation

**Date:** 2026-11-28
**Baseline:** `885da33` (Flow Phase 2 audit-delivery gate closed)
**Code commit:** `3a99e2a` (shared audit runner; supersedes `8a727db`, `a6f206c`, `b54a95c`, `56115d8`)
**Status:** local domain foundation. No existing product, page or Flow module was modified.

## What this adds

`src/venueos/` is a new Engineering product module behind its own namespace,
`engineering.venueos`. It owns a local venue workspace and nothing else:

- **Venues** — name, IANA time zone, optional address, lifecycle status.
- **Spaces** — stage, room, outdoor, studio or other, with a seat capacity and
  an active/closed status.
- **Programming** — an event scheduled into one space with a start/end window
  and a capacity that may not exceed the space's capacity.
- **Holds and bookings** — seat holds with an expiry, confirmation and
  cancellation, counted against the event capacity.

The shared Engineering layer gained exactly two additive entries: the
`engineering.venueos` namespace and the `venueos` event-type prefix, plus five
`venueos.*` permission actions. Existing namespaces, event types and permission
actions are unchanged.

## Data flow

```text
VenueOSWorkspace
  ├─ VenueOSStore            tgg-venueos:v1 (one JSON document, revisioned)
  ├─ EngineeringEventLog     tgg-engineering-events:v1  (venueos.* events)
  ├─ EngineeringAuditLog     tgg-engineering-audit:v1   (hash-chained)
  └─ EngineeringProjectRegistry
       venue → engineering-tgg-venueos-<slug>
```

Each mutation is authorised first (`venueos.manage`, `venueos.publish`,
`venueos.book`), then written inside a store transaction, then recorded as one
namespaced Engineering event and **one** audit record: the domain action itself,
with the permission allow carried in `details.policy`. A denied request writes
one `permission.denied` record and changes no venue state. An identical repeat
writes neither an event nor an audit record.

An authorised action that fails **before** it produces its domain record — a
capacity or overlap rejection, an illegal transition, a missing record, a
corrupt workspace or a failed storage write — writes one failure record for the
attempt: the action name, `outcome: 'failure'`, the permission allow in
`details.policy`, and the error code and message in `details.code` /
`details.message`. No domain event is written, and the error is still rethrown
to the caller.

A native venue maps into the shared project registry with
`native.sourceSystem: 'tgg-venueos'`, the native venue ID, the local
environment, and a metadata summary (time zone, status, space and event
counts). It does not depend on Forge, Pulse or the Creative Universe.

## Domain rules that are enforced

- A space cannot be added to an archived venue; a closed space cannot be
  scheduled; an archived venue cannot be scheduled.
- An event's end must be after its start, and its capacity cannot exceed the
  space capacity. Capacity defaults to the space capacity when omitted.
- Two non-cancelled events in the same space may not overlap; the same window
  in a different space is allowed, and cancelling frees the window.
- Holds need a published event that has not started, a positive seat count that
  fits the remaining availability, and an expiry in the future.
- Availability counts confirmed seats and unexpired holds; an expired hold
  releases its seats and can no longer be confirmed.
- Cancelling an event cancels its active bookings with
  `cancelReason: 'event_cancelled'`; the booking rows are retained.
- Identical repeated creates are idempotent and emit no second domain event;
  the same ID with different content is rejected (`venue_exists`,
  `space_exists`, `event_exists`, `booking_exists`).
- Illegal transitions are rejected and the store rolls back in memory, so an
  in-memory state can never be ahead of the persisted document.

## Storage and failure behaviour

The workspace is one document, `tgg-venueos:v1`
(`tgg-venueos-workspace`, version 1), with a monotonically increasing
`revision`. Every transaction clones the state first, persists second and
restores the clone when the write throws, so a simulated quota failure leaves
no venue behind.

A corrupt or unsupported document is reported through `storageError` and every
mutation refuses to run; the stored bytes are never overwritten.

If the audit append fails, the venue write and its Engineering event stand and
`auditError` reports the failure. `reconcileAudit()` reads the existing event
log and appends an audit record for each `venueos.*` event that has no record
with that `eventId`; running it twice appends nothing the second time. This is
derived reconciliation over the existing log, not a second audit queue.

## Verification

```bash
node --test test/venueos.test.js                       # 16 passed / 0 failed
node --test test/engineering*.test.js                  # 67 passed / 0 failed
npm test                                              # 1165 passed / 0 failed
npm run build                                         # passed in 5.08 s
git diff --check                                      # clean
```

The 16 focused tests cover contracts, persistence and reload, overlap and
capacity, hold expiry, illegal transitions, event/audit emission, project
mapping, idempotency, permission denial, storage rollback, corrupt-document
safety, audit reconciliation, failure auditing and namespace registration.

## Trim pass (`b54a95c`)

The first increment shipped more surface than a caller uses, so the trim
removed it instead of documenting it:

- `VenueOSStore.updateVenue` and the `venueos.venue.updated` event — there is no
  edit workflow yet, and venue status changes were speculative.
- `VenueOSStore.venueCount` — `listVenues()` already answers it.
- `VenueOSWorkspace.adapterHealth` — one local store is not an adapter registry.
- `VenueOSWorkspace.authorizeRead`, and with it the `venueos.read` and
  `venueos.export` permission actions — no route or caller enforced either, so
  they were removed instead of left advertised.
- `VenueOSWorkspace.exportWorkspace` — `store.export()` remains the snapshot.

The remaining caller surface is the venue lifecycle, programming, holds and
bookings, plus `snapshot()`, `verifyAudit()` and `reconcileAudit()`.

A later review (`8a727db`) collapsed the three audit writes — denial, failure
and domain — into one `writeAudit` helper at the point where the decision is
made. A follow-up (`3a99e2a`) moved that helper and the denial/failure runner
into `src/engineering/audited-action.js`, shared with ProjectForge. Record
counts and outcomes are unchanged; the 16 focused tests still pass.

## Not implemented

- No VenueOS page, route or navigation entry. This is a domain foundation, not
  a venue console UI.
- No ticket sales, payments, refunds, pricing or tax. A booking is a seat
  commitment, not a financial transaction.
- No public booking site, customer accounts, email or notification delivery.
- No external ticketing, access-control, door-scan or calendar provider.
- No hosted authentication or multi-user identity. The workspace runs as the
  explicitly unauthenticated local owner, or a caller-supplied role.
- No seat maps, reserved seating, accessibility allocations or dynamic pricing.
- No TGG Flow workflow for venue operations; the Flow runtime was deliberately
  left frozen at `885da33`.
- No browser verification: there is no VenueOS route to open.

## Boundaries

The workspace is local single-writer. There is no distributed lock, shared
database, multi-process claim or hosted tenancy. The audit chain proves local
integrity only — not authenticated identity, remote immutability or adversarial
resilience. VenueOS records contain no secrets or payment data by design; a
holder is identified by an opaque reference string supplied by the caller.
