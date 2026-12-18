// TGG FLOW End-to-End Test
import { spawn } from 'node:child_process';

const SERVICES = [
  { name: 'tgg-projects', script: 'tgg-projects/server.mjs', port: 10020, env: { TGG_PROJECTS_PORT: '10020' } },
  { name: 'tgg-source', script: 'tgg-source/server.mjs', port: 10030, env: { TGG_SOURCE_PORT: '10030' } },
  { name: 'tgg-higgsfield', script: 'tgg-higgsfield/server.mjs', port: 10040, env: { TGG_HIGGSFIELD_PORT: '10040' } },
  { name: 'tgg-flow', script: 'tgg-flow/server.mjs', port: 10060, env: { TGG_FLOW_PORT: '10060' } },
];

const children = [];
let failures = 0;

function log(msg) { process.stdout.write(`[tgg-flow-e2e] ${msg}\n`); }
function fail(msg) { failures++; log(`FAIL: ${msg}`); }
function assert(cond, msg) { if (cond) { log(`ok: ${msg}`); return true; } fail(msg); return false; }

async function waitForHealth(url, name, retries = 80) {
  for (let i = 0; i < retries; i++) {
    try {
      const r = await fetch(url + '/health', { signal: AbortSignal.timeout(1500) });
      if (r.ok) { const j = await r.json(); log(`${name} healthy (${j.service})`); return true; }
    } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  return false;
}

function start(svc) {
  const c = spawn('node', [svc.script], {
    env: { ...process.env, ...svc.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push({ child: c, name: svc.name });
  c.stdout.on('data', d => log(`${svc.name}: ${d.toString().trim()}`));
  c.stderr.on('data', d => log(`${svc.name} stderr: ${d.toString().trim()}`));
  c.on('exit', (code, signal) => log(`${svc.name} exited code=${code} signal=${signal}`));
  return c;
}

async function cleanup() {
  for (const { child } of children) {
    try { child.kill('SIGTERM'); } catch {}
  }
  await Promise.all(children.map(c => new Promise(r => {
    if (c.child.exitCode !== null || c.child.signal !== null) { r(); return; }
    c.child.on('exit', r);
    setTimeout(r, 3000);
  })));
}

async function stopAndExit(code) {
  await cleanup();
  process.exit(code);
}

process.on('uncaughtException', e => {
  log(`UNCAUGHT: ${e && e.stack ? e.stack : e}`);
  stopAndExit(1);
});

async function main() {
  for (const svc of SERVICES) start(svc);

  const healthOk = await Promise.all(SERVICES.map(s => waitForHealth(`http://127.0.0.1:${s.port}`, s.name)));
  assert(healthOk.every(Boolean), 'All TGG services healthy');

  if (!healthOk.every(Boolean)) {
    log('Cannot proceed without TGG services.');
    stopAndExit(1);
    return;
  }

  const FLOW = 'http://127.0.0.1:10060';

  // 1. Register Kilo agent
  const kiloReg = await (await fetch(`${FLOW}/v1/flow/agents`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Kilo Code', agent_type: 'kilo', capabilities: ['coding', 'review', 'integration', 'workflow-task'], endpoint: 'http://127.0.0.1:10050', project_id: 'tgg-kilo' })
  })).json();
  assert(kiloReg.ok === true, 'Kilo agent registered');
  const kiloId = kiloReg.agent.id;

  // 2. Register FreeBuff agent
  const fbReg = await (await fetch(`${FLOW}/v1/flow/agents`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'FreeBuff', agent_type: 'freebuff', capabilities: ['build', 'compile', 'package', 'deploy'], endpoint: 'http://127.0.0.1:10070', project_id: 'tgg-freebuff' })
  })).json();
  assert(fbReg.ok === true, 'FreeBuff agent registered');
  const fbId = fbReg.agent.id;

  // 3. List agents
  const agentsList = await (await fetch(`${FLOW}/v1/flow/agents`)).json();
  assert(agentsList.ok === true && agentsList.agents.length >= 2, 'Agent list shows both agents');

  // 4. Create workflow definition
  const def = await (await fetch(`${FLOW}/v1/flow/definitions`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      id: 'tgg-e2e-build-pipeline',
      name: 'E2E Build Pipeline',
      version: 1,
      tasks: [
        { task_name: 'fetch-source', task_type: 'service', task_reference: 'tgg-source', max_attempts: 3 },
        { task_name: 'run-build', task_type: 'agent', task_reference: 'freebuff', max_attempts: 3 },
        { task_name: 'run-tests', task_type: 'agent', task_reference: 'kilo', max_attempts: 3 },
        { task_name: 'publish-artifact', task_type: 'service', task_reference: 'tgg-projects', max_attempts: 2 },
      ],
    })
  })).json();
  assert(def.ok === true, 'Workflow definition created');
  assert(def.definition.id === 'tgg-e2e-build-pipeline', 'Definition ID matches');

  // 5. Create execution
  const exec = await (await fetch(`${FLOW}/v1/flow/executions`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ definition_id: 'tgg-e2e-build-pipeline', input: { branch: 'kilo/tgg-flow-orchestration-engine' }, created_by: 'kilo-code', project_id: 'tgg-kilo' })
  })).json();
  assert(exec.ok === true, 'Workflow execution created');
  assert(exec.execution.status === 'running', 'Execution status is running');
  const execId = exec.execution.id;

  // 6. Create tasks
  const task1 = await (await fetch(`${FLOW}/v1/flow/tasks`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ execution_id: execId, task_name: 'fetch-source', task_type: 'service', task_reference: 'tgg-source', max_attempts: 3, project_id: 'tgg-kilo' })
  })).json();
  assert(task1.ok === true, 'Task 1 created (fetch-source)');

  const task2 = await (await fetch(`${FLOW}/v1/flow/tasks`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ execution_id: execId, task_name: 'run-build', task_type: 'agent', task_reference: 'freebuff', max_attempts: 3, project_id: 'tgg-kilo' })
  })).json();
  assert(task2.ok === true, 'Task 2 created (run-build)');

  const task3 = await (await fetch(`${FLOW}/v1/flow/tasks`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ execution_id: execId, task_name: 'run-tests', task_type: 'agent', task_reference: 'kilo', max_attempts: 3, project_id: 'tgg-kilo' })
  })).json();
  assert(task3.ok === true, 'Task 3 created (run-tests)');

  // 7. List tasks by execution
  const tasksList = await (await fetch(`${FLOW}/v1/flow/tasks?execution_id=${execId}`)).json();
  assert(tasksList.ok === true && tasksList.tasks.length >= 3, 'Tasks listable by execution');

  // 8. Claim task 1 with FreeBuff
  const claimed = await (await fetch(`${FLOW}/v1/flow/tasks/${task1.task.id}/claim`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agent_id: fbId })
  })).json();
  assert(claimed.ok === true, 'Task claimed by FreeBuff');

  // 9. FreeBuff completes task
  const completed = await (await fetch(`${FLOW}/v1/flow/tasks/${task2.task.id}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'completed', output: { build_id: 'fb-build-123', artifacts: ['tgg-world-v1.apk'] } })
  })).json();
  assert(completed.ok === true, 'Task completed by FreeBuff');
  assert(completed.task.status === 'completed', 'Task status is completed');

  // 10. Kilo claims and completes task 3
  const claimed3 = await (await fetch(`${FLOW}/v1/flow/tasks/${task3.task.id}/claim`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agent_id: kiloId })
  })).json();
  assert(claimed3.ok === true, 'Task 3 claimed by Kilo');

  const completed3 = await (await fetch(`${FLOW}/v1/flow/tasks/${task3.task.id}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'completed', output: { test_results: { passed: 42, failed: 0 }, coverage: 87.5 } })
  })).json();
  assert(completed3.ok === true, 'Task 3 completed by Kilo');
  assert(completed3.task.status === 'completed', 'Task 3 status is completed');

  // 11. Create checkpoint on execution
  const checkpoint = await (await fetch(`${FLOW}/v1/flow/executions/${execId}/checkpoints`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'build-complete', description: 'Build and test phase complete', metadata: { build_artifacts: ['tgg-world-v1.apk'], test_passed: 42 } })
  })).json();
  assert(checkpoint.ok === true, 'Checkpoint created on execution');

  // 12. Complete execution
  const finalExec = await (await fetch(`${FLOW}/v1/flow/executions/${execId}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'completed', output: { final_result: 'success', artifacts: ['tgg-world-v1.apk'] } })
  })).json();
  assert(finalExec.ok === true, 'Execution completed');
  assert(finalExec.execution.status === 'completed', 'Execution status is completed');

  // 13. List events
  const eventsList = await (await fetch(`${FLOW}/v1/flow/events?execution_id=${execId}`)).json();
  assert(eventsList.ok === true && eventsList.events.length >= 5, 'Events recorded for execution (got ' + eventsList.events.length + ')');

  // 14. Agent heartbeat
  const hb = await (await fetch(`${FLOW}/v1/flow/agents/${kiloId}/heartbeat`, { method: 'POST' })).json();
  assert(hb.ok === true, 'Agent heartbeat accepted');

  // 15. Verify final state
  const finalState = await (await fetch(`${FLOW}/v1/flow/executions/${execId}`)).json();
  assert(finalState.ok === true && finalState.execution.status === 'completed', 'Final execution state is completed');

  const finalTasks = await (await fetch(`${FLOW}/v1/flow/tasks?execution_id=${execId}`)).json();
  const completedCount = finalTasks.tasks.filter(t => t.status === 'completed').length;
  assert(completedCount >= 1, 'At least 1 task completed (got ' + completedCount + ')');

  log(`\nE2E test complete. Failures: ${failures}`);
  stopAndExit(failures > 0 ? 1 : 0);
}

main().catch(e => {
  log(`UNCAUGHT: ${e && e.stack ? e.stack : e}`);
  stopAndExit(1);
});
