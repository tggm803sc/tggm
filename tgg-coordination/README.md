# TGG Coordination Provider v1

TGG-owned coordination provider for TGG FLOW and other TGG services.

## First implementation status

- Durable state file with atomic replacement and fsync.
- Single active server process serializes mutations; multiple independent HTTP clients can contend through that authority.
- Atomic acquire, per-resource monotonic fencing tokens, server-clock TTL, renew, owner/lease/token-bound release, idempotency keys, and bounded audit history.
- Bearer authentication required for all non-health routes. Generate a random secret of at least 32 characters and supply it as `TGG_COORDINATION_TOKEN`; this is an internal TGG service credential, not a vendor API key.
- Defaults to loopback `127.0.0.1:10070`; explicitly configure network binding and TLS/reverse proxy before remote device access.

## Run

```sh
TGG_COORDINATION_TOKEN="$(openssl rand -hex 32)" \
TGG_COORDINATION_STATE=/data/tgg-coordination/state.json \
TGG_COORDINATION_HOST=127.0.0.1 \
TGG_COORDINATION_PORT=10070 \
node tgg-coordination/server.mjs
```

## API

- `GET /health` — unauthenticated health.
- `GET /v1/leases` — authenticated provider capability discovery.
- `POST /v1/leases/acquire` — JSON: `resource`, `owner`, optional `ttl_ms`, optional `idempotency_key`.
- `GET /v1/leases/{resource}/status` — authoritative status.
- `POST /v1/leases/{resource}/renew` — JSON: `owner`, `lease_id`, `fencing_token`, optional `ttl_ms`, optional `idempotency_key`.
- `POST /v1/leases/{resource}/release` — JSON: `owner`, `lease_id`, `fencing_token`, optional `idempotency_key`.

All non-health routes require `Authorization: Bearer <TGG_COORDINATION_TOKEN>`.

## Explicit deployment boundary

This first backend is a **single-authority** provider. Multiple devices can connect to the same running service, but do not run multiple replicas against separate JSON files or a shared network filesystem and assume distributed consensus. HA/multi-host operation requires a transactional shared database adapter with fencing counters preserved across failover and restore. This version is not yet wired into TGG FLOW's L1 adapter and is not yet certified for production or cross-device use. No FreeBuff provider ownership is claimed.
