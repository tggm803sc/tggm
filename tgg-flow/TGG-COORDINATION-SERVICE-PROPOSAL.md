# TGG FLOW — TGG-owned L1 coordination service proposal

**Status: DESIGN ONLY — not deployed, not wired into production, and not a substitute for FreeBuff L1.**

## Decision boundary

The current PR's L1 adapter remains pointed at an explicitly configured external provider contract. Do not silently repoint `FREEBUFF_MUTEX_URL`, treat the local L2 filesystem lock as L1, or claim that a TGG service is FreeBuff-owned. This proposal creates a separately named TGG coordination authority that can be evaluated if FreeBuff has no supported cross-device mutex API.

## Proposed service

Name: **TGG Coordination Service (TGG-CS)**. It is a TGG-owned, independently deployed service with a durable transactional database. Clients include TGG FLOW workers, FreeBuff-hosted workers (if they can reach and authenticate to it), and other TGG services. A FreeBuff client connecting to TGG-CS does not make TGG-CS a FreeBuff provider.

### Required API semantics

- `POST /v1/leases/acquire`: atomic compare-and-set by normalized resource key; return lease ID, owner, monotonically increasing fencing token, expiry, and server time.
- `GET /v1/leases/{resource}/status`: authoritative current lease state; no local-file fallback.
- `POST /v1/leases/{resource}/renew`: owner + lease ID + fencing token required; renew only before expiry.
- `POST /v1/leases/{resource}/release`: owner + lease ID + fencing token required; idempotent for the same released lease and reject stale or foreign owners.
- All mutation endpoints require authenticated service identity, authorization by resource scope, request IDs, bounded payloads, and audit events.

### Data and correctness requirements

- Database transaction/unique constraint guarantees at most one live lease per resource.
- Fencing counter is durable and monotonically increasing per resource; it must never reset after expiry, deletion, restore, or service restart.
- Server-side TTL uses database/server time, not client clocks.
- Renew/release compare owner, lease ID, fencing token, and current state in one transaction.
- Idempotency keys persist request outcomes so retries cannot mint duplicate leases.
- Audit trail records actor, resource, lease, token, request ID, outcome, and timestamp without logging credentials.
- Multi-instance deployment shares one transactional authority; in-memory maps and per-process files are not authoritative.
- Backups and restore procedures preserve fencing counters; restore must not roll counters backward.

## Security and operations

- TLS in transit; short-lived service credentials or workload identity; least-privilege resource scopes.
- No public unauthenticated mutex endpoint and no hard-coded API keys.
- Rate limits, request-size limits, structured audit logs, metrics for contention/expiry/renewal failures, and alerts for clock/database health.
- Graceful shutdown stops new acquisitions and lets leases expire or be explicitly released.
- Database outage fails closed for acquire/renew/release; clients must not fall back to local locks.
- Operator recovery is an audited administrative operation, never an unguarded delete.

## Certification plan

1. Unit/property tests for atomic acquisition, monotonic tokens, TTL boundaries, idempotency, and owner-bound release.
2. Integration tests with two independent service instances and independent client processes racing on the same resource.
3. Kill/restart tests at every point between acquire, L2 acquire, work, release, and renewal.
4. Database restart and backup/restore tests proving fencing counters never regress.
5. Security tests for missing/expired credentials, cross-resource access, replayed requests, stale tokens, wrong owner, and request forgery.
6. TGG FLOW adapter tests against the real deployed TGG-CS, not only mocks.
7. Separate FreeBuff compatibility test only after FreeBuff confirms that its workers can reach and authenticate to this service.
8. Production approval requires operational owner, SLOs, backup/restore runbook, monitoring, and a reviewed threat model.

## Explicit non-goals

This proposal does not assert that FreeBuff has an API, does not provide a running service, does not prove cross-device locking today, and does not authorize merging or deployment of PR #40. Keep the existing FreeBuff L1 gate blocked until a real FreeBuff-owned provider is verified. If TGG-CS is selected, give it a separate configuration key (for example `TGG_COORDINATION_URL`) and a separately reviewed architecture decision.
