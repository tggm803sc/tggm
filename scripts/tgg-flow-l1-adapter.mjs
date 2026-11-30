#!/usr/bin/env node
// FreeBuff L1 installation-mutex adapter.
//
// Contract: docs/tgg-flow/FREEBUFF-L1-MUTEX-CONTRACT.md (version 1.0.0).
//
// The real FreeBuff installation mutex is NOT implemented here. The default
// provider is `unavailable`, which refuses every operation with L1_UNAVAILABLE.
// `test-double` exists to exercise this adapter's own semantics and is never
// reported as integration. `real` is a placeholder that also refuses, so no
// caller can mistake it for a working mutex.
//
// This module never calls TGG FLOW. The critical section is local by design.

import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const L1_CONTRACT_VERSION = '1.0.0';

export const L1_CODES = Object.freeze({
  UNAVAILABLE: 'L1_UNAVAILABLE',
  BUSY: 'L1_BUSY',
  NOT_OWNER: 'L1_NOT_OWNER',
  FENCE_MISMATCH: 'L1_FENCE_MISMATCH',
  EXPIRED: 'L1_EXPIRED',
  INVALID: 'L1_INVALID_REQUEST',
});

const DEFAULT_TTL_MS = 120000;
const MIN_TTL_MS = 1000;

function nowIso() { return new Date().toISOString(); }
function invalid(reason) {
  return { ok: false, state: 'invalid', code: L1_CODES.INVALID, reason };
}
function cleanResource(resource) {
  if (typeof resource !== 'string' || !resource.trim()) return null;
  return resource.trim().replace(/[^a-zA-Z0-9._:@/-]/g, '_').slice(0, 200);
}

// ---------------------------------------------------------------------------
// Provider: unavailable (default, honest)
// ---------------------------------------------------------------------------
function unavailableProvider({ reason = 'freebuff_installation_mutex_not_published' } = {}) {
  const refuse = () => ({ ok: false, state: 'unavailable', code: L1_CODES.UNAVAILABLE, reason, retryable: true });
  return {
    kind: 'unavailable',
    production: false,
    async acquire() { return refuse(); },
    async verify() { return { ...refuse(), verified: false }; },
    async release() { return refuse(); },
    async status() {
      return { ok: false, state: 'unavailable', code: L1_CODES.UNAVAILABLE, reason,
        lock: null, conflicts: [], verification: { verified: false, reason } };
    },
  };
}

// ---------------------------------------------------------------------------
// Provider: real (not implemented; refuses rather than pretending)
// ---------------------------------------------------------------------------
function realProvider() {
  const reason = 'real_provider_not_implemented';
  const refuse = () => ({ ok: false, state: 'unavailable', code: L1_CODES.UNAVAILABLE, reason, retryable: true });
  return {
    kind: 'real',
    production: true,
    async acquire() { return refuse(); },
    async verify() { return { ...refuse(), verified: false }; },
    async release() { return refuse(); },
    async status() {
      return { ok: false, state: 'unavailable', code: L1_CODES.UNAVAILABLE, reason,
        lock: null, conflicts: [], verification: { verified: false, reason } };
    },
  };
}

// ---------------------------------------------------------------------------
// Provider: test-double (local file lock; NOT the production mutex)
// ---------------------------------------------------------------------------
async function testDoubleProvider({ root }) {
  const dir = path.join(root, 'locks');
  await fs.mkdir(dir, { recursive: true });
  // Resource names contain ':' and '/' (e.g. freebuff:install:/opt/x); hash them
  // into a flat filename so the lock cannot escape or need nested directories.
  const fileFor = (resource) => path.join(dir, crypto.createHash('sha256').update(String(resource)).digest('hex').slice(0, 40) + '.json');
  const guardFor = (resource) => path.join(dir, '.guard-' + crypto.createHash('sha256').update(String(resource)).digest('hex').slice(0, 16));

  // Acquisition must be atomic across processes. A write-then-rename lets two
  // contenders both rename over an empty slot and both believe they won, so
  // the read/decide/write sequence runs under an exclusive guard file.
  const takeGuard = async (resource, timeoutMs = 3000) => {
    const guard = guardFor(resource);
    const started = Date.now();
    for (;;) {
      try {
        await fs.writeFile(guard, String(process.pid), { flag: 'wx' });
        return guard;
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        try {
          const st = await fs.stat(guard);
          if (Date.now() - st.mtimeMs > 5000) { await fs.rm(guard, { force: true }); continue; }
        } catch {}
        if (Date.now() - started > timeoutMs) throw new Error('l1_guard_timeout');
        await new Promise((r) => setTimeout(r, 2 + Math.random() * 5));
      }
    }
  };
  const read = async (resource) => {
    try { return JSON.parse(await fs.readFile(fileFor(resource), 'utf8')); } catch { return null; }
  };

  return {
    kind: 'test-double',
    production: false,
    async acquire({ resource, owner, ttl_ms = DEFAULT_TTL_MS }) {
      const name = cleanResource(resource);
      if (!name || !owner) return invalid('resource_and_owner_required');
      const ttl = Math.max(MIN_TTL_MS, Number(ttl_ms) || DEFAULT_TTL_MS);
      const guard = await takeGuard(resource);
      try {
        const existing = await read(resource);
        if (existing && Date.parse(existing.expires_at) > Date.now()) {
          return { ok: false, state: 'held', code: L1_CODES.BUSY, retryable: true,
            holder: { owner: existing.owner, expires_at: existing.expires_at } };
        }
        const lock = {
          resource, owner,
          token: 'l1-' + crypto.randomBytes(12).toString('hex'),
          generation: (existing?.generation || 0) + 1,
          acquired_at: nowIso(),
          expires_at: new Date(Date.now() + ttl).toISOString(),
        };
        await fs.writeFile(fileFor(resource), JSON.stringify(lock));
        return { ok: true, state: 'acquired', lock };
      } finally {
        await fs.rm(guard, { force: true });
      }
    },
    async verify({ resource, token }) {
      const existing = await read(resource);
      if (!existing) return { ok: true, verified: false, code: L1_CODES.NOT_OWNER, reason: 'no_lock_held' };
      if (!token) return { ok: true, verified: false, code: L1_CODES.NOT_OWNER, reason: 'no_token_supplied' };
      if (existing.token !== token) {
        return { ok: true, verified: false, code: L1_CODES.FENCE_MISMATCH, reason: 'token_superseded',
          owner: existing.owner, generation: existing.generation };
      }
      if (Date.parse(existing.expires_at) <= Date.now()) {
        return { ok: true, verified: false, code: L1_CODES.EXPIRED, reason: 'lease_expired',
          owner: existing.owner, expires_at: existing.expires_at };
      }
      return { ok: true, verified: true, reason: 'token_current', owner: existing.owner,
        generation: existing.generation, expires_at: existing.expires_at };
    },
    async release({ resource, token, owner }) {
      const existing = await read(resource);
      if (!existing) return { ok: true, state: 'not_held' };
      if (!token || existing.token !== token) {
        return { ok: false, state: 'rejected', code: L1_CODES.FENCE_MISMATCH,
          reason: 'token_superseded', holder: { owner: existing.owner, expires_at: existing.expires_at } };
      }
      if (owner && existing.owner !== owner) {
        return { ok: false, state: 'rejected', code: L1_CODES.NOT_OWNER, reason: 'owner_mismatch',
          holder: { owner: existing.owner, expires_at: existing.expires_at } };
      }
      await fs.rm(fileFor(resource), { force: true });
      return { ok: true, state: 'released', released: { owner: existing.owner, generation: existing.generation } };
    },
    async status({ resource } = {}) {
      const existing = resource ? await read(resource) : null;
      const expired = existing ? Date.parse(existing.expires_at) <= Date.now() : false;
      return {
        ok: true,
        state: existing ? (expired ? 'expired' : 'held') : 'free',
        lock: existing ? { owner: existing.owner, generation: existing.generation,
          expires_at: existing.expires_at, expired } : null,
        conflicts: existing && !expired ? [{ owner: existing.owner, expires_at: existing.expires_at, reason: 'live_holder' }] : [],
        verification: { verified: false, reason: resource ? 'no_token_supplied' : 'resource_not_supplied' },
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Adapter
// ---------------------------------------------------------------------------
export async function createL1Adapter(options = {}) {
  const providerKind = options.provider || process.env.TGG_L1_PROVIDER || 'unavailable';
  const root = options.root || process.env.TGG_L1_ROOT || path.join(os.tmpdir(), 'tgg-l1');
  let provider;
  if (providerKind === 'test-double') {
    const allowed = options.allowTestDouble === true || process.env.TGG_L1_ALLOW_TEST_DOUBLE === '1';
    if (!allowed) {
      throw new Error('test-double provider requires allowTestDouble or TGG_L1_ALLOW_TEST_DOUBLE=1; it is not the production mutex');
    }
    provider = await testDoubleProvider({ root });
  } else if (providerKind === 'real') {
    provider = realProvider();
  } else if (providerKind === 'unavailable') {
    provider = unavailableProvider();
  } else {
    throw new Error('unknown L1 provider: ' + providerKind);
  }

  const journalPath = options.journalPath || path.join(root, 'journal.jsonl');
  await fs.mkdir(path.dirname(journalPath), { recursive: true });
  const journal = async (event) => {
    await fs.appendFile(journalPath, JSON.stringify({ at: nowIso(), ...event }) + '\n');
  };

  const record = async (event, result) => {
    await journal({ event, ok: result.ok !== false, code: result.code || null, state: result.state || null,
      owner: result.lock?.owner || result.owner || null });
    return result;
  };

  return {
    contractVersion: L1_CONTRACT_VERSION,
    provider: { kind: provider.kind, production: provider.production },
    async acquire(request) { return record('acquire', await provider.acquire(request)); },
    async verify(request) { return record('verify', await provider.verify(request)); },
    async release(request) { return record('release', await provider.release(request)); },
    async status(request = {}) {
      const base = await provider.status(request);
      return {
        ok: base.ok,
        contract_version: L1_CONTRACT_VERSION,
        provider: { kind: provider.kind, production: provider.production },
        resource: request.resource || null,
        state: base.state || 'unavailable',
        lock: base.lock || null,
        conflicts: base.conflicts || [],
        verification: base.verification || { verified: false, reason: 'unknown' },
        journal: { path: journalPath, entries: await countLines(journalPath) },
      };
    },
    journalPath,
  };
}

async function countLines(file) {
  try {
    const text = await fs.readFile(file, 'utf8');
    return text.split('\n').filter(Boolean).length;
  } catch { return 0; }
}

// ---------------------------------------------------------------------------
// Self-check: exercises the contract against the test double only.
// Returns machine-readable results; never claims production integration.
// ---------------------------------------------------------------------------
export async function selfCheckL1Contract({ root } = {}) {
  const base = root || process.env.TGG_CERT_TMP || path.join(os.tmpdir(), 'tgg-l1-selfcheck-' + process.pid);
  await fs.rm(base, { recursive: true, force: true });
  const adapter = await createL1Adapter({ provider: 'test-double', allowTestDouble: true, root: base });
  const resource = 'freebuff:install:/selfcheck';
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

  const acquired = await adapter.acquire({ resource, owner: 'agent-a', ttl_ms: 5000 });
  add('acquire succeeds on a free mutex', acquired.ok && acquired.lock?.token, { generation: acquired.lock?.generation });

  const busy = await adapter.acquire({ resource, owner: 'agent-b', ttl_ms: 5000 });
  add('second acquire is refused with L1_BUSY while a live owner exists',
    !busy.ok && busy.code === L1_CODES.BUSY && busy.holder?.owner === 'agent-a', { code: busy.code });

  const verified = await adapter.verify({ resource, token: acquired.lock.token });
  add('verify accepts the current token', verified.verified === true, verified);

  const wrongToken = await adapter.verify({ resource, token: 'l1-deadbeef' });
  add('verify rejects a superseded token', wrongToken.verified === false && wrongToken.code === L1_CODES.FENCE_MISMATCH, { code: wrongToken.code });

  const stolenRelease = await adapter.release({ resource, token: 'l1-deadbeef', owner: 'agent-b' });
  add('release with a stale token changes nothing',
    !stolenRelease.ok && stolenRelease.code === L1_CODES.FENCE_MISMATCH, { code: stolenRelease.code });

  const statusHeld = await adapter.status({ resource });
  add('status reports holder, generation and a machine-readable state',
    statusHeld.state === 'held' && statusHeld.lock?.owner === 'agent-a' && statusHeld.provider.production === false,
    { state: statusHeld.state, provider: statusHeld.provider });

  const released = await adapter.release({ resource, token: acquired.lock.token, owner: 'agent-a' });
  add('owner release succeeds', released.ok && released.state === 'released', { state: released.state });

  const statusFree = await adapter.status({ resource });
  add('status is free after release', statusFree.state === 'free' && statusFree.conflicts.length === 0, { state: statusFree.state });

  // Honest-unavailable path: the default provider must never report ownership.
  const unavailable = await createL1Adapter({ provider: 'unavailable', root: path.join(base, 'unavail') });
  const refused = await unavailable.acquire({ resource, owner: 'agent-a' });
  const refusedStatus = await unavailable.status({ resource });
  add('default provider refuses with L1_UNAVAILABLE and never claims ownership',
    !refused.ok && refused.code === L1_CODES.UNAVAILABLE && refusedStatus.state === 'unavailable',
    { code: refused.code, state: refusedStatus.state });

  return {
    contract_version: L1_CONTRACT_VERSION,
    provider: 'test-double',
    production: false,
    passed: checks.filter((c) => c.ok).length,
    failed: checks.filter((c) => !c.ok).length,
    checks,
    note: 'test-double only; this is not FreeBuff installation-mutex integration',
  };
}

// ---------------------------------------------------------------------------
// Two-process acquisition race: exactly one winner, across real OS processes.
// ---------------------------------------------------------------------------
export async function checkConcurrentAcquire({ root, rounds = 3 } = {}) {
  const base = root || path.join(os.tmpdir(), 'tgg-l1-race-' + process.pid);
  await fs.rm(base, { recursive: true, force: true });
  await fs.mkdir(base, { recursive: true });
  const adapterUrl = new URL(import.meta.url).href;
  const childFile = path.join(base, 'race-child.mjs');
  await fs.writeFile(childFile, `
import fs from 'node:fs/promises';
import { createL1Adapter } from ${JSON.stringify(adapterUrl)};
const [root, resource, owner, goFile] = process.argv.slice(2);
const adapter = await createL1Adapter({ provider: 'test-double', allowTestDouble: true, root });
for (;;) {
  if (await fs.access(goFile).then(() => true, () => false)) break;
  await new Promise((r) => setTimeout(r, 2));
}
const result = await adapter.acquire({ resource, owner, ttl_ms: 5000 });
process.stdout.write(JSON.stringify({ ok: result.ok, code: result.code || null,
  owner: result.lock?.owner || null, generation: result.lock?.generation ?? null }));
`);

  const runChild = (resource, owner, goFile) => new Promise((resolve) => {
    const child = spawn(process.execPath, [childFile, base, resource, owner, goFile], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => {
      try { resolve({ ...JSON.parse(out.trim()), exit: code }); }
      catch { resolve({ ok: false, parseError: true, exit: code, stderr: err.slice(0, 400) }); }
    });
  });

  const results = [];
  for (let round = 0; round < rounds; round += 1) {
    const goFile = path.join(base, `go-${round}`);
    const resource = 'freebuff:install:/race-' + round;
    const a = runChild(resource, 'proc-a', goFile);
    const b = runChild(resource, 'proc-b', goFile);
    await new Promise((r) => setTimeout(r, 400));
    await fs.writeFile(goFile, 'go');
    const [ra, rb] = await Promise.all([a, b]);
    const winners = [ra, rb].filter((r) => r.ok === true);
    results.push({ round, statuses: [ra, rb].map((r) => ({ ok: r.ok, code: r.code || null, owner: r.owner || null, exit: r.exit })),
      winners: winners.length });
  }
  const failed = results.filter((r) => r.winners !== 1).length;
  return {
    check: 'two-process acquire race',
    rounds,
    exactlyOneWinnerPerRound: failed === 0,
    failedRounds: failed,
    detail: results,
    note: 'test-double only; not production mutex integration',
  };
}

// CLI: `node scripts/tgg-flow-l1-adapter.mjs status` or `selfcheck`
if (import.meta.url === `file://${process.argv[1]}`) {
  const command = process.argv[2] || 'status';
  if (command === 'race') {
    const result = await checkConcurrentAcquire({ routes: undefined });
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    process.exit(result.exactlyOneWinnerPerRound ? 0 : 1);
  }
  if (command === 'selfcheck') {
    const result = await selfCheckL1Contract({});
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    process.exit(result.failed === 0 ? 0 : 1);
  }
  const adapter = await createL1Adapter({});
  const status = await adapter.status({ resource: process.argv[3] || null });
  process.stdout.write(JSON.stringify(status, null, 2) + '\n');
  process.exit(status.state === 'unavailable' ? 2 : 0);
}
