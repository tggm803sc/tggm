#!/usr/bin/env node
// TGG FLOW D1 regression: refused executions must not persist idempotency
// state, and the exact same request must succeed after contention clears.

import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const PORT = 10063;
const BASE = `http://127.0.0.1:${PORT}`;
const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-flow-d1-'));
const PROJECT = 'd1-refusal-retry';
const RESOURCE = 'tgg-world:' + PROJECT;
const INSTRUCTION = 'D1 refusal retry regression';
const IDEM_KEY = 'tgg-flow:execute:' + PROJECT + ':' + INSTRUCTION.replace(/[^a-zA-Z0-9._-]/g, '_');
let server;
let mutexProvider;
let mutexState = { status: 'free', holder: null, fence_token: null, expires_at: null };
let mutexSequence = 0;

function assert(condition, message) {
  if (!condition) throw new Error('FAIL: ' + message);
  console.log('ok: ' + message);
}

async function request(method, route, body) {
  const response = await fetch(BASE + route, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = {};
  try { data = await response.json(); } catch {}
  return { status: response.status, data };
}

async function waitForHealth() {
  for (let i = 0; i < 100; i++) {
    try {
      const response = await fetch(BASE + '/health', { signal: AbortSignal.timeout(500) });
      if (response.ok) return true;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return false;
}

async function main() {
  // Contract-level provider double: validates the adapter's acquire/status/release
  // sequence. This is not evidence of a live FreeBuff provider implementation.
  mutexProvider = http.createServer(async (req, res) => {
    const send = (status, value) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    if (req.method === 'GET' && req.url === '/v1/mutex/status') return send(200, mutexState);
    if (req.method === 'POST' && (req.url === '/v1/mutex/acquire' || req.url === '/v1/mutex/release')) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      if (req.url.endsWith('/acquire')) {
        if (mutexState.status === 'held' && Date.parse(mutexState.expires_at) > Date.now()) {
          return send(409, { ok: false, error: 'lock_held' });
        }
        mutexState = {
          status: 'held',
          holder: input.agent_id,
          fence_token: 'mock-fence-' + (++mutexSequence),
          expires_at: new Date(Date.now() + Number(input.ttl_ms || 300000)).toISOString(),
        };
        return send(200, { ok: true, holder: mutexState.holder, fence_token: mutexState.fence_token });
      }
      if (input.fence_token !== mutexState.fence_token) return send(409, { ok: false, error: 'fence_token_mismatch' });
      mutexState = { status: 'free', holder: null, fence_token: null, expires_at: null };
      return send(200, { ok: true });
    }
    return send(404, { ok: false, error: 'not_found' });
  });
  await new Promise(resolve => mutexProvider.listen(0, '127.0.0.1', resolve));
  const mutexPort = mutexProvider.address().port;
  server = spawn('node', ['tgg-flow/server.mjs'], {
    env: { ...process.env, FREEBUFF_MUTEX_URL: 'http://127.0.0.1:' + mutexPort, TGG_FLOW_PORT: String(PORT), TGG_FLOW_ROOT: ROOT },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  server.stderr.on('data', chunk => { stderr += chunk.toString(); });
  assert(await waitForHealth(), 'TGG FLOW starts with an isolated temporary store');

  const registered = await request('POST', '/v1/flow/agents', {
    id: 'd1-lock-holder',
    name: 'D1 Lock Holder',
    agent_type: 'future-worker',
    capabilities: ['coordination'],
    project_id: PROJECT,
  });
  assert(registered.status === 201, 'contention owner registers');

  const permission = await request('POST', '/v1/flow/permissions/grant', {
    agent_id: 'd1-lock-holder',
    resource: RESOURCE,
    action: 'manage',
    effect: 'allow',
    project_id: PROJECT,
  });
  assert(permission.status === 201 || permission.status === 200, 'contention owner receives manage permission');

  const lock = await request('POST', '/v1/flow/locks/acquire', {
    resource: RESOURCE,
    agent_id: 'd1-lock-holder',
    ttl_ms: 60000,
    reason: 'D1 refusal regression',
    project_id: PROJECT,
  });
  assert(lock.status === 200 && lock.data.ok === true, 'competing owner holds the project lock');

  const refused = await request('POST', '/v1/flow/execute', {
    instruction: INSTRUCTION,
    project_id: PROJECT,
    wait_ms: 5000,
  });
  assert(refused.status === 409 && refused.data.error === 'joint_lock_failed', 'execution is refused while another owner holds the lock');

  const executionsAfterRefusal = await request('GET', '/v1/flow/executions');
  assert(executionsAfterRefusal.status === 200, 'execution listing is readable after refusal');
  assert(!(executionsAfterRefusal.data.executions || []).some(item => item.project_id === PROJECT), 'refusal creates no execution record');

  const idemAfterRefusal = await request('POST', '/v1/flow/idempotency/check', { key: IDEM_KEY });
  assert(idemAfterRefusal.status === 200 && idemAfterRefusal.data.seen === false, 'refusal creates no idempotency record');

  const released = await request('POST', '/v1/flow/locks/release', {
    resource: RESOURCE,
    agent_id: 'd1-lock-holder',
    fence_token: lock.data.lock.fence_token,
  });
  assert(released.status === 200 && released.data.ok === true, 'competing owner releases the lock');

  const retried = await request('POST', '/v1/flow/execute', {
    instruction: INSTRUCTION,
    project_id: PROJECT,
    wait_ms: 5000,
  });
  assert(retried.status !== 409 && retried.data.error !== 'joint_lock_failed', 'same instruction can retry after contention clears');
  assert(Boolean(retried.data.execution_id), 'successful retry creates a real execution');

  const idemAfterRetry = await request('POST', '/v1/flow/idempotency/check', { key: IDEM_KEY });
  assert(idemAfterRetry.status === 200 && idemAfterRetry.data.seen === true, 'successful retry records idempotency only after lock acquisition');

  console.log('D1 regression passed.');
}

try {
  await main();
} catch (error) {
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
} finally {
  if (server) {
    try { server.kill('SIGTERM'); } catch {}
    await new Promise(resolve => {
      if (server.exitCode !== null || server.signalCode !== null) return resolve();
      server.once('exit', resolve);
      setTimeout(resolve, 3000);
    });
  }
  if (mutexProvider) await new Promise(resolve => mutexProvider.close(resolve));
  await fs.rm(ROOT, { recursive: true, force: true });
}
