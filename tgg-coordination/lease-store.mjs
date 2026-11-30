import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_TTL_MS = 60 * 60 * 1000;
const MIN_TTL_MS = 1_000;

function clean(value, label) {
  const result = String(value ?? '').trim();
  if (!/^[A-Za-z0-9._:@/-]{1,160}$/.test(result) || ['__proto__', 'constructor', 'prototype'].includes(result)) throw new Error('invalid_' + label);
  return result;
}

function nowIso(ms = Date.now()) {
  return new Date(ms).toISOString();
}

function initialState() {
  return { version: 1, counters: {}, leases: {}, idempotency: {}, audit: [] };
}

async function atomicWrite(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = file + '.tmp-' + process.pid + '-' + crypto.randomBytes(6).toString('hex');
  const handle = await fs.open(temp, 'wx', 0o600);
  try {
    await handle.writeFile(JSON.stringify(value, null, 2) + '\n', 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
  await fs.rename(temp, file);
  const dir = await fs.open(path.dirname(file), 'r');
  try { await dir.sync(); } finally { await dir.close(); }
}

/**
 * TGG Coordination lease store.
 *
 * One active server process is the serialization authority. It supports
 * multiple remote clients through HTTP, but this JSON backend is NOT a
 * multi-host shared-database implementation and must not be horizontally
 * replicated. Replace the storage adapter with a transactional DB before HA.
 */
export class LeaseStore {
  constructor({ file } = {}) {
    this.file = path.resolve(file || process.env.TGG_COORDINATION_STATE || '/data/tgg-coordination/state.json');
    this.state = null;
    this.queue = Promise.resolve();
  }

  async init() {
    if (this.state) return;
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    try {
      this.state = JSON.parse(await fs.readFile(this.file, 'utf8'));
      if (this.state?.version !== 1 || !this.state.counters || typeof this.state.counters !== 'object' || Array.isArray(this.state.counters) || !this.state.leases || typeof this.state.leases !== 'object' || Array.isArray(this.state.leases)) throw new Error('invalid_state');
      for (const value of Object.values(this.state.counters)) if (!Number.isSafeInteger(value) || value < 0) throw new Error('invalid_state');
      this.state.idempotency ||= {};
      this.state.audit ||= [];
      if (typeof this.state.idempotency !== 'object' || Array.isArray(this.state.idempotency) || !Array.isArray(this.state.audit)) throw new Error('invalid_state');
    } catch (error) {
      if (error.code !== 'ENOENT') throw new Error('coordination_state_corrupt');
      this.state = initialState();
      await atomicWrite(this.file, this.state);
    }
  }

  async mutate(operation) {
    const previous = this.queue;
    let release;
    this.queue = new Promise(resolve => { release = resolve; });
    await previous;
    try {
      await this.init();
      const next = structuredClone(this.state);
      const result = await operation(next);
      next.audit = next.audit.slice(-4999);
      await atomicWrite(this.file, next);
      this.state = next;
      return result;
    } finally {
      release();
    }
  }

  async read(operation) {
    await this.queue;
    await this.init();
    return operation(this.state);
  }

  remember(state, key, operation, payload, result) {
    if (!key) return;
    const fingerprint = crypto.createHash('sha256').update(operation + '\n' + JSON.stringify(payload)).digest('hex');
    state.idempotency[key] = { fingerprint, result, recorded_at: nowIso() };
    const keys = Object.keys(state.idempotency);
    for (const old of keys.slice(0, Math.max(0, keys.length - 2000))) delete state.idempotency[old];
  }

  replay(state, key, operation, payload) {
    if (!key) return null;
    const previous = state.idempotency[key];
    if (!previous) return null;
    const fingerprint = crypto.createHash('sha256').update(operation + '\n' + JSON.stringify(payload)).digest('hex');
    if (previous.fingerprint !== fingerprint) return { ok: false, status: 409, error: 'idempotency_key_reused' };
    return structuredClone(previous.result);
  }

  audit(state, actor, action, resource, outcome, fencingToken = null) {
    state.audit.push({ at: nowIso(), actor, action, resource, outcome, fencing_token: fencingToken });
  }

  async acquire({ resource, owner, ttl_ms = 30000, idempotency_key = null }) {
    resource = clean(resource, 'resource');
    owner = clean(owner, 'owner');
    const ttl = Number(ttl_ms);
    if (!Number.isInteger(ttl) || ttl < MIN_TTL_MS || ttl > MAX_TTL_MS) return { ok: false, status: 400, error: 'ttl_out_of_range' };
    if (idempotency_key != null) idempotency_key = clean(idempotency_key, 'idempotency_key');
    const payload = { resource, owner, ttl_ms: ttl };
    return this.mutate(state => {
      const replay = this.replay(state, idempotency_key, 'acquire', payload);
      if (replay) return replay;
      const current = state.leases[resource];
      const now = Date.now();
      if (current?.status === 'held' && Date.parse(current.expires_at) > now) {
        const result = { ok: false, status: 409, error: 'lease_held', holder: current.owner, expires_at: current.expires_at };
        this.audit(state, owner, 'acquire', resource, 'contended', current.fencing_token);
        this.remember(state, idempotency_key, 'acquire', payload, result);
        return result;
      }
      const token = (state.counters[resource] || 0) + 1;
      state.counters[resource] = token;
      const lease = {
        lease_id: crypto.randomUUID(),
        resource,
        owner,
        fencing_token: token,
        status: 'held',
        acquired_at: nowIso(now),
        expires_at: nowIso(now + ttl),
        ttl_ms: ttl,
      };
      state.leases[resource] = lease;
      const result = { ok: true, lease: structuredClone(lease), server_time: nowIso(now) };
      this.audit(state, owner, 'acquire', resource, 'acquired', token);
      this.remember(state, idempotency_key, 'acquire', payload, result);
      return result;
    });
  }

  async status(resource) {
    resource = clean(resource, 'resource');
    return this.read(state => {
      const lease = state.leases[resource];
      if (!lease || lease.status !== 'held' || Date.parse(lease.expires_at) <= Date.now()) {
        return { ok: true, resource, status: 'free', fencing_token: state.counters[resource] || 0, server_time: nowIso() };
      }
      return { ok: true, resource, status: 'held', lease: structuredClone(lease), server_time: nowIso() };
    });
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
    return this.mutate(state => {
      const replay = this.replay(state, idempotency_key, 'renew', payload);
      if (replay) return replay;
      const lease = state.leases[resource];
      if (!lease || lease.status !== 'held' || lease.lease_id !== lease_id || lease.owner !== owner || lease.fencing_token !== token || Date.parse(lease.expires_at) <= Date.now()) {
        const result = { ok: false, status: 409, error: 'lease_not_owned_or_expired' };
        this.audit(state, owner, 'renew', resource, 'rejected', token);
        this.remember(state, idempotency_key, 'renew', payload, result);
        return result;
      }
      lease.expires_at = nowIso(Date.now() + ttl);
      lease.ttl_ms = ttl;
      const result = { ok: true, lease: structuredClone(lease), server_time: nowIso() };
      this.audit(state, owner, 'renew', resource, 'renewed', token);
      this.remember(state, idempotency_key, 'renew', payload, result);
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
    return this.mutate(state => {
      const replay = this.replay(state, idempotency_key, 'release', payload);
      if (replay) return replay;
      const lease = state.leases[resource];
      if (lease?.lease_id === lease_id && lease.owner === owner && lease.fencing_token === token && lease.status === 'released') {
        const result = { ok: true, already_released: true };
        this.remember(state, idempotency_key, 'release', payload, result);
        return result;
      }
      if (!lease || lease.status !== 'held' || lease.lease_id !== lease_id || lease.owner !== owner || lease.fencing_token !== token) {
        const result = { ok: false, status: 409, error: 'lease_not_owned' };
        this.audit(state, owner, 'release', resource, 'rejected', token);
        this.remember(state, idempotency_key, 'release', payload, result);
        return result;
      }
      lease.status = 'released';
      lease.released_at = nowIso();
      const result = { ok: true, released: true, fencing_token: token };
      this.audit(state, owner, 'release', resource, 'released', token);
      this.remember(state, idempotency_key, 'release', payload, result);
      return result;
    });
  }
}
