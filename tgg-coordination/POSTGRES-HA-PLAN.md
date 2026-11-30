# TGG Coordination — Shared PostgreSQL Backend Gate

## What is committed

`migrations/001_shared_postgres_schema.sql` defines the durable shared schema for resource fencing counters, active/released leases, idempotency results, and audit events.

This is a **schema foundation only**. The running provider still uses the existing single-authority JSON store. The SQL file has not been applied to a live database, and no PostgreSQL driver/adapter is wired into the service yet.

## Required transaction algorithm

Every acquire, renew, and release must execute in one database transaction. For each resource, create the counter row if missing and lock it with `SELECT ... FOR UPDATE`. This per-resource row is the serialization point shared by all provider instances.

- Acquire checks the idempotency key and fingerprint in the same transaction.
- Acquire evaluates an existing lease using the database clock, not an app-server clock.
- A successful acquire increments the monotonic counter and writes the lease, idempotency response, and audit row before commit.
- Contention is recorded consistently and does not produce a lease.
- Renew and release require the exact resource, owner, lease UUID, and fencing token.
- A stale owner must never overwrite a newer lease.
- A committed response must be replayable after a client retry using the same idempotency key.

## Promotion gates before HA can be claimed

1. Implement a PostgreSQL adapter behind the existing LeaseStore contract.
2. Add a supported driver and explicit configuration; fail closed when PostgreSQL mode is selected but unavailable.
3. Add integration tests against a real PostgreSQL instance, including concurrent acquire from two independent provider processes.
4. Prove monotonically increasing fencing tokens across expiry, restart, and failover.
5. Test database outage, transaction rollback, idempotent retry, backup restore, and migration rollback.
6. Deploy behind TLS with service identity, least-privilege database role, secret rotation, monitoring, and tested backups.
7. Only then expose multi-instance mode and update the provider capability to advertise HA.

## Current production truth

The JSON adapter remains single-authority. Multiple clients may use its HTTP API, but multiple server instances must not share its JSON file or be described as HA. The PostgreSQL schema does not change that status by itself.
