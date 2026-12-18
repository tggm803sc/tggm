#!/usr/bin/env node
/**
 * Joint lock verification — FreeBuff durable mutex (L1) against TGG FLOW (L2).
 *
 * Probe, not a unit test: it needs Kilo's TGG FLOW tree on disk.
 *   TGG_FLOW_DIR=/path/to/kilo-worktree/tgg-flow node scripts/verify-joint-locks.mjs
 *
 * Design rules, so a check cannot pass for the wrong reason:
 * - Every participant that matters is a separate process: the L1 holder, both
 *   contenders, and the TTL/fencing actors. Phase changes are triggered by GO
 *   files, never by spawn timing.
 * - The L1 holder is asserted live (process level and store level) immediately
 *   before each check that depends on it.
 * - A refusal must be a refusal for the right reason (status plus error), not
 *   merely a non-200; and it must leave no half-acquired lock behind.
 * - Reported state is never trusted alone: task recovery is re-read from the
 *   task endpoint, execute outcomes from the executions list, and releases from
 *   the lock store.
 * - Crash recovery uses SIGKILL, so the holder's graceful path is not what is
 *   being measured.
 *
 * The first eleven checks are the original core set, kept verbatim by name so
 * "x/11" stays comparable across Kilo revisions. Extended checks are reported
 * separately and never downgraded to warnings: any failure exits 1.
 */
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { DurableLocks, LOCK_BUSY } from '../server/lib/lock.mjs';

const FLOW_DIR = resolve(process.env.TGG_FLOW_DIR || '');
const PORT = Number(process.env.TGG_FLOW_PORT || (12000 + Math.floor(Math.random() * 1000)));
const BASE = `http://127.0.0.1:${PORT}`;
const L1_WAIT_MS = Number(process.env.TGG_PROBE_WAIT_MS || 400);
const ROUNDS = Number(process.env.TGG_PROBE_ROUNDS || 12);
const TTL_MS = Number(process.env.TGG_PROBE_TTL_MS || 1200);
const results = [];

const check = (name, pass, detail, group = 'core') => {
  results.push({ name, pass, detail, group });
  process.stdout.write(`${pass ? 'PASS' : 'FAIL'}  [${group}] ${name}${detail ? ` — ${JSON.stringify(detail)}` : ''}\n`);
  return pass;
};

async function http(path, { method = 'GET', payload } = {}) {
  const response = await fetch(BASE + path, {
    method,
    headers: payload ? { 'content-type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  return { status: response.status, json: await response.json().catch(() => ({})) };
}

async function waitForHealth(retries = 80) {
  for (let i = 0; i < retries; i += 1) {
    try {
      const response = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const processAlive = (pid) => {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch { return false; }
};
const lockStatus = async (dataDir) => (await new DurableLocks({ dataDir }).status()).locks || [];
const heldBy = (locks, pid) => locks.some((lock) => lock.pid === pid && lock.live);

async function flowLocks(resource) {
  const listed = await http('/v1/flow/locks');
  return (listed.json.locks || []).filter((lock) => lock.resource === resource);
}

/** Spawn a child that prints ARMED, waits for goFile, then prints RESULT {...}. */
function armedChild(file, args, goFile) {
  const child = spawn(process.execPath, [file, ...args, goFile], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let armedResolve;
  const armed = new Promise((r) => { armedResolve = r; });
  child.stdout.on('data', (c) => {
    out += c.toString();
    if (out.includes('ARMED')) armedResolve(true);
  });
  const done = new Promise((r) => child.on('exit', () => {
    const match = out.match(/RESULT (\{.*\})/);
    r(match ? JSON.parse(match[1]) : null);
  }));
  return { child, armed, done };
}

async function main() {
  if (!FLOW_DIR || !await fs.stat(join(FLOW_DIR, 'server.mjs')).then(() => true, () => false)) {
    process.stderr.write("TGG_FLOW_DIR must point at Kilo's tgg-flow directory (contains server.mjs).\n");
    process.exit(2);
  }

  const scratch = await fs.mkdtemp(join(tmpdir(), 'tgg-joint-'));
  const dataDir = join(scratch, 'data');
  const flowRoot = join(scratch, 'flow');
  const holderFile = join(scratch, 'holder.mjs');
  const racerFile = join(scratch, 'racer.mjs');
  const l2holdFile = join(scratch, 'l2hold.mjs');
  const l2acqFile = join(scratch, 'l2acquire.mjs');
  const goFile = join(scratch, 'go');
  const fenceGo = join(scratch, 'fence-go');
  await fs.mkdir(dataDir, { recursive: true });

  await fs.writeFile(holderFile, `
import { DurableLocks } from ${JSON.stringify(resolve('server/lib/lock.mjs'))};
const locks = new DurableLocks({ dataDir: ${JSON.stringify(dataDir)} });
const held = await locks.acquire({ operation: 'joint-probe external holder' });
process.stdout.write('READY ' + JSON.stringify({ pid: process.pid }) + '\\n');
const stop = async () => { await locks.release(held).catch(() => {}); process.exit(0); };
process.on('SIGTERM', stop);
setInterval(() => {}, 1000);
`);

  await fs.writeFile(racerFile, `
const [port, resource, agentId, goFile] = process.argv.slice(2);
const fs = await import('node:fs/promises');
process.stdout.write('ARMED\\n');
for (;;) {
  if (await fs.access(goFile).then(() => true, () => false)) break;
  await new Promise((r) => setTimeout(r, 2));
}
const response = await fetch('http://127.0.0.1:' + port + '/v1/flow/coordination/acquire-joint-lock', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ resource, agent_id: agentId }),
});
const json = await response.json().catch(() => ({}));
process.stdout.write('RESULT ' + JSON.stringify({ status: response.status, json }) + '\\n');
`);

  // Holds an L2 lease, stays alive past its TTL, then — after the probe hands
  // ownership to another process — attempts a protected mutation and a release
  // using the credentials it still believes are valid.
  await fs.writeFile(l2holdFile, `
const [port, resource, agentId, lockId, ttl, taskId, fenceGo] = process.argv.slice(2);
const fs = await import('node:fs/promises');
const base = 'http://127.0.0.1:' + port;
const call = async (method, path, payload) => {
  const response = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return { status: response.status, json: await response.json().catch(() => ({})) };
};
const acquire = await call('POST', '/v1/flow/locks/acquire', { resource, agent_id: agentId, lock_id: lockId, ttl_ms: Number(ttl) });
process.stdout.write('READY ' + JSON.stringify({ pid: process.pid, acquire }) + '\\n');
for (;;) {
  if (await fs.access(fenceGo).then(() => true, () => false)) break;
  await new Promise((r) => setTimeout(r, 2));
}
const mutation = await call('PATCH', '/v1/flow/tasks/' + taskId, { status: 'completed', output: 'stale-writer-after-fence' });
const release = await call('POST', '/v1/flow/locks/release', { resource, agent_id: agentId, lock_id: lockId });
process.stdout.write('RESULT ' + JSON.stringify({ mutation, release }) + '\\n');
`);

  await fs.writeFile(l2acqFile, `
const [port, resource, agentId, ttl, goFile] = process.argv.slice(2);
const fs = await import('node:fs/promises');
process.stdout.write('ARMED\\n');
for (;;) {
  if (await fs.access(goFile).then(() => true, () => false)) break;
  await new Promise((r) => setTimeout(r, 2));
}
const response = await fetch('http://127.0.0.1:' + port + '/v1/flow/locks/acquire', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ resource, agent_id: agentId, ttl_ms: Number(ttl) }),
});
process.stdout.write('RESULT ' + JSON.stringify({ status: response.status, json: await response.json().catch(() => ({})) }) + '\\n');
`);

  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: FLOW_DIR,
    env: { ...process.env, TGG_FLOW_ROOT: flowRoot, TGG_FLOW_PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  server.stdout.on('data', (c) => { serverLog += c.toString(); });
  server.stderr.on('data', (c) => { serverLog += c.toString(); });

  const holder = spawn(process.execPath, [holderFile], { stdio: ['ignore', 'pipe', 'pipe'] });
  let holderPid = null;
  holder.stdout.on('data', (c) => {
    const match = c.toString().match(/READY (\{.*\})/);
    if (match) holderPid = JSON.parse(match[1]).pid;
  });
  const holderExit = new Promise((r) => holder.on('exit', r));

  let ttlHolder = null;
  const cleanup = async () => {
    try { holder.kill('SIGKILL'); } catch { /* gone */ }
    try { if (ttlHolder) ttlHolder.kill('SIGKILL'); } catch { /* gone */ }
    try { server.kill('SIGKILL'); } catch { /* gone */ }
    await fs.rm(scratch, { recursive: true, force: true }).catch(() => {});
  };

  try {
    if (!check('TGG FLOW server starts', await waitForHealth(), { log: serverLog.slice(-300) })) return;
    // Kilo 4516f43 enforces agent permissions (F8): unregistered callers are
    // denied. Registration is a prerequisite for every later call, not a way to
    // bypass an assertion.
    for (const id of ['freebuff-agent', 'agent-a', 'agent-b', 'probe-agent', 'ttl-holder', 'ttl-holder-b', 'test-recovery-agent']) {
      await http('/v1/flow/agents', { method: 'POST', payload: { id, name: id, agent_type: 'kilo', capabilities: ['joint-probe'] } });
    }
    for (let i = 0; i < 50 && !holderPid; i += 1) await sleep(100);

    const initial = await lockStatus(dataDir);
    // Process-level liveness: the holder must be a running process, not a record.
    check('external L1 holder is alive and holds the mutex',
      processAlive(holderPid) && heldBy(initial, holderPid), { holderPid, alive: processAlive(holderPid), locks: initial });
    // Store-level liveness: exactly one lock, reported live, with that pid.
    check('L1 reports a live holder', initial.length === 1 && heldBy(initial, holderPid), initial);

    // --- Core: joint acquire must refuse while L1 is held elsewhere ---------
    const holderLiveBeforeRefusal = processAlive(holderPid) && heldBy(await lockStatus(dataDir), holderPid);
    const acquire = await http('/v1/flow/coordination/acquire-joint-lock', {
      method: 'POST',
      payload: { resource: 'tgg-world:joint1', agent_id: 'freebuff-agent', project_id: 'joint1' },
    });
    const externalStatus = acquire.json?.locks?.external_mutex?.status;
    const claimsExternal = typeof externalStatus === 'string' && externalStatus.startsWith('acquired');
    const refused = acquire.status === 409 && !claimsExternal;
    check('joint acquire refuses while another process holds L1',
      holderLiveBeforeRefusal && refused,
      { holderLive: holderLiveBeforeRefusal, status: acquire.status, external_mutex: acquire.json?.locks?.external_mutex, error: acquire.json?.error });
    const refusalLocks = await flowLocks('tgg-world:joint1');
    check('joint acquire leaves no TGG FLOW lock when it refuses',
      refused && refusalLocks.length === 0,
      { refused, locks: refusalLocks }, 'extended');

    // --- Core: it must not displace the holder -----------------------------
    const afterAcquire = await lockStatus(dataDir);
    check('joint acquire does not displace the external holder',
      processAlive(holderPid) && heldBy(afterAcquire, holderPid) && afterAcquire.length === 1, afterAcquire);

    // --- Core: joint release must not claim L1 -----------------------------
    const releaseL2 = await http('/v1/flow/locks/acquire', {
      method: 'POST',
      payload: { resource: 'tgg-world:joint1', agent_id: 'freebuff-agent', ttl_ms: 60000 },
    });
    const release = await http('/v1/flow/coordination/release-joint-lock', {
      method: 'POST',
      payload: { resource: 'tgg-world:joint1', agent_id: 'freebuff-agent' },
    });
    const releaseClaim = release.json?.locks?.external_mutex?.status;
    const claimsRelease = typeof releaseClaim === 'string' && releaseClaim.startsWith('released');
    check('joint release does not claim the external mutex',
      releaseL2.status === 200 && release.status === 200 && !claimsRelease,
      { l2Acquired: releaseL2.status, status: release.status, external_mutex: release.json?.locks?.external_mutex });
    const afterRelease = await lockStatus(dataDir);
    check('external mutex survives joint release',
      processAlive(holderPid) && heldBy(afterRelease, holderPid) && afterRelease.length === 1, afterRelease);

    // --- Extended: reverse order (hold L2, then request L1) ----------------
    const l2 = await http('/v1/flow/locks/acquire', {
      method: 'POST',
      payload: { resource: 'tgg-world:reverse', agent_id: 'probe-agent', ttl_ms: 60000 },
    });
    const l2Held = l2.status === 200 && Boolean(l2.json?.lock?.id);
    const holderLiveForReverse = processAlive(holderPid) && heldBy(await lockStatus(dataDir), holderPid);
    const reverseStart = Date.now();
    let reverseOutcome;
    try {
      const handle = await new DurableLocks({ dataDir, waitMs: L1_WAIT_MS }).acquire({ operation: 'probe reverse order' });
      await new DurableLocks({ dataDir }).release(handle).catch(() => {});
      reverseOutcome = { acquired: true };
    } catch (error) {
      reverseOutcome = { acquired: false, code: error.code, message: error.message };
    }
    const reverseElapsed = Date.now() - reverseStart;
    check('reverse order (hold L2, request L1) fails within the bounded wait',
      l2Held && holderLiveForReverse && reverseOutcome.acquired === false && reverseOutcome.code === LOCK_BUSY && reverseElapsed < 3000,
      { l2Held, holderLiveForReverse, reverseElapsed, ...reverseOutcome }, 'extended');
    await http('/v1/flow/locks/release', { method: 'POST', payload: { resource: 'tgg-world:reverse', agent_id: 'probe-agent' } });

    // --- Core: disconnection recovery, verified from a fresh read ----------
    const recovery = await http('/v1/flow/coordination/test-recovery', {
      method: 'POST', payload: { resource: 'tgg-world:recovery1' },
    });
    const recoveryTaskId = recovery.json?.recovery_test?.task_id;
    const freshTask = recoveryTaskId ? await http(`/v1/flow/tasks/${recoveryTaskId}`) : { json: {} };
    const recoveryTask = freshTask.json?.task || freshTask.json || {};
    check('disconnection test recovers a stuck task',
      recovery.json?.recovery_test?.task_recovered === true && recoveryTask.status === 'pending' && !recoveryTask.assigned_agent,
      { reported: recovery.json?.recovery_test, stored: { status: recoveryTask.status, assigned_agent: recoveryTask.assigned_agent } });

    // --- Core: execute truthfulness, with a control run --------------------
    const controlProject = `exec-ctl-${Date.now()}`;
    const control = await http('/v1/flow/execute', {
      method: 'POST',
      payload: { instruction: 'Probe control: plan only', project_id: controlProject, created_by: 'probe-agent' },
    });
    const controlCounts = control.json?.status?.task_counts || {};
    // 202 is an honest acceptance: the plan exists and nothing was executed.
    const planMade = [200, 201, 202].includes(control.status) && Number(control.json?.plan?.task_count) > 0;
    const claimedExecution = control.json?.auto_executed === true;
    const executedEvidence = Number(controlCounts.completed) > 0;
    check('execute does not claim production execution it did not perform',
      planMade && !claimedExecution && !executedEvidence,
      { status: control.status, plan_task_count: control.json?.plan?.task_count, auto_executed: control.json?.auto_executed, task_counts: controlCounts });

    const execProject = `exec-${Date.now()}`;
    const execResource = `tgg-world:${execProject}`;
    const execLock = await http('/v1/flow/locks/acquire', {
      method: 'POST',
      payload: { resource: execResource, agent_id: 'agent-a', ttl_ms: 120000 },
    });
    const execLockHeld = execLock.status === 200 && Boolean(execLock.json?.lock?.id);
    const executionsFor = async (projectId) => {
      const listed = await http('/v1/flow/executions?limit=1000');
      return (listed.json.executions || []).filter((exec) => exec.project_id === projectId);
    };
    const before = await executionsFor(execProject);
    const execute = await http('/v1/flow/execute', {
      method: 'POST',
      payload: { instruction: 'Probe contention: must be refused', project_id: execProject, created_by: 'agent-b' },
    });
    const after = await executionsFor(execProject);
    const created = after.length - before.length;
    check('execute refuses while the project lock is held by another agent',
      execLockHeld && execute.status === 409,
      { lock_held: execLockHeld, status: execute.status, error: execute.json?.error });
    check('refused execute created no execution',
      execLockHeld && created === 0, { createdExecutions: created }, 'extended');
    await http('/v1/flow/locks/release', { method: 'POST', payload: { resource: execResource, agent_id: 'agent-a' } });

    // --- Core: stale L1 takeover after SIGKILL (no graceful release) --------
    holder.kill('SIGKILL');
    await holderExit;
    const takeoverStart = Date.now();
    let takeover;
    try {
      takeover = await new DurableLocks({ dataDir, waitMs: 3000 }).acquire({ operation: 'probe takeover after SIGKILL' });
    } catch (error) {
      takeover = { error };
    }
    const takeoverMs = Date.now() - takeoverStart;
    const afterTakeover = await lockStatus(dataDir);
    check('L1 recovers the mutex after the holder exits',
      !takeover.error && afterTakeover.some((lock) => lock.operation === 'probe takeover after SIGKILL' && lock.live),
      { takeoverMs, locks: afterTakeover });

    // --- Extended: forward order works, and release while holding L1 -------
    const forwardLock = await http('/v1/flow/locks/acquire', {
      method: 'POST',
      payload: { resource: 'tgg-world:forward', agent_id: 'probe-agent', ttl_ms: 60000 },
    });
    check('forward order (hold L1, acquire L2) succeeds',
      !takeover.error && forwardLock.status === 200 && Boolean(forwardLock.json?.lock?.id),
      { status: forwardLock.status }, 'extended');

    const jointForward = await http('/v1/flow/coordination/acquire-joint-lock', {
      method: 'POST',
      payload: { resource: 'tgg-world:forward-release', agent_id: 'probe-agent' },
    });
    const jointRelease = await http('/v1/flow/coordination/release-joint-lock', {
      method: 'POST',
      payload: { resource: 'tgg-world:forward-release', agent_id: 'probe-agent' },
    });
    const stillOurs = heldBy(await lockStatus(dataDir), process.pid);
    check('joint release leaves the caller\'s own L1 held',
      jointRelease.status === 200 && stillOurs,
      { jointStatus: jointForward.status, releaseStatus: jointRelease.status, external: jointRelease.json?.locks?.external_mutex }, 'extended');
    await http('/v1/flow/locks/release', { method: 'POST', payload: { resource: 'tgg-world:forward', agent_id: 'probe-agent' } });
    if (!takeover.error) await new DurableLocks({ dataDir }).release(takeover).catch(() => {});

    // --- Extended: live-holder TTL expiry, separate processes --------------
    // The lease holder is a child that stays alive; the challenger is a second
    // child. If the lease can be taken while the holder lives, the holder has
    // silently lost ownership (Kilo's TTL steal), which is what is measured.
    const ttlResource = 'tgg-world:ttl';
    const fenceSetup = await (async () => {
      const exec = await http('/v1/flow/executions', {
        method: 'POST',
        payload: { definition_id: 'probe-fence-def', project_id: 'probe-fence', created_by: 'probe-agent' },
      });
      const executionId = exec.json?.execution?.id;
      if (!executionId) return { error: `execution:${exec.status}` };
      const createdTask = await http('/v1/flow/tasks', {
        method: 'POST',
        payload: { execution_id: executionId, task_name: 'fence probe task', project_id: 'probe-fence', assigned_agent: 'ttl-holder', task_type: 'probe' },
      });
      const id = createdTask.json?.task?.id;
      return id ? { taskId: id, executionId } : { error: `task:${createdTask.status}` };
    })();

    ttlHolder = spawn(process.execPath, [
      l2holdFile, String(PORT), ttlResource, 'ttl-holder', 'lock-ttl-probe', String(TTL_MS), fenceSetup.taskId || 'none', fenceGo,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let ttlOut = '';
    let ttlReady = null;
    ttlHolder.stdout.on('data', (c) => {
      ttlOut += c.toString();
      const match = ttlOut.match(/READY (\{.*\})/);
      if (match && !ttlReady) {
        try { ttlReady = JSON.parse(match[1]); } catch { /* split chunk */ }
      }
    });
    const ttlHolderExit = new Promise((r) => ttlHolder.on('exit', () => r(true)));
    for (let i = 0; i < 100 && !ttlReady; i += 1) await sleep(50);

    const ttlAcquired = ttlReady?.acquire?.status === 200 && Boolean(ttlReady?.acquire?.json?.lock?.id);
    const expiresAt = Date.parse(ttlReady?.acquire?.json?.lock?.expires_at || '');
    // A TTL test must wait for the TTL; the wait is anchored to the stored
    // expiry, not to a guessed duration.
    while (Number.isFinite(expiresAt) && Date.now() < expiresAt + 250) await sleep(50);
    const leaseExpired = Number.isFinite(expiresAt) && Date.now() >= expiresAt;

    const stealGo = join(scratch, 'steal-go');
    await fs.rm(stealGo, { force: true });
    const challenger = armedChild(l2acqFile, [String(PORT), ttlResource, 'ttl-holder-b', '120000'], stealGo);
    await challenger.armed;
    await fs.writeFile(stealGo, 'go');
    const stealResult = await challenger.done;

    check('live holder keeps its L2 lock past TTL expiry',
      ttlAcquired && leaseExpired && processAlive(ttlReady.pid) && stealResult?.status === 409,
      {
        ttlAcquired,
        leaseExpired,
        holderAlive: processAlive(ttlReady?.pid),
        challengerStatus: stealResult?.status ?? null,
        challengerError: stealResult?.json?.error ?? null,
        locks: await flowLocks(ttlResource),
      }, 'extended');

    // Guarantee a different process owns the resource while the original
    // holder still believes it does, whichever way the TTL check went.
    if (!(stealResult?.status === 200 && stealResult?.json?.ok)) {
      await http('/v1/flow/locks/release', { method: 'POST', payload: { resource: ttlResource, agent_id: 'ttl-holder' } });
      await http('/v1/flow/locks/acquire', { method: 'POST', payload: { resource: ttlResource, agent_id: 'ttl-holder-b', ttl_ms: 120000 } });
    }
    const ownerNow = (await flowLocks(ttlResource))[0]?.locked_by ?? null;
    await fs.writeFile(fenceGo, 'go');
    // The child passed READY before the fence opened, so its RESULT comes from
    // the buffer accumulated since spawn — a listener attached now would miss it.
    const exited = await Promise.race([ttlHolderExit, sleep(15000).then(() => false)]);
    if (!exited) ttlHolder.kill('SIGKILL');
    const staleBody = ttlOut.match(/RESULT (\{.*\})/);
    const stale = staleBody ? JSON.parse(staleBody[1]) : null;
    const taskAfter = fenceSetup.taskId ? await http(`/v1/flow/tasks/${fenceSetup.taskId}`) : { json: {} };
    const taskNow = taskAfter.json?.task || {};

    check('fencing: a stale writer cannot mutate after losing the lock',
      Boolean(stale) && ownerNow === 'ttl-holder-b' && [403, 409].includes(stale.mutation?.status) && taskNow.status !== 'completed',
      { ownerNow, setup: fenceSetup, mutationStatus: stale?.mutation?.status ?? null, mutationError: stale?.mutation?.json?.error ?? null, storedStatus: taskNow.status }, 'extended');
    check('fencing: a stale writer cannot release the new owner\'s lock',
      Boolean(stale) && [403, 409].includes(stale.release?.status) && ownerNow === 'ttl-holder-b' && (await flowLocks(ttlResource))[0]?.locked_by === 'ttl-holder-b',
      { ownerNow, releaseStatus: stale?.release?.status ?? null, releaseError: stale?.release?.json?.error ?? null, locks: await flowLocks(ttlResource) }, 'extended');
    await http('/v1/flow/locks/release', { method: 'POST', payload: { resource: ttlResource, agent_id: 'ttl-holder-b' } });

    // --- Extended (IT-01): cross-process contention, barrier-synchronised --
    // A round can fail in distinct ways, and each is recorded separately: two
    // winners, no winner, or an acquire that errors after taking the lock (5xx
    // with the lock still on disk). The last one is cleaned up so later rounds
    // stay meaningful, but it is still reported as a failure.
    const rounds = [];
    for (let round = 0; round < ROUNDS; round += 1) {
      const resource = `tgg-world:race-${round}`;
      await fs.rm(goFile, { force: true });
      const a = armedChild(racerFile, [String(PORT), resource, 'agent-a'], goFile);
      const b = armedChild(racerFile, [String(PORT), resource, 'agent-b'], goFile);
      await Promise.all([a.armed, b.armed]);
      await fs.writeFile(goFile, 'go');
      const [ra, rb] = await Promise.all([a.done, b.done]);
      const responses = [
        { agent: 'agent-a', result: ra },
        { agent: 'agent-b', result: rb },
      ].map(({ agent, result }) => ({
        agent,
        status: result?.status ?? null,
        ok: result?.json?.ok === true,
        error: result?.json?.error ?? null,
        // Two refusal paths carry holder identity differently: the reconcile
        // path sets held_by, the acquireLock path returns the lock itself.
        heldBy: result?.json?.held_by ?? result?.json?.lock?.locked_by ?? null,
      }));
      const winners = responses.filter((r) => r.status === 200 && r.ok);
      const winner = winners.length === 1 ? winners[0] : null;
      const other = responses.find((r) => r !== winner);
      let locks = await flowLocks(resource);
      const record = {
        round,
        winner: winner?.agent ?? null,
        loserStatus: other?.status ?? null,
        loserHolder: other?.heldBy ?? null,
        statuses: responses.map((r) => `${r.agent}:${r.status}${r.error ? `(${r.error})` : ''}`),
        locksAfterAcquire: locks.length,
        serverErrors: responses.filter((r) => r.status >= 500).map((r) => r.error),
        orphaned: Boolean(!winner && locks.length > 0),
        forcedCleanup: false,
      };
      if (winner) {
        await http('/v1/flow/coordination/release-joint-lock', { method: 'POST', payload: { resource, agent_id: winner.agent } });
        locks = await flowLocks(resource);
      }
      if (locks.length) {
        await http('/v1/flow/locks/release', { method: 'POST', payload: { resource, agent_id: locks[0].locked_by } });
        locks = await flowLocks(resource);
        if (locks.length) {
          // Scratch tree only: the probe created this lock file, and leaving it
          // would silently change the meaning of later rounds.
          await fs.rm(join(flowRoot, 'locks', `${resource}.json`), { force: true });
          locks = await flowLocks(resource);
          record.forcedCleanup = true;
        }
      }
      record.leftover = locks.length;
      rounds.push(record);
    }
    const raceSummary = {
      rounds: rounds.length,
      exactlyOneWinner: rounds.every((r) => r.winner && r.loserStatus === 409 && r.locksAfterAcquire === 1),
      loserSawHolder: rounds.every((r) => typeof r.loserHolder === 'string' && r.loserHolder === r.winner),
      noServerErrors: rounds.every((r) => r.serverErrors.length === 0),
      noOrphanedLock: rounds.every((r) => !r.orphaned),
      noLeftoverLocks: rounds.every((r) => r.leftover === 0),
      errorRounds: rounds.filter((r) => r.serverErrors.length).map((r) => ({ round: r.round, errors: r.serverErrors, orphaned: r.orphaned })),
      detail: rounds,
    };
    check('cross-process contention: exactly one winner per round', raceSummary.exactlyOneWinner, raceSummary, 'extended');
    check('cross-process contention: loser is told who holds the lock', raceSummary.loserSawHolder, raceSummary, 'extended');
    check('cross-process contention: no acquire request returns a server error', raceSummary.noServerErrors, raceSummary, 'extended');
    check('cross-process contention: a failed acquire leaves no orphaned lock', raceSummary.noOrphanedLock, raceSummary, 'extended');
    check('cross-process contention: release leaves no lock behind', raceSummary.noLeftoverLocks, raceSummary, 'extended');

    const finalLocks = await http('/v1/flow/locks');
    check('probe leaves no TGG FLOW locks behind', (finalLocks.json.locks || []).length === 0,
      { locks: finalLocks.json.locks || [] }, 'extended');
    check('probe leaves no L1 lock behind', (await lockStatus(dataDir)).length === 0,
      { locks: await lockStatus(dataDir) }, 'extended');
  } finally {
    await cleanup();
  }
}

main()
  .catch((error) => { check('probe completed', false, { error: String(error?.message || error) }); })
  .finally(() => {
    const core = results.filter((r) => r.group === 'core');
    const extended = results.filter((r) => r.group === 'extended');
    const corePass = core.filter((r) => r.pass).length;
    const extPass = extended.filter((r) => r.pass).length;
    const failed = results.filter((r) => !r.pass).length;
    process.stdout.write(`\ncore ${corePass}/${core.length} · extended ${extPass}/${extended.length} · ${failed} failed\n`);
    process.exit(failed ? 1 : 0);
  });
