-- TGG Coordination shared-storage foundation.
-- PostgreSQL 14+. This migration defines storage only; it does not enable HA
-- until a transactional adapter, deployment, and multi-host tests are complete.

CREATE TABLE IF NOT EXISTS tgg_coordination_resource_counters (
  resource text PRIMARY KEY,
  fencing_token bigint NOT NULL DEFAULT 0 CHECK (fencing_token >= 0),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS tgg_coordination_leases (
  resource text PRIMARY KEY REFERENCES tgg_coordination_resource_counters(resource),
  lease_id uuid NOT NULL UNIQUE,
  owner text NOT NULL,
  fencing_token bigint NOT NULL CHECK (fencing_token > 0),
  status text NOT NULL CHECK (status IN ('held', 'released')),
  acquired_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  released_at timestamptz,
  ttl_ms integer NOT NULL CHECK (ttl_ms BETWEEN 1000 AND 3600000),
  CHECK (expires_at > acquired_at),
  CHECK ((status = 'released' AND released_at IS NOT NULL) OR status = 'held')
);

CREATE INDEX IF NOT EXISTS tgg_coordination_leases_expiry_idx
  ON tgg_coordination_leases (expires_at)
  WHERE status = 'held';

CREATE TABLE IF NOT EXISTS tgg_coordination_idempotency (
  idempotency_key text PRIMARY KEY,
  operation text NOT NULL CHECK (operation IN ('acquire', 'renew', 'release')),
  fingerprint char(64) NOT NULL,
  result jsonb NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS tgg_coordination_idempotency_recorded_idx
  ON tgg_coordination_idempotency (recorded_at);

CREATE TABLE IF NOT EXISTS tgg_coordination_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor text NOT NULL,
  action text NOT NULL,
  resource text NOT NULL,
  outcome text NOT NULL,
  fencing_token bigint
);

CREATE INDEX IF NOT EXISTS tgg_coordination_audit_resource_time_idx
  ON tgg_coordination_audit (resource, recorded_at DESC);

-- Adapter transaction contract:
-- 1. BEGIN.
-- 2. INSERT the resource counter if absent, then SELECT its row FOR UPDATE.
-- 3. Read/lock the lease row; evaluate expiry using database clock_timestamp().
-- 4. Check idempotency fingerprint within the same transaction.
-- 5. Increment the counter and write lease + idempotency + audit atomically.
-- 6. COMMIT before returning success. Never acquire a lease from a read-only
--    status result, and never reuse a fencing token after release/expiry.
-- Every adapter instance must use this same database as the serialization
-- authority. Do not point multiple instances at local JSON files.
