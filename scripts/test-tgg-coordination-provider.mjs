import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { LeaseStore } from '../tgg-coordination/lease-store.mjs';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-coordination-'));
const file = path.join(dir, 'state.json');
try {
  const store = new LeaseStore({ file });
  await store.init();

  const race = await Promise.all(Array.from({ length: 24 }, (_, i) => store.acquire({ resource: 'project:alpha', owner: 'worker-' + i, ttl_ms: 5000 })));
  assert.equal(race.filter(x => x.ok).length, 1, 'only one concurrent caller may acquire a resource');
  const winner = race.find(x => x.ok).lease;
  assert.equal((await store.status('project:alpha')).status, 'held');

  const wrongOwner = await store.release({ resource: winner.resource, owner: 'intruder', lease_id: winner.lease_id, fencing_token: winner.fencing_token });
  assert.equal(wrongOwner.error, 'lease_not_owned');
  const wrongFence = await store.renew({ resource: winner.resource, owner: winner.owner, lease_id: winner.lease_id, fencing_token: winner.fencing_token + 1, ttl_ms: 5000 });
  assert.equal(wrongFence.error, 'lease_not_owned_or_expired');

  const renewed = await store.renew({ resource: winner.resource, owner: winner.owner, lease_id: winner.lease_id, fencing_token: winner.fencing_token, ttl_ms: 6000 });
  assert.equal(renewed.ok, true);
  const released = await store.release({ resource: winner.resource, owner: winner.owner, lease_id: winner.lease_id, fencing_token: winner.fencing_token });
  assert.equal(released.ok, true);
  assert.equal((await store.release({ resource: winner.resource, owner: winner.owner, lease_id: winner.lease_id, fencing_token: winner.fencing_token })).already_released, true);

  const next = await store.acquire({ resource: 'project:alpha', owner: 'worker-next', ttl_ms: 5000 });
  assert.equal(next.ok, true);
  assert.equal(next.lease.fencing_token, winner.fencing_token + 1, 'fencing token must increase monotonically');
  const stale = await store.release({ resource: 'project:alpha', owner: winner.owner, lease_id: winner.lease_id, fencing_token: winner.fencing_token });
  assert.equal(stale.error, 'lease_not_owned');

  const restarted = new LeaseStore({ file });
  await restarted.init();
  const third = await restarted.acquire({ resource: 'project:beta', owner: 'worker-restart', ttl_ms: 5000 });
  assert.equal(third.ok, true, 'state must survive store restart');
  assert.equal((await restarted.status('project:alpha')).lease.owner, 'worker-next');

  const idem = await restarted.acquire({ resource: 'idem:resource', owner: 'idem-worker', ttl_ms: 5000, idempotency_key: 'request-1' });
  const idemReplay = await restarted.acquire({ resource: 'idem:resource', owner: 'idem-worker', ttl_ms: 5000, idempotency_key: 'request-1' });
  assert.deepEqual(idemReplay, idem);
  const reused = await restarted.acquire({ resource: 'idem:resource', owner: 'other', ttl_ms: 5000, idempotency_key: 'request-1' });
  assert.equal(reused.error, 'idempotency_key_reused');

  console.log('TGG Coordination provider tests passed: concurrency, ownership, fencing, renew, release, persistence, idempotency.');
} finally {
  await fs.rm(dir, { recursive: true, force: true });
}
