# TGG Coordination — Shared PostgreSQL Backend and HA Gate

## Implemented in this branch

- `migrations/001_shared_postgres_schema.sql`: shared tables for resource fencing counters, leases, idempotency results, and audit events.
- `postgres-store.mjs`: PostgreSQL implementation of the existing lease-store contract. Every mutation locks a per-resource counter row inside a transaction; lease, idempotency, and audit changes commit together.
- `migrate.mjs`: explicit migration runner.
- `TGG_COORDINATION_DATABASE_URL`: explicit backend selection. If configured, PostgreSQL connection failure prevents startup; there is no fallback to JSON.
- `Dockerfile` and `deployment/DockerComposeTopology.yml`: private-network provider container connected to the TGG PostgreSQL service, with a dedicated coordination database role/database on first volume initialization.
- GitHub Actions provisions ephemeral PostgreSQL 16, applies the schema, and runs two separate coordination server processes against the same database.

## Transaction algorithm

Every acquire, renew, and release executes in one database transaction. For each resource, create the counter row if missing and lock it with `SELECT ... FOR UPDATE`. This per-resource row is the serialization point shared by every provider process using the database.

- Acquire checks the idempotency key and fingerprint in the same transaction.
- Acquire evaluates an existing lease using the database clock, not an app-server clock.
- A successful acquire increments the monotonic counter and writes the lease, idempotency response, and audit row before commit.
- Contention is recorded consistently and does not produce a lease.
- Renew and release require the exact resource, owner, lease UUID, and fencing token.
- A stale owner cannot overwrite a newer lease.
- A committed response can be replayed after a client retry using the same idempotency key.

## What CI proves

The integration test starts two independent Node provider processes, each with its own PostgreSQL connection pool and HTTP port, against one ephemeral PostgreSQL service. It proves:

1. Two concurrent acquire requests for one resource produce exactly one winner.
2. The second process sees the winner's held lease.
3. The second process can release that exact lease.
4. The next acquisition receives the next fencing token.
5. An idempotent acquire replay routed to the other process returns the original lease.

This is a two-process test on one CI host. It is not a physical two-host, network-partition, failover, or production restore test.

## Remaining gates before HA can be claimed

1. Deploy at least two provider hosts against the same protected PostgreSQL service behind a TLS endpoint.
2. Implement and verify service identity, least-privilege credential provisioning, token rotation, and authorization policy.
3. Test database outage, transaction rollback, process crash, network partition, and retry behavior.
4. Prove fencing-token continuity across database backup restore and a real failover procedure.
5. Add monitoring/alerting for database health, lease contention, expired leases, and provider availability.
6. Run a physical multi-host contention test and record its evidence.
7. Review database capacity, connection-pool limits, migration rollback, backup retention, and restore objectives.

## Current production truth

The shared PostgreSQL adapter is implemented and its two-process integration test is part of CI. The JSON adapter remains single-authority. The PostgreSQL mode supports multiple processes sharing one transactional database, but production deployment, physical multi-host verification, and failover certification are still outstanding. The provider continues to report `high_availability: false`.
