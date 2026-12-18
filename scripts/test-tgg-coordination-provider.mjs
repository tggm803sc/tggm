import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { LeaseStore } from '../tgg-coordination/lease-store.mjs';
import { TggCoordinationClient } from '../tgg-coordination/client.mjs';
import { TggCoordinationMutexClient } from '../tgg-flow/tgg-coordination-mutex.mjs';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-coordination-'));
const file = path.join(dir, 'state.json');
let child;
let listener;
async function freePort() {
  listener = net.createServer();
  await new Promise((resolve, reject) => listener.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  listener = null;
  return port;
}
try {
  const store = new LeaseStore({ file });
  await store.init();
  const race = await Promise.all(Array.from({ length: 24 }, (_, i) => store.acquire({ resource: 'project:alpha', owner: 'worker-' + i, ttl_ms: 5000 })));
  assert.equal(race.filter(x => x.ok).length, 1, 'only one concurrent caller may acquire a resource');
  const winner = race.find(x => x.ok).lease;
  assert.equal((await store.status('project:alpha')).status, 'held');
  assert.equal((await store.release({ resource: winner.resource, owner: 'intruder', lease_id: winner.lease_id, fencing_token: winner.fencing_token })).error, 'lease_not_owned');
  assert.equal((await store.renew({ resource: winner.resource, owner: winner.owner, lease_id: winner.lease_id, fencing_token: winner.fencing_token + 1, ttl_ms: 5000 })).error, 'lease_not_owned_or_expired');
  assert.equal((await store.renew({ resource: winner.resource, owner: winner.owner, lease_id: winner.lease_id, fencing_token: winner.fencing_token, ttl_ms: 6000 })).ok, true);
  assert.equal((await store.release({ resource: winner.resource, owner: winner.owner, lease_id: winner.lease_id, fencing_token: winner.fencing_token })).ok, true);
  assert.equal((await store.release({ resource: winner.resource, owner: winner.owner, lease_id: winner.lease_id, fencing_token: winner.fencing_token })).already_released, true);
  const next = await store.acquire({ resource: 'project:alpha', owner: 'worker-next', ttl_ms: 5000 });
  assert.equal(next.lease.fencing_token, winner.fencing_token + 1);
  assert.equal((await store.release({ resource: 'project:alpha', owner: winner.owner, lease_id: winner.lease_id, fencing_token: winner.fencing_token })).error, 'lease_not_owned');
  const restarted = new LeaseStore({ file });
  await restarted.init();
  assert.equal((await restarted.status('project:alpha')).lease.owner, 'worker-next');
  const idem = await restarted.acquire({ resource: 'idem:resource', owner: 'idem-worker', ttl_ms: 5000, idempotency_key: 'request-1' });
  assert.deepEqual(await restarted.acquire({ resource: 'idem:resource', owner: 'idem-worker', ttl_ms: 5000, idempotency_key: 'request-1' }), idem);
  assert.equal((await restarted.acquire({ resource: 'idem:resource', owner: 'other', ttl_ms: 5000, idempotency_key: 'request-1' })).error, 'idempotency_key_reused');

  // Exercise the real HTTP provider from independent client requests.
  const port = await freePort();
  const secret = 'tgg-test-secret-' + 'x'.repeat(48);
  child = spawn(process.execPath, ['tgg-coordination/server.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, TGG_COORDINATION_DATABASE_URL: '', TGG_COORDINATION_TOKEN: secret, TGG_COORDINATION_STATE: path.join(dir, 'http-state.json'), TGG_COORDINATION_HOST: '127.0.0.1', TGG_COORDINATION_PORT: String(port) },
    stdio: 'ignore',
  });
  const base = 'http://127.0.0.1:' + port;
  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw new Error('provider_process_exited_early');
    try {
      const health = await fetch(base + '/health');
      if (health.ok) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(ready, true, 'provider HTTP server must start');
  assert.equal((await fetch(base + '/v1/leases')).status, 401, 'provider must reject unauthenticated requests');
  const headers = { authorization: 'Bearer ' + secret, 'content-type': 'application/json' };
  const client = new TggCoordinationClient({ baseUrl: base, token: secret });
  assert.equal((await client.capabilities()).ok, true);
  const httpRace = await Promise.all(Array.from({ length: 20 }, (_, i) => client.acquire({ resource: 'remote:shared', owner: 'remote-' + i, ttl_ms: 5000 })));
  assert.equal(httpRace.filter(x => x.ok).length, 1, 'HTTP clients must serialize through the authority');
  assert.equal(httpRace.filter(x => x.http_status === 409).length, 19);
  const httpWinner = httpRace.find(x => x.ok).lease;
  assert.equal((await client.status('remote:shared')).lease.lease_id, httpWinner.lease_id);
  assert.equal((await client.renew({ resource: httpWinner.resource, owner: httpWinner.owner, lease_id: httpWinner.lease_id, fencing_token: httpWinner.fencing_token, ttl_ms: 6000 })).ok, true);
  assert.equal((await client.release({ resource: httpWinner.resource, owner: httpWinner.owner, lease_id: httpWinner.lease_id, fencing_token: httpWinner.fencing_token })).ok, true);
  const flowL1 = new TggCoordinationMutexClient({ baseUrl: base, token: secret });
  const flowLease = await flowL1.acquire({ resource: 'tgg-flow:project:adapter-test', owner: 'flow-agent', agentId: 'flow-agent', ttlMs: 5000 });
  assert.equal(flowLease.ok, true, 'TGG FLOW adapter must acquire a TGG provider lease');
  const flowStatus = await flowL1.verify({ resource: 'tgg-flow:project:adapter-test', owner: 'flow-agent' });
  assert.equal(flowStatus.verified && flowStatus.status === 'held' && flowStatus.fence_token === flowLease.fence_token, true);
  assert.equal((await flowL1.release({ resource: 'tgg-flow:project:adapter-test', owner: 'flow-agent', fence_token: flowLease.fence_token })).ok, true);
  console.log('TGG Coordination provider passed: concurrent lease exclusion, authenticated HTTP, ownership, fencing, renew/release, persistence, idempotency.');
} finally {
  if (child && child.exitCode === null) { child.kill('SIGTERM'); await new Promise(resolve => child.once('exit', resolve)); }
  if (listener) await new Promise(resolve => listener.close(resolve));
  await fs.rm(dir, { recursive: true, force: true });
}
