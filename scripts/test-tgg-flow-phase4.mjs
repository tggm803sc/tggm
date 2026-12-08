// TGG FLOW Phase 4 — Coordination Infrastructure Regression Tests
// Tests: project locks, task dependencies, idempotency keys,
// agent leases, dead-letter queue, agent permissions, conflict detection.

import { spawn } from 'node:child_process';

const FLOW_PORT = 10060;
const FLOW = 'http://127.0.0.1:' + FLOW_PORT;

let failures = 0;
let passes = 0;
let flowChild = null;
let workerChild = null;

function log(msg) { process.stdout.write('[tgg-flow-phase4] ' + msg + '\n'); }
function pass(msg) { passes++; log('ok: ' + msg); }
function fail(msg) { failures++; log('FAIL: ' + msg); }
function assert(cond, msg) {
  if (cond) { pass(msg); return true; }
  fail(msg); return false;
}

async function req(path, init = {}) {
  const res = await fetch(FLOW + path, {
    headers: { 'content-type': 'application/json', ...(init.headers || {}) },
    ...init,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  let data;
  try { data = await res.json(); } catch { data = {}; }
  return { status: res.status, ok: res.ok, data };
}

async function waitForHealth(retries = 80) {
  for (let i = 0; i < retries; i++) {
    try {
      const r = await fetch(FLOW + '/health', { signal: AbortSignal.timeout(1500) });
      if (r.ok) return true;
    } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  return false;
}

function startFlow() {
  flowChild = spawn('node', ['tgg-flow/server.mjs'], {
    env: { ...process.env, TGG_FLOW_PORT: String(FLOW_PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  flowChild.stdout.on('data', () => {});
  flowChild.stderr.on('data', () => {});
  flowChild.unref();
  return flowChild;
}

function runWorkerOnce() {
  return new Promise((resolve) => {
    workerChild = spawn('node', ['tgg-flow/worker.mjs', '--once'], {
      env: { ...process.env, TGG_FLOW_WORKER_INTERVAL_MS: '1000' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    workerChild.stdout.on('data', () => {});
    workerChild.stderr.on('data', () => {});
    workerChild.on('exit', (code) => resolve(code));
    workerChild.unref();
    // Timeout safety
    setTimeout(() => {
      try { workerChild.kill('SIGTERM'); } catch {}
      resolve(-1);
    }, 10000);
  });
}

async function cleanup() {
  if (flowChild) { try { flowChild.kill('SIGTERM'); } catch {} }
  if (workerChild) { try { workerChild.kill('SIGTERM'); } catch {} }
}

async function stopAndExit(code) {
  await cleanup();
  process.exit(code);
}

process.on('uncaughtException', e => {
  log('UNCAUGHT: ' + (e && e.stack ? e.stack : e));
  stopAndExit(1);
});

async function main() {
  startFlow();
  if (!await waitForHealth()) {
    log('TGG FLOW did not become healthy.');
    stopAndExit(1);
    return;
  }
  log('TGG FLOW healthy on port ' + FLOW_PORT);

  /* Register agents needed for F8 permission-gated lock/lease tests. */
  await req('/v1/flow/agents', { method: 'POST', body: { id: 'kilo-agent-1', name: 'Kilo Code', agent_type: 'kilo', capabilities: ['coding', 'review'], project_id: 'tgg-world' } });
  await req('/v1/flow/agents', { method: 'POST', body: { id: 'freebuff-agent-1', name: 'FreeBuff', agent_type: 'freebuff', capabilities: ['build', 'compile'], project_id: 'tgg-world' } });
  // Grant manage permission on lock/lease resources to both agents (F8: permission gate)
  await req('/v1/flow/permissions/grant', { method: 'POST', body: { agent_id: 'kilo-agent-1', resource: 'tgg-world:world-1', action: 'manage', effect: 'allow', project_id: 'tgg-world' } });
  await req('/v1/flow/permissions/grant', { method: 'POST', body: { agent_id: 'freebuff-agent-1', resource: 'tgg-world:world-1', action: 'manage', effect: 'allow', project_id: 'tgg-world' } });
  await req('/v1/flow/permissions/grant', { method: 'POST', body: { agent_id: 'kilo-agent-1', resource: 'tgg-world:world-1:build', action: 'manage', effect: 'allow', project_id: 'tgg-world' } });
  await req('/v1/flow/permissions/grant', { method: 'POST', body: { agent_id: 'freebuff-agent-1', resource: 'tgg-world:world-1:build', action: 'manage', effect: 'allow', project_id: 'tgg-world' } });

  /* ========================================================================
   * 1. PROJECT LOCKS
   * ======================================================================== */

  // 1a. Acquire a project lock
  const lock1 = await req('/v1/flow/locks/acquire', {
    method: 'POST',
    body: { resource: 'tgg-world:world-1', agent_id: 'kilo-agent-1', reason: 'editing world-1', project_id: 'tgg-world' }
  });
  assert(lock1.ok === true && lock1.data.ok === true, 'Acquire project lock (kilo on tgg-world:world-1)');
  assert(lock1.data.lock.resource === 'tgg-world:world-1', 'Lock resource matches');

  // 1b. Same agent re-acquires (renewal)
  const lock1b = await req('/v1/flow/locks/acquire', {
    method: 'POST',
    body: { resource: 'tgg-world:world-1', agent_id: 'kilo-agent-1', reason: 'renewing' }
  });
  assert(lock1b.ok === true && lock1b.data.ok === true && lock1b.data.reacquired === true, 'Re-acquire same agent lock (renewal)');

  // 1c. Different agent cannot acquire held lock (conflict detection)
  const lock2 = await req('/v1/flow/locks/acquire', {
    method: 'POST',
    body: { resource: 'tgg-world:world-1', agent_id: 'freebuff-agent-1', reason: 'conflicting edit' }
  });
  assert(lock2.status === 409 && lock2.data.ok === false && lock2.data.error === 'lock_held', 'Conflict detected: different agent blocked');

  // 1d. List locks shows the held lock
  const locksList = await req('/v1/flow/locks?project_id=tgg-world');
  assert(locksList.ok === true && locksList.data.locks.some(l => l.resource === 'tgg-world:world-1'), 'List locks shows held lock');

  // 1e. Release lock by owner
  const rel1 = await req('/v1/flow/locks/release', {
    method: 'POST',
    body: { resource: 'tgg-world:world-1', agent_id: 'kilo-agent-1' }
  });
  assert(rel1.status === 400 && rel1.data.error === 'fence_token_required', 'Release without fencing token rejected');
  const rel1b = await req('/v1/flow/locks/release', {
    method: 'POST',
    body: { resource: 'tgg-world:world-1', agent_id: 'kilo-agent-1', fence_token: lock1b.data.lock.fence_token }
  });
  assert(rel1b.ok === true && rel1b.data.ok === true, 'Release lock by owner with exact fencing token');

  // 1f. Release lock by non-owner fails
  // Re-acquire first so the lock exists, then attempt non-owner release.
  const lock1c = await req('/v1/flow/locks/acquire', {
    method: 'POST',
    body: { resource: 'tgg-world:world-1', agent_id: 'kilo-agent-1', reason: 're-acquire before non-owner release test' }
  });
  const rel2 = await req('/v1/flow/locks/release', {
    method: 'POST',
    body: { resource: 'tgg-world:world-1', agent_id: 'freebuff-agent-1', fence_token: lock1c.data.lock.fence_token }
  });
  // Server returns HTTP 409 with { ok: false, error: 'lock_not_owner' }
  assert(rel2.status === 409 && rel2.data.ok === false && rel2.data.error === 'lock_not_owner', 'Release by non-owner rejected');
  // Clean up: release by owner
  await req('/v1/flow/locks/release', {
    method: 'POST',
    body: { resource: 'tgg-world:world-1', agent_id: 'kilo-agent-1', fence_token: lock1c.data.lock.fence_token }
  });

  // 1g. After release, another agent can acquire
  const lock3 = await req('/v1/flow/locks/acquire', {
    method: 'POST',
    body: { resource: 'tgg-world:world-1', agent_id: 'freebuff-agent-1', reason: 'now free' }
  });
  assert(lock3.ok === true && lock3.data.ok === true, 'Acquire lock after release');

  /* ========================================================================
   * 2. TASK DEPENDENCIES
   * ======================================================================== */

  // Register agents first (needed for task dispatch)
  const agentKilo = await req('/v1/flow/agents', { method: 'POST', body: { name: 'Kilo Code', agent_type: 'kilo', capabilities: ['coding', 'review'], project_id: 'tgg-world' } });
  const agentFreeBuff = await req('/v1/flow/agents', { method: 'POST', body: { name: 'FreeBuff', agent_type: 'freebuff', capabilities: ['build', 'compile'], project_id: 'tgg-world' } });
  assert(agentKilo.ok === true && agentFreeBuff.ok === true, 'Register Kilo and FreeBuff agents');
  const kiloAgentId = agentKilo.data.agent.id;
  const freebuffAgentId = agentFreeBuff.data.agent.id;

  // Create execution
  const exec = await req('/v1/flow/executions', {
    method: 'POST',
    body: { definition_id: 'tgg-world-def-v1', input: {}, created_by: 'kilo-code', project_id: 'tgg-world' }
  });
  assert(exec.ok === true && exec.data.ok === true, 'Create execution for dependency test');
  const execId = exec.data.execution.id;

  // Create task A (no deps)
  const taskA = await req('/v1/flow/tasks', {
    method: 'POST',
    body: { execution_id: execId, task_name: 'fetch-source', task_type: 'service', task_reference: 'tgg-source', max_attempts: 3, project_id: 'tgg-world' }
  });
  assert(taskA.ok === true && taskA.data.ok === true, 'Create task A (no deps)');
  const taskAId = taskA.data.task.id;

  // Create task B (depends on A)
  const taskB = await req('/v1/flow/tasks', {
    method: 'POST',
    body: { execution_id: execId, task_name: 'run-build', task_type: 'agent', task_reference: 'freebuff', max_attempts: 3, project_id: 'tgg-world' }
  });
  assert(taskB.ok === true && taskB.data.ok === true, 'Create task B');
  const taskBId = taskB.data.task.id;

  // Add dependency: B depends on A
  const depAdd = await req('/v1/flow/tasks/' + encodeURIComponent(taskBId) + '/dependencies', {
    method: 'POST',
    body: { depends_on: taskAId }
  });
  assert(depAdd.ok === true && depAdd.data.ok === true, 'Add task dependency B -> A');

  // Check dependencies: B not satisfied (A pending)
  const depCheckB = await req('/v1/flow/tasks/' + encodeURIComponent(taskBId) + '/dependencies/check');
  assert(depCheckB.ok === true && depCheckB.data.satisfied === false, 'Dependency check: B not satisfied (A pending)');
  assert(depCheckB.data.blocking.length === 1, 'Dependency check: one blocking dep');
  const earlyClaim = await req('/v1/flow/tasks/' + encodeURIComponent(taskBId) + '/claim', {
    method: 'POST', body: { agent_id: freebuffAgentId },
  });
  assert(earlyClaim.status === 409 && earlyClaim.data.error === 'task_dependencies_blocked',
    'Claim refuses to start B while A is pending');
  const earlyStart = await req('/v1/flow/tasks/' + encodeURIComponent(taskBId), {
    method: 'PATCH', body: { status: 'running' },
  });
  assert(earlyStart.status === 409 && earlyStart.data.error === 'task_dependencies_blocked',
    'Direct status update refuses to start B while A is pending');

  // Complete task A
  await req('/v1/flow/tasks/' + encodeURIComponent(taskAId), {
    method: 'PATCH',
    body: { status: 'completed', output: { source: 'fetched' } }
  });

  // Check dependencies: B now satisfied
  const depCheckB2 = await req('/v1/flow/tasks/' + encodeURIComponent(taskBId) + '/dependencies/check');
  assert(depCheckB2.ok === true && depCheckB2.data.satisfied === true, 'Dependency check: B satisfied after A completes');

  // Get dependency graph
  const graph = await req('/v1/flow/executions/' + encodeURIComponent(execId) + '/dependencies');
  assert(graph.ok === true && Array.isArray(graph.data.graph), 'Get dependency graph');
  const bNode = graph.data.graph.find(n => n.task_id === taskBId);
  assert(bNode && bNode.depends_on.includes(taskAId), 'Graph shows B depends on A');

  /* ========================================================================
   * 3. IDEMPOTENCY KEYS
   * ======================================================================== */

  // 3a. Check unseen key
  const idemCheck1 = await req('/v1/flow/idempotency/check', {
    method: 'POST',
    body: { key: 'tgg-flow:op:unique-1' }
  });
  assert(idemCheck1.ok === true && idemCheck1.data.seen === false, 'Idempotency: unseen key returns seen=false');

  // 3b. Record key
  const idemRecord = await req('/v1/flow/idempotency/record', {
    method: 'POST',
    body: { key: 'tgg-flow:op:unique-1', execution_id: execId, task_id: taskAId, agent_id: 'kilo-agent-1', status: 'pending' }
  });
  assert(idemRecord.ok === true && idemRecord.data.ok === true, 'Idempotency: record key');

  // 3c. Check same key -> seen=true
  const idemCheck2 = await req('/v1/flow/idempotency/check', {
    method: 'POST',
    body: { key: 'tgg-flow:op:unique-1' }
  });
  assert(idemCheck2.ok === true && idemCheck2.data.seen === true, 'Idempotency: same key returns seen=true');

  // 3d. Complete key
  const idemComplete = await req('/v1/flow/idempotency/tgg-flow:op:unique-1/complete', {
    method: 'POST',
    body: { result: { output: 'done' }, status: 'completed' }
  });
  assert(idemComplete.ok === true && idemComplete.data.ok === true, 'Idempotency: complete key');

  /* ========================================================================
   * 4. AGENT LEASES
   * ======================================================================== */

  // 4a. Acquire lease
  const lease1 = await req('/v1/flow/leases/acquire', {
    method: 'POST',
    body: { agent_id: 'kilo-agent-1', resource: 'tgg-world:world-1:build', ttl_ms: 5000, task_id: taskBId, project_id: 'tgg-world' }
  });
  assert(lease1.ok === true && lease1.data.ok === true, 'Acquire agent lease');

  // 4b. Different agent cannot acquire held lease
  const lease2 = await req('/v1/flow/leases/acquire', {
    method: 'POST',
    body: { agent_id: 'freebuff-agent-1', resource: 'tgg-world:world-1:build', ttl_ms: 5000 }
  });
  assert(lease2.status === 409 && lease2.data.ok === false && lease2.data.error === 'lease_held', 'Lease conflict: different agent blocked');

  // 4c. Same agent renews lease
  const lease1b = await req('/v1/flow/leases/acquire', {
    method: 'POST',
    body: { agent_id: 'kilo-agent-1', resource: 'tgg-world:world-1:build', ttl_ms: 5000, task_id: taskBId }
  });
  assert(lease1b.ok === true && lease1b.data.ok === true && lease1b.data.renewed === true, 'Renew agent lease');

  // 4d. Release lease
  const relLease = await req('/v1/flow/leases/release', {
    method: 'POST',
    body: { resource: 'tgg-world:world-1:build', agent_id: 'kilo-agent-1' }
  });
  assert(relLease.ok === true && relLease.data.ok === true, 'Release agent lease');

  // 4e. List expired leases
  const expiredLeases = await req('/v1/flow/leases/expired');
  assert(expiredLeases.ok === true && Array.isArray(expiredLeases.data.expired), 'List expired leases returns array');

  /* ========================================================================
   * 5. DEAD-LETTER QUEUE
   * ======================================================================== */

  // 5a. Enqueue DLQ item
  const dlq1 = await req('/v1/flow/dlq', {
    method: 'POST',
    body: { type: 'task', task_id: 'tgg-flow-task-nonexistent', execution_id: execId, agent_id: 'kilo-agent-1', project_id: 'tgg-world', reason: 'exhausted_retries', error: 'simulated failure', attempts: 3, max_attempts: 3 }
  });
  assert(dlq1.ok === true && dlq1.data.ok === true, 'Enqueue DLQ item');
  const dlqId = dlq1.data.item.id;

  // 5b. List DLQ
  const dlqList = await req('/v1/flow/dlq?project_id=tgg-world');
  assert(dlqList.ok === true && dlqList.data.items.some(i => i.id === dlqId), 'List DLQ shows item');

  // 5c. Replay DLQ item
  const dlqReplay = await req('/v1/flow/dlq/' + encodeURIComponent(dlqId) + '/replay', { method: 'POST' });
  assert(dlqReplay.ok === true && dlqReplay.data.ok === true && dlqReplay.data.item.status === 'replayed', 'Replay DLQ item');

  // 5d. Resolve DLQ item
  const dlqResolve = await req('/v1/flow/dlq/' + encodeURIComponent(dlqId) + '/resolve', {
    method: 'POST',
    body: { note: 'manually resolved' }
  });
  assert(dlqResolve.ok === true && dlqResolve.data.ok === true && dlqResolve.data.item.status === 'resolved', 'Resolve DLQ item');

  /* ========================================================================
   * 6. AGENT PERMISSIONS
   * ======================================================================== */

  // 6a. Grant permission
  const permGrant = await req('/v1/flow/permissions/grant', {
    method: 'POST',
    body: { agent_id: kiloAgentId, resource: 'tgg-world:world-1', action: 'execute', effect: 'allow', project_id: 'tgg-world' }
  });
  assert(permGrant.ok === true && permGrant.data.ok === true, 'Grant agent permission');

  // 6b. Check permission -> allowed
  const permCheckAllow = await req('/v1/flow/permissions/check', {
    method: 'POST',
    body: { agent_id: kiloAgentId, resource: 'tgg-world:world-1', action: 'execute' }
  });
  assert(permCheckAllow.ok === true && permCheckAllow.data.allowed === true, 'Check permission: allowed');

  // 6c. Deny permission
  const permDeny = await req('/v1/flow/permissions/grant', {
    method: 'POST',
    body: { agent_id: freebuffAgentId, resource: 'tgg-world:world-1', action: 'execute', effect: 'deny', project_id: 'tgg-world' }
  });
  assert(permDeny.ok === true && permDeny.data.ok === true, 'Grant deny permission');

  // 6d. Check permission -> denied
  const permCheckDeny = await req('/v1/flow/permissions/check', {
    method: 'POST',
    body: { agent_id: freebuffAgentId, resource: 'tgg-world:world-1', action: 'execute' }
  });
  assert(permCheckDeny.ok === true && permCheckDeny.data.allowed === false, 'Check permission: denied');

  // 6e. List permissions
  const permList = await req('/v1/flow/permissions?agent_id=' + encodeURIComponent(kiloAgentId));
  assert(permList.ok === true && Array.isArray(permList.data.permissions), 'List permissions');

  // 6f. Revoke permission
  const permRevoke = await req('/v1/flow/permissions/revoke', { method: 'POST', body: { id: permGrant.data.permission.id } });
  assert(permRevoke.ok === true && permRevoke.data.ok === true, 'Revoke permission');

  /* ========================================================================
   * 7. WORKER DISPATCH (dependency-aware + idempotency)
   * ======================================================================== */

  // Create a task with no deps and run worker once to dispatch
  const taskC = await req('/v1/flow/tasks', {
    method: 'POST',
    body: { execution_id: execId, task_name: 'verify-output', task_type: 'agent', task_reference: 'kilo', max_attempts: 3, project_id: 'tgg-world' }
  });
  assert(taskC.ok === true, 'Create task C for worker dispatch');

  await runWorkerOnce();
  await new Promise(r => setTimeout(r, 500));

  const taskCAfter = await req('/v1/flow/tasks/' + encodeURIComponent(taskC.data.task.id));
  assert(taskCAfter.ok === true && taskCAfter.data.task.status === 'running', 'Worker dispatched pending task (status=running)');

  /* ========================================================================
   * RESULTS
   * ======================================================================== */

  log('\nPhase 4 regression tests complete. Passes: ' + passes + ', Failures: ' + failures);
  stopAndExit(failures > 0 ? 1 : 0);
}

main().catch(e => {
  log('UNCAUGHT: ' + (e && e.stack ? e.stack : e));
  stopAndExit(1);
});
