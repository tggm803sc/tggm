#!/usr/bin/env node
// TGG FLOW shared-objective certification harness (executable).
//
// Runs the ten-step plan in a temporary environment, using separate OS
// processes for the orchestrator work and the executor work. Steps that require
// the real FreeBuff installation mutex are reported BLOCKED, never simulated.
//
//   node scripts/tgg-flow-shared-objective.mjs \
//     --flow-dir artifacts/kilo48full/tgg-flow \
//     --commit 7255641
//
// Exit codes: 0 all steps pass, 1 at least one FAIL, 2 no FAIL but BLOCKED.

import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createL1Adapter } from './tgg-flow-l1-adapter.mjs';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--flow-dir') out.flowDir = argv[++i];
    else if (argv[i] === '--commit') out.commit = argv[++i];
    else if (argv[i] === '--out') out.outDir = argv[++i];
    else if (argv[i] === '--tmp') out.tmp = argv[++i];
    else if (argv[i] === '--port') out.port = Number(argv[++i]);
    else if (argv[i] === '--keep-temp') out.keepTemp = true;
    else if (argv[i] === '--json') out.json = true;
    else if (argv[i] === '--help') out.help = true;
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) { process.stdout.write('See header of scripts/tgg-flow-shared-objective.mjs\n'); return 0; }

  const flowDir = path.resolve(opts.flowDir || process.env.TGG_FLOW_DIR || '');
  const port = opts.port || 10220;
  const base = `http://127.0.0.1:${port}`;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.resolve(opts.outDir || path.join(ROOT_DIR, 'docs/tgg-flow/evidence'));
  await fs.mkdir(outDir, { recursive: true });
  const evidencePath = path.join(outDir, `shared-objective-${stamp}.txt`);

  const tempRoot = opts.tmp ? path.resolve(opts.tmp) : await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-e2e-'));
  const flowRoot = path.join(tempRoot, 'flow');
  await fs.rm(flowRoot, { recursive: true, force: true });
  await fs.mkdir(flowRoot, { recursive: true });

  const steps = [];
  const record = (id, name, status, detail) => {
    steps.push({ id, name, status, detail });
    if (!opts.json) process.stdout.write(`  ${status.padEnd(7)} ${id} ${name}${detail ? ' — ' + detail : ''}\n`);
  };

  const call = async (method, p, payload) => {
    const response = await fetch(base + p, {
      method,
      headers: { 'content-type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    let json = null;
    try { json = await response.json(); } catch {}
    return { status: response.status, json };
  };
  const tasksFor = async (executionId) => ((await call('GET', '/v1/flow/tasks?execution_id=' + executionId + '&limit=1000')).json?.tasks || []);
  const executionsFor = async (projectId) => ((await call('GET', '/v1/flow/executions?limit=1000')).json?.executions || []).filter((e) => e.project_id === projectId);
  const locksFor = async (resource) => ((await call('GET', '/v1/flow/locks')).json?.locks || []).filter((l) => l.resource === resource);
  const readDisk = async (sub) => {
    try {
      const dir = path.join(flowRoot, sub);
      const names = await fs.readdir(dir);
      const items = [];
      for (const n of names.filter((f) => f.endsWith('.json'))) {
        try { items.push({ file: n, ...JSON.parse(await fs.readFile(path.join(dir, n), 'utf8')) }); } catch {}
      }
      return items;
    } catch { return []; }
  };

  let server = null;
  const startServer = async () => {
    server = spawn(process.execPath, ['server.mjs'], {
      cwd: flowDir,
      env: { ...process.env, TGG_FLOW_ROOT: flowRoot, TGG_FLOW_PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    server.stdout.on('data', () => {});
    server.stderr.on('data', () => {});
    for (let i = 0; i < 150; i += 1) {
      try { const r = await fetch(base + '/health', { signal: AbortSignal.timeout(500) }); if (r.ok) return true; } catch {}
      await sleep(100);
    }
    return false;
  };
  const stopServer = async (sig = 'SIGTERM') => {
    if (!server) return;
    const dead = new Promise((r) => server.once('exit', r));
    try { server.kill(sig); } catch {}
    await Promise.race([dead, sleep(4000)]);
    server = null;
  };

  if (!opts.json) process.stdout.write('=== TGG FLOW shared-objective harness ===\n');
  const commit = opts.commit || 'unknown';
  if (!opts.json) {
    process.stdout.write(`commit: ${commit}\nflow dir: ${flowDir}\ntemp root: ${tempRoot}\nport: ${port}\n\n`);
  }

  try {
    if (!(await startServer())) {
      record('S0', 'server starts on a temporary root', 'FAIL', 'health check never returned ok');
      throw new Error('server did not start');
    }
    record('S0', 'server starts on a temporary root', 'PASS', 'TGG_FLOW_ROOT=' + flowRoot);

    for (const id of ['kilo-planner', 'freebuff-exec']) {
      await call('POST', '/v1/flow/agents', { id, name: id, agent_type: id === 'kilo-planner' ? 'kilo' : 'freebuff', capabilities: ['coding'], project_id: 'e2e' });
    }

    // --- S1: submit one objective, Kilo plans --------------------------------
    const project = 'e2e-objective';
    const submit = await call('POST', '/v1/flow/execute', { instruction: 'Build the E2E fixture', project_id: project, created_by: 'kilo-planner', wait_ms: 5000 });
    const execs = await executionsFor(project);
    const execution = execs[0] || null;
    const planTasks = execution ? await tasksFor(execution.id) : [];
    record('S1', 'objective submitted and decomposed into tasks',
      execution && planTasks.length > 0 ? 'PASS' : 'FAIL',
      `execute=${submit.status} executions=${execs.length} tasks=${planTasks.length}`);

    // --- S2: dependency ordering ---------------------------------------------
    let depOk = false, depDetail = 'no plan tasks';
    if (planTasks.length >= 2) {
      const [a, b] = planTasks;
      await call('POST', `/v1/flow/tasks/${b.id}/dependencies`, { depends_on: a.id });
      const before = await call('GET', `/v1/flow/tasks/${b.id}/dependencies/check`);
      await call('PATCH', `/v1/flow/tasks/${a.id}`, { status: 'completed', output: 'dep-root-done' });
      const after = await call('GET', `/v1/flow/tasks/${b.id}/dependencies/check`);
      depOk = before.json?.satisfied === false && after.json?.satisfied === true;
      depDetail = `before=${before.json?.satisfied} after=${after.json?.satisfied} dep_on=${a.id}`;
    }
    record('S2', 'dependency blocks until its predecessor completes', depOk ? 'PASS' : 'FAIL', depDetail);

    // --- S3: acquire the project lock (L2) -----------------------------------
    const resource = 'tgg-world:' + project;
    const l2 = await call('POST', '/v1/flow/locks/acquire', { resource, agent_id: 'kilo-planner', ttl_ms: 120000 });
    record('S3', 'project lock L2 acquired by the planner', l2.status === 200 && l2.json?.lock?.locked_by === 'kilo-planner' ? 'PASS' : 'FAIL',
      `status=${l2.status} owner=${l2.json?.lock?.locked_by ?? null}`);

    // --- S4: real FreeBuff L1 -------------------------------------------------
    const l1 = await createL1Adapter({ provider: process.env.TGG_L1_PROVIDER || 'unavailable', root: path.join(tempRoot, 'l1') });
    const l1Acquire = await l1.acquire({ resource: 'freebuff:install:e2e', owner: 'freebuff-exec', ttl_ms: 60000 });
    const l1Status = await l1.status({ resource: 'freebuff:install:e2e' });
    const l1Blocked = l1Acquire.ok !== true;
    record('S4', 'FreeBuff acquires its real installation mutex',
      l1Blocked ? 'BLOCKED' : 'PASS',
      l1Blocked ? `provider=${l1Status.provider.kind} code=${l1Acquire.code} production=${l1Status.provider.production}`
                : 'real mutex acquired');

    // --- S5: FreeBuff protected mutation ------------------------------------
    record('S5', 'FreeBuff performs a protected mutation under L1', 'BLOCKED',
      l1Blocked ? 'requires S4' : 'harness does not implement a production mutation');

    // --- S6: separate-process execution + persistence ------------------------
    let executorOut = null;
    if (planTasks.length >= 2) {
      const target = planTasks[1];
      const code = `const r=await fetch('${base}/v1/flow/tasks/${target.id}',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({status:'completed',output:'e2e-output-'+process.pid})});process.stdout.write(JSON.stringify({status:r.status,body:await r.json().catch(()=>({}))}))`;
      executorOut = await new Promise((resolve) => {
        const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '';
        child.stdout.on('data', (d) => { out += d; });
        child.on('close', (c) => resolve({ exit: c, out }));
      });
      const diskTask = (await readDisk('tasks')).find((t) => t.id === target.id);
      record('S6', 'a separate process executes the task and the output is on disk',
        executorOut.exit === 0 && diskTask?.status === 'completed' && String(diskTask?.output || '').startsWith('e2e-output-') ? 'PASS' : 'FAIL',
        `exit=${executorOut.exit} disk_status=${diskTask?.status ?? null} (local executor plumbing, not FreeBuff agent work)`);
    } else {
      record('S6', 'a separate process executes the task and the output is on disk', 'FAIL', 'no plan tasks');
    }

    // --- S7: evidence attached to the correct task id ------------------------
    let evidenceOk = false;
    if (planTasks.length >= 2) {
      const target = planTasks[1];
      const ev = await call('POST', '/v1/flow/events', { type: 'objective-output', execution_id: execution.id, task_id: target.id, agent_id: 'freebuff-exec', title: 'E2E output', status: 'saved', payload: { output: 'e2e-output' } });
      const diskEvents = await readDisk('events');
      evidenceOk = ev.status === 201 && diskEvents.some((e) => e.task_id === target.id && e.type === 'objective-output');
      record('S7', 'evidence recorded against the correct task id', evidenceOk ? 'PASS' : 'FAIL',
        `event=${ev.status} task_id=${target.id} on_disk=${diskEvents.filter((e) => e.task_id === target.id).length}`);
    } else {
      record('S7', 'evidence recorded against the correct task id', 'FAIL', 'no plan tasks');
    }

    // --- S8: release L2 and confirm both layers are free ---------------------
    const rel = await call('POST', '/v1/flow/locks/release', { resource, agent_id: 'kilo-planner' });
    const locksLeft = await locksFor(resource);
    record('S8', 'project lock L2 released',
      rel.status === 200 && locksLeft.length === 0 ? 'PASS' : 'FAIL',
      `release=${rel.status} locks_left=${locksLeft.length}`);
    record('S8b', 'installation mutex L1 released',
      l1Blocked ? 'BLOCKED' : 'FAIL',
      l1Blocked ? 'no L1 was held; release cannot be exercised' : 'real L1 release is not implemented in this harness');

    // --- S9: restart and durability -----------------------------------------
    const beforeKill = planTasks.length >= 2 ? (await readDisk('tasks')).find((t) => t.id === planTasks[1].id) : null;
    await stopServer('SIGKILL');
    const restarted = await startServer();
    const afterRestart = planTasks.length >= 2 ? (await readDisk('tasks')).find((t) => t.id === planTasks[1].id) : null;
    record('S9', 'SIGKILL + restart preserves task state',
      restarted && beforeKill?.status === 'completed' && afterRestart?.status === 'completed' ? 'PASS' : 'FAIL',
      `restarted=${restarted} before=${beforeKill?.status ?? null} after=${afterRestart?.status ?? null}`);

    // --- S10: filesystem audit ----------------------------------------------
    const diskLocks = await readDisk('locks');
    const diskTasks = await readDisk('tasks');
    const diskExecs = await readDisk('executions');
    const tmpArtifacts = [...(await fs.readdir(path.join(flowRoot, 'journal')).catch(() => [])),
      ...(await fs.readdir(path.join(flowRoot, 'events')).catch(() => []))].filter((f) => /\.tmp/.test(f));
    const running = diskTasks.filter((t) => t.status === 'running');
    const orphanExecs = diskExecs.filter((e) => !diskTasks.some((t) => t.execution_id === e.id));
    record('S10', 'filesystem audit finds no orphaned locks, tasks or executions',
      diskLocks.length === 0 && running.length === 0 && orphanExecs.length === 0 && tmpArtifacts.length === 0 ? 'PASS' : 'FAIL',
      `locks=${diskLocks.length} running_tasks=${running.length} executions_without_tasks=${orphanExecs.length} tmp_files=${tmpArtifacts.length}`);

    // --- S11: D1 gate -------------------------------------------------------
    const d1Resource = 'tgg-world:d1-project';
    await call('POST', '/v1/flow/locks/acquire', { resource: d1Resource, agent_id: 'kilo-planner', ttl_ms: 120000 });
    const d1Before = (await executionsFor('d1-project')).length;
    const d1 = await call('POST', '/v1/flow/execute', { instruction: 'must be refused', project_id: 'd1-project', created_by: 'freebuff-exec', wait_ms: 5000 });
    const d1After = (await executionsFor('d1-project')).length;
    record('S11', 'D1: a refused execute creates no execution',
      [400, 403, 409].includes(d1.status) && d1After === d1Before ? 'PASS' : 'FAIL',
      `status=${d1.status} error=${d1.json?.error ?? null} executions_before=${d1Before} after=${d1After}`);

    // --- S12: D2/F18 gate ---------------------------------------------------
    const d2Resource = 'tgg-world:d2-dead';
    const d2 = await call('POST', '/v1/flow/locks/acquire', { resource: d2Resource, agent_id: 'kilo-planner', ttl_ms: 900, fence_token: 'd2-token' });
    const d2Expires = Date.parse(d2.json?.lock?.expires_at || '');
    while (Number.isFinite(d2Expires) && Date.now() < d2Expires + 300) await sleep(50);
    await call('PATCH', '/v1/flow/agents/kilo-planner', { status: 'offline' });
    const d2Steal = await call('POST', '/v1/flow/locks/acquire', { resource: d2Resource, agent_id: 'freebuff-exec', ttl_ms: 60000 });
    const d2TokenRotated = d2Steal.json?.lock?.fence_token && d2Steal.json.lock.fence_token !== 'd2-token';
    record('S12', 'D2/F18: a dead owner\'s expired lock is recoverable with a new token',
      d2.status === 200 && d2Steal.status === 200 && Boolean(d2TokenRotated) ? 'PASS' : 'FAIL',
      `owner_offline=true holder_still=${(await locksFor(d2Resource))[0]?.locked_by ?? null} takeover=${d2Steal.status} token_rotated=${Boolean(d2TokenRotated)}`);

    // --- S13: live owner is never stolen (must hold at every commit) --------
    // S12 marked the planner offline; restore it so this check tests liveness,
    // not the previous step's side effect.
    await call('PATCH', '/v1/flow/agents/kilo-planner', { status: 'online' });
    const d3Resource = 'tgg-world:d3-live';
    const d3 = await call('POST', '/v1/flow/locks/acquire', { resource: d3Resource, agent_id: 'kilo-planner', ttl_ms: 900 });
    await call('POST', '/v1/flow/agents/kilo-planner/heartbeat', {});
    const d3Expires = Date.parse(d3.json?.lock?.expires_at || '');
    while (Number.isFinite(d3Expires) && Date.now() < d3Expires + 250) await sleep(50);
    const d3Steal = await call('POST', '/v1/flow/locks/acquire', { resource: d3Resource, agent_id: 'freebuff-exec', ttl_ms: 60000 });
    record('S13', 'a live owner is never displaced', d3.status === 200 && d3Steal.status === 409 ? 'PASS' : 'FAIL',
      `holder_live=true challenger=${d3Steal.status} error=${d3Steal.json?.error ?? null}`);
  } catch (e) {
    record('SX', 'harness completed without an internal error', 'FAIL', String(e.message || e));
  } finally {
    await stopServer('SIGTERM');
  }

  const failed = steps.filter((s) => s.status === 'FAIL').length;
  const blocked = steps.filter((s) => s.status === 'BLOCKED').length;
  const passed = steps.filter((s) => s.status === 'PASS').length;

  const summary = {
    commit, flowDir, tempRoot, evidencePath,
    passed, failed, blocked,
    phase5: failed === 0 && blocked === 0 ? 'ELIGIBLE' : 'NO-GO',
    steps,
  };

  const lines = [
    '# TGG FLOW shared-objective harness run',
    `recorded: ${new Date().toISOString()}`,
    `commit: ${commit}`,
    `flow dir: ${flowDir}`,
    `temp root: ${tempRoot}`,
    `host: ${os.type()} ${os.release()}, node ${process.version}, uid ${typeof process.getuid === 'function' ? process.getuid() : 'n/a'}`,
    '',
    ...steps.map((s) => `${s.status.padEnd(7)} ${s.id} ${s.name} — ${s.detail}`),
    '',
    `passed=${passed} failed=${failed} blocked=${blocked}`,
    `Phase 5: ${summary.phase5}`,
    '',
    'Categories: S0-S3, S6-S13 are independent/local checks. S4-S5 require the',
    'real FreeBuff installation mutex and are BLOCKED. No step here certifies',
    'Kilo + FreeBuff joint execution.',
  ];
  await fs.writeFile(evidencePath, lines.join('\n') + '\n');

  if (!opts.keepTemp) await fs.rm(tempRoot, { recursive: true, force: true });

  if (opts.json) process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
  else {
    process.stdout.write(`\npassed=${passed} failed=${failed} blocked=${blocked}\nPhase 5: ${summary.phase5}\nevidence: ${evidencePath}\ntemp cleaned: ${!opts.keepTemp}\n`);
  }
  if (failed > 0) return 1;
  if (blocked > 0) return 2;
  return 0;
}

main().then((c) => process.exit(c)).catch((e) => { process.stderr.write('harness error: ' + (e.stack || e.message) + '\n'); process.exit(1); });
