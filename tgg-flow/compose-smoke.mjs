import assert from 'node:assert/strict';

const flow = process.env.TGG_FLOW_SMOKE_URL || 'http://127.0.0.1:10060';
const coordination = process.env.TGG_COORDINATION_SMOKE_URL || 'http://tgg-coordination:10070';
const token = process.env.TGG_COORDINATION_TOKEN;
assert.ok(token && token.length >= 32, 'TGG_COORDINATION_TOKEN must be present');

async function call(base, route, { method = 'GET', body, authenticated = false } = {}) {
  const response = await fetch(base + route, { signal: AbortSignal.timeout(8000),
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(authenticated ? { authorization: 'Bearer ' + token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, data: await response.json() };
}

const [flowHealth, provider] = await Promise.all([
  call(flow, '/health'),
  call(coordination, '/v1/leases', { authenticated: true }),
]);
assert.equal(flowHealth.status, 200);
assert.equal(flowHealth.data.service, 'tgg-flow');
assert.equal(provider.status, 200);
assert.equal(provider.data.storage_mode, 'postgresql-shared-transactional');
assert.equal(provider.data.shared_storage, true);
assert.equal(provider.data.high_availability, false);

const agentId = 'compose-smoke-agent';
const resource = 'compose-smoke:' + Date.now();
const registered = await call(flow, '/v1/flow/agents', {
  method: 'POST',
  body: { id: agentId, name: 'TGG Compose Smoke Agent', agent_type: 'test', capabilities: ['coordination'] },
});
assert.equal(registered.status, 201, JSON.stringify(registered.data));

const permission = await call(flow, '/v1/flow/permissions/grant', {
  method: 'POST',
  body: { agent_id: agentId, resource, action: 'manage', effect: 'allow' },
});
assert.equal(permission.status, 201, JSON.stringify(permission.data));

const acquired = await call(flow, '/v1/flow/coordination/acquire-joint-lock', {
  method: 'POST',
  body: { resource, agent_id: agentId, ttl_ms: 15000, reason: 'Compose runtime smoke test' },
});
assert.equal(acquired.status, 200, JSON.stringify(acquired.data));
assert.equal(acquired.data.ok, true);
assert.equal(acquired.data.locks.external_mutex.source, 'tgg-coordination');

const released = await call(flow, '/v1/flow/coordination/release-joint-lock', {
  method: 'POST',
  body: {
    resource,
    agent_id: agentId,
    fence_token: acquired.data.locks.tgg_flow_project_lock.fence_token,
    l1_fence_token: acquired.data.locks.external_mutex.fence_token,
  },
});
assert.equal(released.status, 200, JSON.stringify(released.data));
assert.equal(released.data.ok, true);

const finalStatus = await call(coordination, '/v1/leases/' + encodeURIComponent(resource) + '/status', { authenticated: true });
assert.equal(finalStatus.status, 200);
assert.equal(finalStatus.data.status, 'free');
console.log('TGG Compose smoke passed: PostgreSQL-backed provider, TGG FLOW container, L1/L2 joint lock, verified release.');
