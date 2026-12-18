#!/usr/bin/env node
// TGG FLOW hardening regressions for concurrent task idempotency and claim authorization.

import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-flow-hardening-'));
process.env.TGG_FLOW_ROOT = ROOT;
const { FlowStore } = await import('../tgg-flow/workflow-store.mjs');
const store = new FlowStore();

function assert(condition, message) {
  if (!condition) throw new Error('FAIL: ' + message);
  console.log('ok: ' + message);
}

try {
  await store.init();

  // A constructor-supplied root must isolate every store file and journal path.
  const customRoot = path.join(ROOT, 'custom-root');
  const customStore = new FlowStore({ root: customRoot });
  await customStore.createDefinition({ id: 'custom-root-proof', name: 'Custom Root Proof' });
  await fs.access(path.join(customRoot, 'definitions', 'custom-root-proof.json'));
  await fs.access(path.join(customRoot, 'journal'));
  assert(true, 'custom FlowStore root isolates definitions and transaction journal');
  const projectId = 'hardening-project';
  const resource = 'tgg-world:' + projectId;
  const agentId = 'hardening-agent';
  await store.registerAgent({
    id: agentId,
    name: 'TGG FLOW Hardening Test Agent',
    agent_type: 'future-worker',
    capabilities: ['test'],
    project_id: projectId,
  });
  await store.grantPermission({
    agent_id: agentId,
    resource,
    action: 'execute',
    effect: 'allow',
    project_id: projectId,
  });

  const execution = await store.createExecution({
    definition_id: 'hardening-definition',
    input: {},
    created_by: agentId,
    project_id: projectId,
  });
  const key = 'tgg-flow:hardening:parallel-create';
  const requests = await Promise.all(Array.from({ length: 12 }, (_, index) =>
    store.createTask({
      execution_id: execution.id,
      task_name: 'parallel-idempotent-task-' + index,
      task_type: 'agent',
      task_reference: 'future-worker',
      project_id: projectId,
      agent_id: agentId,
      idempotency_key: key,
    })
  ));
  const ids = [...new Set(requests.map(task => task.id))];
  assert(ids.length === 1, '12 simultaneous creates with one idempotency key resolve to one task ID');
  assert(requests.filter(task => task._idem_duplicate).length === 11, 'all losing duplicate requests return the persisted winner');
  const matchingTasks = (await store.listTasks({ execution_id: execution.id, limit: 100 }))
    .filter(task => task.task_name.startsWith('parallel-idempotent-task-'));
  assert(matchingTasks.length === 1, 'no duplicate task files remain after concurrent idempotent creation');

  const mergeTask = await store.createTask({
    execution_id: execution.id,
    task_name: 'concurrent-field-merge',
    task_type: 'agent',
    task_reference: 'future-worker',
    project_id: projectId,
  });
  await Promise.all([
    store.updateTask(mergeTask.id, { output: { left_update: true } }),
    store.updateTask(mergeTask.id, { metadata: { right_update: true } }),
  ]);
  const merged = await store.getTask(mergeTask.id);
  assert(merged.output?.left_update === true && merged.metadata?.right_update === true, 'F4: concurrent task updates preserve both independent fields');

  const deniedAgent = 'hardening-denied-agent';
  await store.registerAgent({
    id: deniedAgent,
    name: 'TGG FLOW Denied Test Agent',
    agent_type: 'future-worker',
    capabilities: ['test'],
    project_id: projectId,
  });
  await store.grantPermission({
    agent_id: deniedAgent,
    resource,
    action: 'execute',
    effect: 'deny',
    project_id: projectId,
  });
  const deniedTask = await store.createTask({
    execution_id: execution.id,
    task_name: 'permission-denied-claim',
    task_type: 'agent',
    task_reference: 'future-worker',
    project_id: projectId,
  });
  let denied = false;
  try {
    await store.claimTask(deniedTask.id, deniedAgent);
  } catch (error) {
    denied = String(error.message || error) === 'permission_denied';
  }
  assert(denied, 'agent with explicit execute deny cannot claim a task');
  const unchanged = await store.getTask(deniedTask.id);
  assert(unchanged.status === 'pending' && unchanged.assigned_agent === null, 'denied claim leaves task unchanged');

  // F13: an agent can still say "online" after its heartbeat has gone stale.
  // Recovery must use heartbeat age, not only the persisted status flag.
  const staleAgent = 'hardening-stale-agent';
  await store.registerAgent({
    id: staleAgent,
    name: 'TGG FLOW Stale Heartbeat Agent',
    agent_type: 'future-worker',
    capabilities: ['test'],
    project_id: projectId,
  });
  const oldHeartbeat = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  await store.updateAgent(staleAgent, { status: 'online', last_heartbeat: oldHeartbeat });
  const staleTask = await store.createTask({
    execution_id: execution.id,
    task_name: 'stale-heartbeat-recovery',
    task_type: 'agent',
    task_reference: 'future-worker',
    project_id: projectId,
  });
  await store.updateTask(staleTask.id, {
    status: 'running',
    assigned_agent: staleAgent,
    claimed_at: oldHeartbeat,
  });
  const worker = spawn('node', ['tgg-flow/worker.mjs', '--once'], {
    env: { ...process.env, TGG_FLOW_ROOT: ROOT, TGG_FLOW_STUCK_TASK_MS: '30000' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const workerExit = await new Promise((resolve, reject) => {
    let stderr = '';
    worker.stderr.on('data', chunk => { stderr += chunk.toString(); });
    worker.once('error', reject);
    worker.once('exit', code => resolve({ code, stderr }));
    setTimeout(() => {
      try { worker.kill('SIGKILL'); } catch {}
      reject(new Error('worker recovery test timed out'));
    }, 10000);
  });
  assert(workerExit.code === 0, 'worker recovery cycle completes');
  const recovered = await store.getTask(staleTask.id);
  assert(recovered.status === 'pending' && recovered.assigned_agent === null, 'F13: stale heartbeat recovers task even when agent status says online');
  const staleAssignments = await store.listTasks({ assigned_agent: staleAgent, limit: 100 });
  assert(staleAssignments.length === 0, 'F13: worker never dispatches new work to an online-but-stale agent');

  console.log('TGG FLOW hardening regressions passed.');
} finally {
  await fs.rm(ROOT, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
}
