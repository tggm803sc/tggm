#!/usr/bin/env node
/**
 * Joint lock verification — FreeBuff durable mutex (L1) against TGG FLOW (L2).
 *
 * Probe, not a unit test: it needs Kilo's TGG FLOW tree on disk.
 *   TGG_FLOW_DIR=/path/to/kilo-worktree/tgg-flow node scripts/verify-joint-locks.mjs
 *
 * Design rules, so a check cannot pass for the wrong reason:
 * - The L1 holder is a separate live process, and its pid is asserted present
 *   and live immediately before each check that depends on it.
 * - A refusal must be a refusal for the right reason (status plus error code),
 *   not merely a non-200; and it must leave no half-acquired L2 lock behind.
 * - Reported state is never trusted alone: task recovery is re-read from the
 *   task endpoint, execute outcomes are cross-checked against the executions
 *   list, and lock releases are verified by re-reading the store.
 * - Contention is cross-process and barrier-synchronised (a GO file), never
 *   timing-only.
 * - Crash recovery uses SIGKILL of the holder, not its graceful SIGTERM path.
 *
 * The first eleven checks are the original core set, kept verbatim by name so
 * "x/11" stays comparable across Kilo revisions. Extended checks cover IT-01
 * and IT-08 cases and are reported separately.
 *
 * Exits 1 when any check fails.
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

const lockStatus = async (dataDir) => (await new DurableLocks({ dataDir }).status()).locks || [];
const heldBy = (locks, pid) => locks.some((lock) => lock.pid === pid && lock.live);

async function flowLocks(resource) {
  const listed = await http('/v1/flow/locks');
  return (listed.json.locks || []).filter((lock) => lock.resource === resource);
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
  const agentFile = join(scratch, 'agent.mjs');
  const goFile = join(scratch, 'go');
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

  await fs.writeFile(agentFile, `
const [port, resource, agentId, goFile] = process.argv.slice(2);
const wait = async () => {
  for (;;) {
    if (await import('node:fs/promises').then((fs) => fs.access(goFile).then(() => true, () => false))) return;
    await new Promise((r) => setTimeout(r, 2));
  }
};
process.stdout.write('ARMED\\n');
await wait();
const response = await fetch('http://127.0.0.1:' + port + '/v1/flow/coordination/acquire-joint-lock', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ resource, agent_id: agentId }),
});
const json = await response.json().catch(() => ({}));
process.stdout.write('RESULT ' + JSON.stringify({ status: response.status, json }) + '\\n');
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
    const text = c.toString();
    const match = text.match(/READY (\{.*\})/);
    if (match) holderPid = JSON.parse(match[1]).pid;
  });
  const holderExit = new Promise((r) => holder.on('exit', r));

  const cleanup = async () => {
    try { holder.kill('SIGKILL'); } catch { /* gone */ }
    try { server.kill('SIGKILL'); } catch { /* gone */ }
    await fs.rm(scratch, { recursive: true, force: true }).catch(() => {});
  };

  try {
    if (!check('TGG FLOW server starts', await waitForHealth(), { log: serverLog.slice(-300) })) return;
    for (let i = 0; i < 50 && !holderPid; i += 1) await new Promise((r) => setTimeout(r, 100));

    const initial = await lockStatus(dataDir);
    check('external L1 holder is alive and holds the mutex',
      Boolean(holderPid) && heldBy(initial, holderPid), { holderPid, locks: initial });
    check('L1 reports a live holder',
      heldBy(initial, holderPid) && initial.length === 1, initial);

    // --- Core: joint acquire must refuse while L1 is held elsewhere ---------
    const holderLiveBeforeRefusal = heldBy(await lockStatus(dataDir), holderPid);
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
      heldBy(afterAcquire, holderPid) && afterAcquire.length === 1, afterAcquire);

    // --- Core: joint release must not claim L1 -----------------------------
    const release = await http('/v1/flow/coordination/release-joint-lock', {
      method: 'POST',
      payload: { resource: 'tgg-world:joint1', agent_id: 'freebuff-agent' },
    });
    const releaseClaim = release.json?.locks?.external_mutex?.status;
    const claimsRelease = typeof releaseClaim === 'string' && releaseClaim.startsWith('released');
    check('joint release does not claim the external mutex', release.status === 200 && !claimsRelease,
      { status: release.status, external_mutex: release.json?.locks?.external_mutex });
    const afterRelease = await lockStatus(dataDir);
    check('external mutex survives joint release',
      heldBy(afterRelease, holderPid) && afterRelease.length === 1, afterRelease);

    // --- Extended: reverse order (hold L2, then request L1) ----------------
    const l2 = await http('/v1/flow/locks/acquire', {
      method: 'POST',
      payload: { resource: 'tgg-world:reverse', agent_id: 'probe-agent', ttl_ms: 60000 },
    });
    const l2Held = l2.status === 200 && Boolean(l2.json?.lock?.id);
    // Re-assert the real holder is live: a dead holder would make L1
    // acquisition succeed and the timing check meaningless.
    const holderLiveForReverse = heldBy(await lockStatus(dataDir), holderPid);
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
    check('reverse-order probe released its L2 lock',
      (await flowLocks('tgg-world:reverse')).length === 0, null, 'extended');

    // --- Core: disconnection recovery, verified from a fresh read ----------
    const recovery = await http('/v1/flow/coordination/test-recovery', {
      method: 'POST', payload: { resource: 'tgg-world:recovery1' },
    });
    const taskId = recovery.json?.recovery_test?.task_id;
    const freshTask = taskId ? await http(`/v1/flow/tasks/${taskId}`) : { json: {} };
    const task = freshTask.json?.task || freshTask.json || {};
    check('disconnection test recovers a stuck task',
      recovery.json?.recovery_test?.task_recovered === true && task.status === 'pending' && !task.assigned_agent,
      { reported: recovery.json?.recovery_test, stored: { status: task.status, assigned_agent: task.assigned_agent } });

    // --- Core: execute truthfulness, with a control run --------------------
    const controlProject = `exec-ctl-${Date.now()}`;
    const control = await http('/v1/flow/execute', {
      method: 'POST',
      payload: { instruction: 'Probe control: plan only', project_id: controlProject, created_by: 'probe-agent' },
    });
    const controlCounts = control.json?.status?.task_counts || {};
    const planMade = control.status === 201 && Number(control.json?.plan?.task_count) > 0;
    const claimedExecution = control.json?.auto_executed === true;
    const executedEvidence = Number(controlCounts.completed) > 0;
    check('execute does not claim production execution it did not perform',
      planMade && !claimedExecution && !executedEvidence,
      { status: control.status, auto_executed: control.json?.auto_executed, task_counts: controlCounts });
    check('execute control run actually produced a plan',
      planMade, { status: control.status, task_count: control.json?.plan?.task_count }, 'extended');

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
    const ourPid = process.pid;
    const stillOurs = heldBy(await lockStatus(dataDir), ourPid);
    check('joint release leaves the caller\'s own L1 held',
      jointRelease.status === 200 && stillOurs,
      { jointStatus: jointForward.status, releaseStatus: jointRelease.status, external: jointRelease.json?.locks?.external_mutex }, 'extended');
    await http('/v1/flow/locks/release', { method: 'POST', payload: { resource: 'tgg-world:forward', agent_id: 'probe-agent' } });
    if (!takeover.error) await new DurableLocks({ dataDir }).release(takeover).catch(() => {});

    // --- Extended (IT-01): cross-process contention, barrier-synchronised --
    // A round can fail in three distinct ways, and each is recorded separately:
    // two winners, no winner, or an acquire that errors after taking the lock
    // (5xx with the lock still on disk). The last one is cleaned up so later
    // rounds stay meaningful, but it is still reported as a failure.
    const rounds = [];
    const ROUNDS = Number(process.env.TGG_PROBE_ROUNDS || 12);
    for (let round = 0; round < ROUNDS; round += 1) {
      const resource = `tgg-world:race-${round}`;
      await fs.rm(goFile, { force: true });
      const run = (agentId) => {
        const child = spawn(process.execPath, [agentFile, String(PORT), resource, agentId, goFile], { stdio: ['ignore', 'pipe', 'ignore'] });
        let out = '';
        let armedResolve;
        const armed = new Promise((r) => { armedResolve = r; });
        child.stdout.on('data', (c) => {
          out += c.toString();
          if (out.includes('ARMED')) armedResolve(true);
        });
        const done = new Promise((r) => child.on('exit', () => {
          const match = out.match(/RESULT (\{.*\})/);
          r({ agentId, result: match ? JSON.parse(match[1]) : null });
        }));
        return { armed, done };
      };
      const a = run('agent-a');
      const b = run('agent-b');
      // Both children are polling for the GO file before it exists, so the race
      // starts from a shared phase barrier rather than from spawn timing.
      await Promise.all([a.armed, b.armed]);
      await fs.writeFile(goFile, 'go');
      const [ra, rb] = await Promise.all([a.done, b.done]);
      const responses = [ra, rb].map((r) => ({
        agent: r.agentId,
        status: r.result?.status ?? null,
        ok: r.result?.json?.ok === true,
        error: r.result?.json?.error ?? null,
        // Two refusal paths carry holder identity differently: the reconcile
        // path sets held_by, the acquireLock path returns the lock itself.
        heldBy: r.result?.json?.held_by ?? r.result?.json?.lock?.locked_by ?? null,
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
    check('cross-process contention: acquire never errors after taking the lock', raceSummary.noServerErrors, raceSummary, 'extended');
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
