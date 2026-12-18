import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import crypto from 'node:crypto';

const databaseUrl = process.env.TGG_COORDINATION_TEST_DATABASE_URL;
if (!databaseUrl) {
  console.log('TGG Coordination PostgreSQL multi-process regression skipped (TGG_COORDINATION_TEST_DATABASE_URL not set)');
  process.exit(0);
}

const root = process.cwd();
const token = crypto.randomBytes(32).toString('hex');
async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function waitFor(url, child) {
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw new Error('coordination_child_exited_' + child.exitCode);
    try {
      const response = await fetch(url);
      if (response.ok) return response;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 125));
  }
  throw new Error('coordination_child_start_timeout');
}
function start(port) {
  const child = spawn(process.execPath, ['tgg-coordination/server.mjs'], {
    cwd: root,
    env: {
      ...process.env,
      TGG_COORDINATION_DATABASE_URL: databaseUrl,
      TGG_COORDINATION_TOKEN: token,
      TGG_COORDINATION_HOST: '127.0.0.1',
      TGG_COORDINATION_PORT: String(port),
      TGG_COORDINATION_STATE: '/tmp/tgg-coordination-unused-' + port + '.json',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk.toString(); });
  child.stderr.on('data', chunk => { output += chunk.toString(); });
  child.testOutput = () => output;
  return child;
}
async function request(base, route, { method = 'GET', body } = {}) {
  const response = await fetch(base + route, {
    method,
    headers: { authorization: 'Bearer ' + token, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, data: await response.json() };
}

const ports = [await freePort(), await freePort()];
assert.notEqual(ports[0], ports[1]);
const children = ports.map(start);
const bases = ports.map(port => 'http://127.0.0.1:' + port);
try {
  for (let i = 0; i < children.length; i++) {
    const health = await waitFor(bases[i] + '/health', children[i]);
    const data = await health.json();
    assert.equal(data.storage_mode, 'postgresql-shared-transactional');
    assert.equal(data.shared_storage, true);
    assert.equal(data.high_availability, false, 'shared storage is not proof of deployed HA');
  }

  const resource = 'pg-e2e-' + crypto.randomUUID();
  const attempts = await Promise.all(bases.map(base => request(base, '/v1/leases/acquire', {
    method: 'POST', body: { resource, owner: 'worker-' + base.slice(-5), ttl_ms: 30000 },
  })));
  assert.equal(attempts.filter(x => x.status === 200 && x.data.ok).length, 1, 'only one of two independent provider processes may acquire');
  assert.equal(attempts.filter(x => x.status === 409 && x.data.error === 'lease_held').length, 1);
  const winnerIndex = attempts.findIndex(x => x.data.ok);
  const lease = attempts[winnerIndex].data.lease;
  const otherIndex = winnerIndex === 0 ? 1 : 0;
  const observed = await request(bases[otherIndex], '/v1/leases/' + encodeURIComponent(resource) + '/status');
  assert.equal(observed.data.status, 'held');
  assert.equal(observed.data.lease.lease_id, lease.lease_id);

  const rejectedRenew = await request(bases[otherIndex], '/v1/leases/' + encodeURIComponent(resource) + '/renew', {
    method: 'POST',
    body: { owner: 'impostor', lease_id: lease.lease_id, fencing_token: lease.fencing_token, ttl_ms: 60000 },
  });
  assert.equal(rejectedRenew.status, 409, 'renewal must remain owner-bound');
  const renewed = await request(bases[otherIndex], '/v1/leases/' + encodeURIComponent(resource) + '/renew', {
    method: 'POST',
    body: { owner: lease.owner, lease_id: lease.lease_id, fencing_token: lease.fencing_token, ttl_ms: 60000 },
  });
  assert.equal(renewed.status, 200);
  assert.equal(renewed.data.lease.ttl_ms, 60000);

  const released = await request(bases[otherIndex], '/v1/leases/' + encodeURIComponent(resource) + '/release', {
    method: 'POST',
    body: { owner: lease.owner, lease_id: lease.lease_id, fencing_token: lease.fencing_token },
  });
  assert.equal(released.status, 200);
  assert.equal(released.data.released, true);

  const reacquired = await request(bases[otherIndex], '/v1/leases/acquire', {
    method: 'POST', body: { resource, owner: 'successor', ttl_ms: 30000 },
  });
  assert.equal(reacquired.status, 200);
  assert.equal(reacquired.data.lease.fencing_token, lease.fencing_token + 1);

  const idemResource = 'pg-idem-' + crypto.randomUUID();
  const idemBody = { resource: idemResource, owner: 'idempotent-worker', ttl_ms: 30000, idempotency_key: 'idem-' + crypto.randomUUID() };
  const first = await request(bases[0], '/v1/leases/acquire', { method: 'POST', body: idemBody });
  const replay = await request(bases[1], '/v1/leases/acquire', { method: 'POST', body: idemBody });
  assert.equal(first.status, 200);
  assert.equal(replay.status, 200);
  assert.equal(replay.data.lease.lease_id, first.data.lease.lease_id, 'idempotency replay must work across provider processes');

  console.log('TGG Coordination shared PostgreSQL multi-process regression passed (two independent provider processes; one CI host)');
} catch (error) {
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
  throw new Error(error.message + '\n' + children.map((child, i) => 'provider-' + i + ':\n' + child.testOutput()).join('\n'));
} finally {
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
}
