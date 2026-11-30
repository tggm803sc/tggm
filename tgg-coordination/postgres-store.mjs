import crypto from 'node:crypto';

const MAX_TTL_MS = 60 * 60 * 1000;
const MIN_TTL_MS = 1_000;

function clean(value, label) {
  const result = String(value ?? '').trim();
  if (!/^[A-Za-z0-9._:@/-]{1,160}$/.test(result) || ['__proto__', 'constructor', 'prototype'].includes(result)) {
    throw new Error('invalid_' + label);
  }
  return result;
}
function fingerprint(operation, payload) {
  return crypto.createHash('sha256').update(operation + '\n' + JSON.stringify(payload)).digest('hex');
}
function iso(value) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
function leaseFrom(row) {
  return {
    lease_id: row.lease_id,
    resource: row.resource,
    owner: row.owner,
    fencing_token: Number(row.fencing_token),
    status: row.status,
    acquired_at: iso(row.acquired_at),
    expires_at: iso(row.expires_at),
    ttl_ms: Number(row.ttl_ms),
    ...(row.released_at ? { released_at: iso(row.released_at) } : {}),
  };
}

/**
 * Shared PostgreSQL implementation of the TGG Coordination lease-store contract.
 * Each mutation locks the per-resource counter row, making that row the
 * serialization point shared by every provider process using this database.
 */
export class PostgresLeaseStore {
  constructor(pool) {
    if (!pool || typeof pool.connect !== 'function' || typeof pool.query !== 'function') throw new Error('postgres_pool_required');
    this.pool = pool;
    this.storageMode = 'postgresql-shared-transactional';
  }

  static async connect({ connectionString = process.env.TGG_COORDINATION_DATABASE_URL, max = 10 } = {}) {
    if (!connectionString) throw new Error('tgg_coordination_database_url_required');
    const { Pool } = await import('pg');
    return new PostgresLeaseStore(new Pool({ connectionString, max }));
  }

  async init() {
    await this.pool.query('SELECT 1');
  }

  async close() {
    await this.pool.end();
  }

  async transaction(operation) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await operation(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch {}
      throw error;
    } finally {
      client.release();
    }
  }

  async lockResource(client, resource) {
    await client.query(
      'INSERT INTO tgg_coordination_resource_counters (resource) VALUES ($1) ON CONFLICT (resource) DO NOTHING',
      [resource],
    );
    await client.query(
      'SELECT fencing_token FROM tgg_coordination_resource_counters WHERE resource = $1 FOR UPDATE',
      [resource],
    );
  }

  async lockIdempotency(client, key) {
    if (key) await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [key]);
  }

  async replay(client, key, operation, payload) {
    if (!key) return null;
    const result = await client.query(
      'SELECT operation, fingerprint, result FROM tgg_coordination_idempotency WHERE idempotency_key = $1',
      [key],
    );
    if (!result.rowCount) return null;
    const row = result.rows[0];
    if (row.operation !== operation || row.fingerprint !== fingerprint(operation, payload)) {
      return { ok: false, status: 409, error: 'idempotency_key_reused' };
    }
    return row.result;
  }

  async remember(client, key, operation, payload, result) {
    if (!key) return;
    await client.query(
      `INSERT INTO tgg_coordination_idempotency
        (idempotency_key, operation, fingerprint, result)
       VALUES ($1, $2, $3, $4::jsonb)`,
      [key, operation, fingerprint(operation, payload), JSON.stringify(result)],
    );
    await client.query(
      `DELETE FROM tgg_coordination_idempotency
       WHERE idempotency_key IN (
         SELECT idempotency_key FROM tgg_coordination_idempotency
         ORDER BY recorded_at DESC OFFSET 2000
       )`,
    );
  }

  async audit(client, actor, action, resource, outcome, token = null) {
    await client.query(
      'INSERT INTO tgg_coordination_audit (actor, action, resource, outcome, fencing_token) VALUES ($1, $2, $3, $4, $5)',
      [actor, action, resource, outcome, token],
    );
  }

  async acquire({ resource, owner, ttl_ms = 30000, idempotency_key = null }) {
    resource = clean(resource, 'resource');
    owner = clean(owner, 'owner');
    const ttl = Number(ttl_ms);
    if (!Number.isInteger(ttl) || ttl < MIN_TTL_MS || ttl > MAX_TTL_MS) return { ok: false, status: 400, error: 'ttl_out_of_range' };
    if (idempotency_key != null) idempotency_key = clean(idempotency_key, 'idempotency_key');
    const payload = { resource, owner, ttl_ms: ttl };

    return this.transaction(async client => {
      await this.lockIdempotency(client, idempotency_key);
      const replay = await this.replay(client, idempotency_key, 'acquire', payload);
      if (replay) return replay;
      await this.lockResource(client, resource);

      const current = await client.query(
        `SELECT *, clock_timestamp() AS db_now
         FROM tgg_coordination_leases
         WHERE resource = $1 FOR UPDATE`,
        [resource],
      );
      if (current.rowCount && current.rows[0].status === 'held' &&
          new Date(current.rows[0].expires_at).getTime() > new Date(current.rows[0].db_now).getTime()) {
        const row = current.rows[0];
        const result = { ok: false, status: 409, error: 'lease_held', holder: row.owner, expires_at: iso(row.expires_at) };
        await this.audit(client, owner, 'acquire', resource, 'contended', row.fencing_token);
        await this.remember(client, idempotency_key, 'acquire', payload, result);
        return result;
      }

      const counter = await client.query(
        'UPDATE tgg_coordination_resource_counters SET fencing_token = fencing_token + 1, updated_at = clock_timestamp() WHERE resource = $1 RETURNING fencing_token',
        [resource],
      );
      const token = Number(counter.rows[0].fencing_token);
      const leaseId = crypto.randomUUID();
      const inserted = await client.query(
        `INSERT INTO tgg_coordination_leases
          (resource, lease_id, owner, fencing_token, status, acquired_at, expires_at, ttl_ms)
         VALUES ($1, $2::uuid, $3, $4, 'held', clock_timestamp(),
                 clock_timestamp() + ($5::int * interval '1 millisecond'), $5)
         ON CONFLICT (resource) DO UPDATE SET
           lease_id = EXCLUDED.lease_id, owner = EXCLUDED.owner,
           fencing_token = EXCLUDED.fencing_token, status = 'held',
           acquired_at = EXCLUDED.acquired_at, expires_at = EXCLUDED.expires_at,
           released_at = NULL, ttl_ms = EXCLUDED.ttl_ms
         RETURNING *`,
        [resource, leaseId, owner, token, ttl],
      );
      const result = { ok: true, lease: leaseFrom(inserted.rows[0]), server_time: new Date().toISOString() };
      await this.audit(client, owner, 'acquire', resource, 'acquired', token);
      await this.remember(client, idempotency_key, 'acquire', payload, result);
      return result;
    });
  }

  async status(resource) {
    resource = clean(resource, 'resource');
    const result = await this.pool.query(
      `SELECT l.*, c.fencing_token AS current_fencing_token,
              clock_timestamp() AS db_now
       FROM tgg_coordination_resource_counters c
       LEFT JOIN tgg_coordination_leases l ON l.resource = c.resource
       WHERE c.resource = $1`,
      [resource],
    );
    if (!result.rowCount) return { ok: true, resource, status: 'free', fencing_token: 0, server_time: new Date().toISOString() };
    const row = result.rows[0];
    if (!row.lease_id || row.status !== 'held' ||
        new Date(row.expires_at).getTime() <= new Date(row.db_now).getTime()) {
      return { ok: true, resource, status: 'free', fencing_token: Number(row.current_fencing_token), server_time: iso(row.db_now) };
    }
    return { ok: true, resource, status: 'held', lease: leaseFrom(row), server_time: iso(row.db_now) };
  }

  async renew({ resource, owner, lease_id, fencing_token, ttl_ms = 30000, idempotency_key = null }) {
    resource = clean(resource, 'resource');
    owner = clean(owner, 'owner');
    lease_id = clean(lease_id, 'lease_id');
    const token = Number(fencing_token);
    const ttl = Number(ttl_ms);
    if (!Number.isSafeInteger(token) || token < 1) return { ok: false, status: 400, error: 'invalid_fencing_token' };
    if (!Number.isInteger(ttl) || ttl < MIN_TTL_MS || ttl > MAX_TTL_MS) return { ok: false, status: 400, error: 'ttl_out_of_range' };
    if (idempotency_key != null) idempotency_key = clean(idempotency_key, 'idempotency_key');
    const payload = { resource, owner, lease_id, fencing_token: token, ttl_ms: ttl };

    return this.transaction(async client => {
      await this.lockIdempotency(client, idempotency_key);
      const replay = await this.replay(client, idempotency_key, 'renew', payload);
      if (replay) return replay;
      await this.lockResource(client, resource);
      const updated = await client.query(
        `UPDATE tgg_coordination_leases
         SET expires_at = clock_timestamp() + ($6::int * interval '1 millisecond'), ttl_ms = $6
         WHERE resource = $1 AND owner = $2 AND lease_id = $3::uuid
           AND fencing_token = $4 AND status = 'held' AND expires_at > clock_timestamp()
         RETURNING *`,
        [resource, owner, lease_id, token, ttl, ttl],
      );
      if (!updated.rowCount) {
        const result = { ok: false, status: 409, error: 'lease_not_owned_or_expired' };
        await this.audit(client, owner, 'renew', resource, 'rejected', token);
        await this.remember(client, idempotency_key, 'renew', payload, result);
        return result;
      }
      const result = { ok: true, lease: leaseFrom(updated.rows[0]), server_time: new Date().toISOString() };
      await this.audit(client, owner, 'renew', resource, 'renewed', token);
      await this.remember(client, idempotency_key, 'renew', payload, result);
      return result;
    });
  }

  async release({ resource, owner, lease_id, fencing_token, idempotency_key = null }) {
    resource = clean(resource, 'resource');
    owner = clean(owner, 'owner');
    lease_id = clean(lease_id, 'lease_id');
    const token = Number(fencing_token);
    if (!Number.isSafeInteger(token) || token < 1) return { ok: false, status: 400, error: 'invalid_fencing_token' };
    if (idempotency_key != null) idempotency_key = clean(idempotency_key, 'idempotency_key');
    const payload = { resource, owner, lease_id, fencing_token: token };

    return this.transaction(async client => {
      await this.lockIdempotency(client, idempotency_key);
      const replay = await this.replay(client, idempotency_key, 'release', payload);
      if (replay) return replay;
      await this.lockResource(client, resource);
      const selected = await client.query(
        'SELECT * FROM tgg_coordination_leases WHERE resource = $1 FOR UPDATE',
        [resource],
      );
      const row = selected.rows[0];
      if (row && row.lease_id === lease_id && row.owner === owner &&
          Number(row.fencing_token) === token && row.status === 'released') {
        const result = { ok: true, already_released: true };
        await this.remember(client, idempotency_key, 'release', payload, result);
        return result;
      }
      if (!row || row.status !== 'held' || row.lease_id !== lease_id ||
          row.owner !== owner || Number(row.fencing_token) !== token) {
        const result = { ok: false, status: 409, error: 'lease_not_owned' };
        await this.audit(client, owner, 'release', resource, 'rejected', token);
        await this.remember(client, idempotency_key, 'release', payload, result);
        return result;
      }
      const updated = await client.query(
        `UPDATE tgg_coordination_leases SET status = 'released', released_at = clock_timestamp()
         WHERE resource = $1 RETURNING fencing_token`,
        [resource],
      );
      const result = { ok: true, released: true, fencing_token: Number(updated.rows[0].fencing_token) };
      await this.audit(client, owner, 'release', resource, 'released', token);
      await this.remember(client, idempotency_key, 'release', payload, result);
      return result;
    });
  }
}
