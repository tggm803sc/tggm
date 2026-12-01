import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-flow-coordination-e2e-'));
const children = [];
async function freePort() {
  const listener = net.createServer();
  await new Promise((resolve, reject) => listener.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  return port;
}
async function waitFor(url, child, expectedService) {
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('service_process_exited_early');
    try {
      const response = await fetch(url);
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.service === expectedService) return data;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('service_start_timeout: ' + url);
}
async function stop(child) {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  await new Promise(resolve => child.once('exit', resolve));
}
try {
  const coordinationPort = await freePort();
  let flowPort = await freePort();
  while (flowPort === coordinationPort) flowPort = await freePort();
  const secret = 'tgg-flow-e2e-' + 'z'.repeat(48);
  const coordinationUrl = 'http://127.0.0.1:' + coordinationPort;
  const flowUrl = 'http://127.0.0.1:' + flowPort;
  const baseEnv = { ...process.env, TGG_COORDINATION_TOKEN: secret, TGG_COORDINATION_HOST: '127.0.0.1' };

  const coordination = spawn(process.execPath, ['tgg-coordination/server.mjs'], {
    cwd: process.cwd(),
    env: { ...baseEnv, TGG_COORDINATION_STATE: path.join(dir, 'coordination.json'), TGG_COORDINATION_PORT: String(coordinationPort) },
    stdio: 'ignore',
  });
  children.push(coordination);
  await waitFor(coordinationUrl + '/health', coordination, 'tgg-coordination');

  const flow = spawn(process.execPath, ['tgg-flow/server.mjs'], {
    cwd: process.cwd(),
    env: {
      ...baseEnv,
      TGG_COORDINATION_URL: coordinationUrl,
      TGG_FLOW_ROOT: path.join(dir, 'flow'),
      TGG_FLOW_HOST: '127.0.0.1',
      TGG_FLOW_PORT: String(flowPort),
    },
    stdio: 'ignore',
  });
  children.push(flow);
  await waitFor(flowUrl + '/health', flow, 'tgg-flow');

  const resource = 'integration:joint-lock';
  const agentId = 'integration-agent';
  const registered = await fetch(flowUrl + '/v1/flow/agents', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: agentId, name: 'TGG Coordination Integration Agent', agent_type: 'test', capabilities: ['coordination'] }),
  });
  const registeredData = await registered.json();
  assert.equal(registered.status, 201, 'integration agent must register before permissions are granted: ' + JSON.stringify(registeredData));
  const permission = await fetch(flowUrl + '/v1/flow/permissions/grant', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agent_id: agentId, resource, action: 'manage', effect: 'allow' }),
  });
  assert.equal(permission.status, 201, 'integration agent must receive explicit L2 manage permission');
  const acquiredResponse = await fetch(flowUrl + '/v1/flow/coordination/acquire-joint-lock', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ resource, agent_id: agentId, ttl_ms: 10000, reason: 'TGG Coordination end-to-end certification test' }),
  });
  const acquired = await acquiredResponse.json();
  assert.equal(acquiredResponse.status, 200, JSON.stringify(acquired));
  assert.equal(acquired.ok, true);
  assert.equal(acquired.locks.external_mutex.source, 'tgg-coordination');
  assert.equal(acquired.locks.external_mutex.holder, agentId);

  const releasedResponse = await fetch(flowUrl + '/v1/flow/coordination/release-joint-lock', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      resource,
      agent_id: agentId,
      fence_token: acquired.locks.tgg_flow_project_lock.fence_token,
      l1_fence_token: acquired.locks.external_mutex.fence_token,
    }),
  });
  const released = await releasedResponse.json();
  assert.equal(releasedResponse.status, 200, JSON.stringify(released));
  assert.equal(released.ok, true);
  assert.equal(released.locks.external_mutex.status, 'released');
  assert.equal(released.locks.tgg_flow_project_lock.status, 'released');

  const status = await fetch(coordinationUrl + '/v1/leases/' + encodeURIComponent(resource) + '/status', {
    headers: { authorization: 'Bearer ' + secret },
  }).then(response => response.json());
  assert.equal(status.status, 'free');
  console.log('TGG FLOW + TGG Coordination end-to-end passed: L1 acquire, L2 acquire, verified joint release, and provider reports free.');
} finally {
  for (const child of children.reverse()) await stop(child);
  await fs.rm(dir, { recursive: true, force: true });
}
