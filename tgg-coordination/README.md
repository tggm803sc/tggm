# TGG Coordination Provider

TGG-owned lease and fencing provider for TGG FLOW and other TGG services.

## Implemented backends

### Shared PostgreSQL mode

Set `TGG_COORDINATION_DATABASE_URL` to enable the shared transactional adapter. The service fails at startup if the PostgreSQL driver or connection is unavailable; it does not fall back to JSON mode.

- Per-resource counter rows are locked with `SELECT ... FOR UPDATE` inside each mutation transaction.
- Acquire, renew, release, idempotency response, and audit writes commit atomically.
- Database time controls lease expiry.
- Fencing tokens remain monotonic across provider-process restarts as long as the shared database and its durable backups are preserved.
- Multiple provider processes can safely contend through the same PostgreSQL database.

### Single-authority JSON mode

When `TGG_COORDINATION_DATABASE_URL` is not set, the service uses the original durable JSON store. One active process is the serialization authority. Multiple HTTP clients may connect to that process, but do not run multiple JSON-mode instances or share the same JSON file between processes.

## Run locally

JSON mode:

```sh
TGG_COORDINATION_TOKEN="$(openssl rand -hex 32)" \
TGG_COORDINATION_STATE=/data/tgg-coordination/state.json \
TGG_COORDINATION_HOST=127.0.0.1 \
TGG_COORDINATION_PORT=10070 \
node tgg-coordination/server.mjs
```

PostgreSQL mode:

```sh
cd tgg-coordination
npm install
TGG_COORDINATION_DATABASE_URL="postgresql://tgg_coordination:URL_ENCODED_PASSWORD@127.0.0.1:5432/tgg_coordination" npm run migrate
TGG_COORDINATION_DATABASE_URL="postgresql://tgg_coordination:URL_ENCODED_PASSWORD@127.0.0.1:5432/tgg_coordination" \
TGG_COORDINATION_TOKEN="$(openssl rand -hex 32)" \
TGG_COORDINATION_HOST=127.0.0.1 TGG_COORDINATION_PORT=10070 \
npm start
```

Use a generated URL-safe password (for example, hexadecimal) or percent-encode special characters in the connection URL. Keep database credentials and the bearer token in the runtime secret store, never in source control or chat.

## Docker Compose

The repository's `deployment/DockerComposeTopology.yml` includes the TGG Coordination service on the private backend network and provisions a dedicated `tgg_coordination` database role/database on first PostgreSQL volume initialization.

For a local development stack, generate them without vendor API keys:

```sh
node scripts/bootstrap-tgg-local-secrets.mjs
docker compose --env-file .env.tgg.local -f deployment/DockerComposeTopology.yml up -d --build
```

The bootstrap generates independent random PostgreSQL administrator, dedicated coordination-role, and internal TGG service credentials. It creates the file with owner-only permissions on POSIX systems, refuses to overwrite an existing file, and the generated `.env.tgg.local` is ignored by Git. It does not print the secret values. For production, use the host's secret manager or deployment secret store rather than this local file.

Provide these environment values to Compose:

- `POSTGRES_PASSWORD`: password for the PostgreSQL bootstrap administrator.
- `TGG_COORDINATION_DB_PASSWORD`: generated URL-safe password for the dedicated coordination database role.
- `TGG_COORDINATION_TOKEN`: generated internal service token of at least 32 characters.

Example generation (keep output in a secret manager or local `.env`, never commit it):

```sh
openssl rand -hex 32
```

The init script runs only when PostgreSQL initializes a new data volume. For an existing volume, create the dedicated role and database manually before starting the coordination container. The service is not published on the host; other containers on `tgg_backend` can reach it at `http://tgg-coordination:10070`.

## API

- `GET /health` — unauthenticated health, including storage mode and an explicit `high_availability: false`.
- `GET /v1/leases` — authenticated provider capability discovery.
- `POST /v1/leases/acquire` — JSON: `resource`, `owner`, optional `ttl_ms`, optional `idempotency_key`.
- `GET /v1/leases/{resource}/status` — authoritative status.
- `POST /v1/leases/{resource}/renew` — JSON: `owner`, `lease_id`, `fencing_token`, optional `ttl_ms`, optional `idempotency_key`.
- `POST /v1/leases/{resource}/release` — JSON: `owner`, `lease_id`, `fencing_token`, optional `idempotency_key`.

All non-health routes require `Authorization: Bearer <TGG_COORDINATION_TOKEN>`.

## Verification

`npm run check:tgg-coordination` runs the JSON provider regressions and the static PostgreSQL schema contract. When `TGG_COORDINATION_TEST_DATABASE_URL` is set and the `pg` dependency is installed, it also starts two independent provider processes against the same database and tests concurrent acquisition, cross-process status, release, fencing-token progression, and cross-process idempotency replay.

GitHub Actions provisions an ephemeral PostgreSQL 16 service, applies the migration, and runs that two-process regression. This proves shared-database coordination across two processes on one CI host; it is not a physical two-host or failover test.

## Production boundary

Shared PostgreSQL mode is implemented and CI-tested, but **high availability is not certified**. A shared database is necessary, not sufficient. Production promotion still requires TLS, authenticated service identity and token rotation, database backup/restore drills, outage/rollback testing, monitoring, a deployed multi-host test, and failover certification. The service intentionally continues to report `high_availability: false`.

The same Compose topology now also starts a TGG FLOW container with a persistent `/data/tgg-flow` volume. TGG FLOW is configured with `TGG_COORDINATION_URL=http://tgg-coordination:10070` and the same internal bearer token, so its L1 lock path uses the TGG-owned provider. Both services stay on the private `tgg_backend` network; TGG FLOW is reachable to peer containers as `http://tgg-flow:10060`. The CI build job builds both service images, while the integration workflow tests the two-process PostgreSQL backend and the FLOW-to-provider protocol.
