#!/usr/bin/env node
// TGG FLOW hardening regressions for concurrent task idempotency and claim authorization.

import fs from 'node:fs/promises';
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

  console.log('TGG FLOW hardening regressions passed.');
} finally {
  await fs.rm(ROOT, { recursive: true, force: true });
}
