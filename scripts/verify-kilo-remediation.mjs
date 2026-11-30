#!/usr/bin/env node
/**
 * Independent verification of Kilo's F1–F8 remediation claims.
 *
 *   TGG_FLOW_DIR=/path/to/kilo/tgg-flow node scripts/verify-kilo-remediation.mjs
 *
 * Every check observes persisted state or a second endpoint; none accepts an
 * operation's own success report. Faults are injected (empty lock file, corrupt
 * journal, SIGKILL restart, 12-process duplicate race) rather than simulated.
 * Exits 1 if any check fails.
 */
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { DurableLocks } from '../server/lib/lock.mjs';

const FLOW_DIR = resolve(process.env.TGG_FLOW_DIR || '');
const PORT = Number(process.env.TGG_FLOW_PORT || (13000 + Math.floor(Math.random() * 900)));
const BASE = `http://127.0.0.1:${PORT}`;
const results = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, pass, detail) => {
  results.push({ name, pass });
  process.stdout.write(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${JSON.stringify(detail)}` : ''}\n`);
  return pass;
};

async function http(path, { method = 'GET', payload } = {}) {
  let response;
  try {
    response = await fetch(BASE + path, {
      method,
      headers: payload ? { 'content-type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(5000),
    });
  } catch (error) {
    // A wedged endpoint is a finding, not a reason to hang the whole run.
    return { status: 0, json: { error: 'request_failed: ' + String(error?.name || error) } };
  }
  return { status: response.status, json: await response.json().catch(() => ({})) };
}

async function waitForHealth(retries = 80) {
  for (let i = 0; i < retries; i += 1) {
    try {
      if ((await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(1000) })).ok) return true;
    } catch { /* not up */ }
    await sleep(250);
  }
  return false;
}

async function main() {
  if (!FLOW_DIR || !await fs.stat(join(FLOW_DIR, 'server.mjs')).then(() => true, () => false)) {
    process.stderr.write("TGG_FLOW_DIR must point at Kilo's tgg-flow directory.\n");
    process.exit(2);
  }
  const scratch = await fs.mkdtemp(join(tmpdir(), 'tgg-remed-'));
  const flowRoot = join(scratch, 'flow');
  const posterFile = join(scratch, 'poster.mjs');
  const goFile = join(scratch, 'go');
  const l1File = join(scratch, 'l1holder.mjs');
  const l1Data = join(scratch, 'l1data');
  const contentionGo = join(scratch, 'contention-go');
  await fs.mkdir(l1Data, { recursive: true });
  await fs.writeFile(l1File, `
import { DurableLocks } from ${JSON.stringify(resolve('server/lib/lock.mjs'))};
const locks = new DurableLocks({ dataDir: ${JSON.stringify(l1Data)} });
const held = await locks.acquire({ operation: 'remediation-verifier L1 holder' });
console.log('READY ' + JSON.stringify({ pid: process.pid }));
const stop = async () => { await locks.release(held).catch(() => {}); process.exit(0); };
process.on('SIGTERM', stop);
setInterval(() => {}, 1000);
`);
  await fs.writeFile(posterFile, `
const [port, path, payloadJson, goFile] = process.argv.slice(2);
const fs = await import('node:fs/promises');
process.stdout.write('ARMED\\n');
for (;;) {
  if (await fs.access(goFile).then(() => true, () => false)) break;
  await new Promise((r) => setTimeout(r, 2));
}
const response = await fetch('http://127.0.0.1:' + port + path, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: payloadJson,
});
process.stdout.write('RESULT ' + JSON.stringify({ status: response.status, json: await response.json().catch(() => ({})) }) + '\\n');
`);

  let server = null;
  let serverLog = '';
  const startServer = async () => {
    server = spawn(process.execPath, ['server.mjs'], {
      cwd: FLOW_DIR,
      env: { ...process.env, TGG_FLOW_ROOT: flowRoot, TGG_FLOW_PORT: String(PORT) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    server.stdout.on('data', (c) => { serverLog += c.toString(); });
    server.stderr.on('data', (c) => { serverLog += c.toString(); });
    return waitForHealth();
  };
  const stopServer = async () => {
    if (!server) return;
    const exit = new Promise((r) => server.on('exit', r));
    server.kill('SIGKILL');
    await exit;
  };

  try {
    if (!check('store starts', await startServer(), { log: serverLog.slice(-200) })) return;

    // Register the agents every check will use. F8 denies unregistered callers,
    // so registering is a prerequisite for testing anything else.
    const agents = ['supervisor', 'agent-a', 'agent-b', 'agent-c', 'stranger', 'test-recovery-agent'];
    for (const id of agents) {
      await http('/v1/flow/agents', { method: 'POST', payload: { id, name: id, agent_type: 'kilo', capabilities: ['test'] } });
    }

    /* ---- F1: mutations commit a journal transaction ---- */
    const exec = await http('/v1/flow/executions', { method: 'POST', payload: { definition_id: 'remed-def', project_id: 'f1' } });
    const executionId = exec.json?.execution?.id;
    const taskRes = await http('/v1/flow/tasks', {
      method: 'POST',
      payload: { execution_id: executionId, task_name: 'F1 journal proof', project_id: 'f1', agent_id: 'supervisor' },
    });
    const f1TaskId = taskRes.json?.task?.id;
    await sleep(100);
    const archiveDir = join(flowRoot, 'journal-archive');
    const archived = await fs.readdir(archiveDir).catch(() => []);
    let f1Txn = null;
    for (const file of archived.filter((f) => f.endsWith('.json'))) {
      const txn = await fs.readFile(join(archiveDir, file), 'utf8').then(JSON.parse).catch(() => null);
      if (txn?.status === 'committed' && (txn.operations || []).some((op) => String(op.file || '').includes(f1TaskId || 'no-task'))) {
        f1Txn = { file, status: txn.status, completed_at: txn.completed_at };
        break;
      }
    }
    await stopServer();
    const restarted = await startServer();
    const afterRestart = f1TaskId ? await http(`/v1/flow/tasks/${f1TaskId}`) : { status: 0, json: {} };
    check('F1: task creation writes a committed journal transaction',
      Boolean(f1TaskId) && Boolean(f1Txn), { taskId: f1TaskId, txn: f1Txn, archiveFiles: archived.length });
    check('F1: the journaled task survives a SIGKILL restart',
      restarted && afterRestart.status === 200 && afterRestart.json?.task?.id === f1TaskId,
      { restarted, status: afterRestart.status });

    /* ---- F2: empty and corrupt lock files ---- */
    await fs.mkdir(join(flowRoot, 'locks'), { recursive: true });
    await fs.writeFile(join(flowRoot, 'locks', 'tgg-world:f2-empty.json'), '');
    const emptyStart = Date.now();
    const emptyAcquire = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: 'tgg-world:f2-empty', agent_id: 'agent-a', ttl_ms: 60000 },
    });
    const emptyElapsed = Date.now() - emptyStart;
    // The stale file must actually have been replaced by the new holder's lock,
    // otherwise a 200 from an unrelated path would count as recovery.
    const f2Locks = (await http('/v1/flow/locks')).json?.locks || [];
    const f2Empty = f2Locks.find((l) => l.resource === 'tgg-world:f2-empty');
    check('F2: a zero-byte lock file is recovered without hanging',
      emptyAcquire.status === 200 && f2Empty?.locked_by === 'agent-a' && f2Empty?.expired !== true && emptyElapsed < 5000,
      {
        status: emptyAcquire.status,
        elapsedMs: emptyElapsed,
        error: emptyAcquire.json?.error,
        stored: f2Empty ? { locked_by: f2Empty.locked_by, expired: f2Empty.expired ?? false } : null,
      });
    await fs.writeFile(join(flowRoot, 'locks', 'tgg-world:f2-corrupt.json'), '{"locked_by":');
    const corruptAcquire = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: 'tgg-world:f2-corrupt', agent_id: 'agent-a', ttl_ms: 60000 },
    });
    const f2Corrupt = ((await http('/v1/flow/locks')).json?.locks || []).find((l) => l.resource === 'tgg-world:f2-corrupt');
    check('F2: a corrupt lock file is recovered without crashing the store',
      corruptAcquire.status === 200 && f2Corrupt?.locked_by === 'agent-a',
      { status: corruptAcquire.status, error: corruptAcquire.json?.error, stored: f2Corrupt ? { locked_by: f2Corrupt.locked_by } : null });

    /* ---- F3: corrupt journal quarantine ---- */
    const journalDir = join(flowRoot, 'journal');
    const quarantineDir = join(flowRoot, 'journal-quarantine');
    await fs.mkdir(journalDir, { recursive: true });
    await fs.writeFile(join(journalDir, 'txn-corrupt-probe.json'), '{"status":');
    // Restart too: "not fatal" must include surviving a process restart, not
    // just a request with warm state.
    await stopServer();
    const restartedAfterFault = await startServer();
    const statusAfterCorrupt = await http('/v1/flow/coordination/status');
    const quarantined = await fs.readdir(quarantineDir).catch(() => []);
    const stillActive = await fs.readdir(journalDir).catch(() => []);
    check('F3: a corrupt journal is quarantined, not fatal',
      restartedAfterFault && statusAfterCorrupt.status === 200 &&
      quarantined.includes('txn-corrupt-probe.json') && !stillActive.includes('txn-corrupt-probe.json'),
      { restarted: restartedAfterFault, status: statusAfterCorrupt.status, quarantined, stillActive });

    // Clean the injected file before the next section. On 6d91bd8 it stays in
    // place and makes every later call 500, which would silently turn the rest
    // of this run into a measurement of the dead store.
    if (stillActive.includes('txn-corrupt-probe.json')) {
      await fs.rm(join(journalDir, 'txn-corrupt-probe.json'), { force: true });
      await stopServer();
      await startServer();
    }

    /* ---- F4: live vs dead holder, fencing tokens, stale writes ---- */
    // C6: a lock may never be taken from a holder whose process is provably
    // alive, and a dead holder's lock must not wedge the resource forever.
    // These are two distinct cases and are tested separately.

    // Case A — the holder is alive and online.
    const acquireLive = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: 'tgg-world:f4-live', agent_id: 'agent-a', ttl_ms: 900, fence_token: 'tok-live' },
    });
    await http('/v1/flow/agents/agent-a/heartbeat', { method: 'POST', payload: {} });
    const liveExpires = Date.parse(acquireLive.json?.lock?.expires_at || '');
    while (Number.isFinite(liveExpires) && Date.now() < liveExpires + 250) await sleep(50);
    const agentA = await http('/v1/flow/agents/agent-a');
    const liveExpired = Number.isFinite(liveExpires) && Date.now() >= liveExpires;
    const stealLive = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: 'tgg-world:f4-live', agent_id: 'agent-b', ttl_ms: 60000 },
    });
    check('F4: an online holder keeps its expired lock',
      acquireLive.status === 200 && liveExpired && agentA.json?.agent?.status === 'online' && stealLive.status === 409,
      {
        expired: liveExpired,
        holderStatus: agentA.json?.agent?.status ?? null,
        challengerStatus: stealLive.status,
        challengerError: stealLive.json?.error ?? null,
        stolen: stealLive.json?.stolen === true,
      });

    // Case B — the holder is dead (offline). Expiry must make the lock
    // recoverable; otherwise nothing ever removes the expired file and the
    // project is wedged until an operator deletes it by hand.
    const acquireDead = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: 'tgg-world:f4-dead', agent_id: 'agent-a', ttl_ms: 900, fence_token: 'tok-dead' },
    });
    const deadExpires = Date.parse(acquireDead.json?.lock?.expires_at || '');
    while (Number.isFinite(deadExpires) && Date.now() < deadExpires + 250) await sleep(50);
    await http('/v1/flow/agents/agent-a', { method: 'PATCH', payload: { status: 'offline' } });
    const stealDead = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: 'tgg-world:f4-dead', agent_id: 'agent-b', ttl_ms: 60000 },
    });
    check('F4: an expired lock from an offline holder is recoverable',
      acquireDead.status === 200 && stealDead.status === 200,
      {
        holderStatus: 'offline',
        challengerStatus: stealDead.status,
        challengerError: stealDead.json?.error ?? null,
        locks: await http('/v1/flow/locks').then((r) => (r.json?.locks || []).filter((l) => l.resource === 'tgg-world:f4-dead')),
      });
    await http('/v1/flow/agents/agent-a', { method: 'PATCH', payload: { status: 'online' } });

    // The former holder must not release the new owner's lock. If takeover was
    // impossible, force the displacement the check is about so it still tests
    // release ownership rather than the dead-lock path already scored above.
    const deadResource = 'tgg-world:f4-dead';
    if (stealDead.status !== 200) {
      await fs.rm(join(flowRoot, 'locks', deadResource + '.json'), { force: true });
      await http('/v1/flow/locks/acquire', { method: 'POST', payload: { resource: deadResource, agent_id: 'agent-b', ttl_ms: 60000 } });
    }
    const releaseByA = await http('/v1/flow/locks/release', {
      method: 'POST', payload: { resource: deadResource, agent_id: 'agent-a', fence_token: 'tok-dead' },
    });
    const stillBOwned = (await http('/v1/flow/locks')).json?.locks?.find((l) => l.resource === deadResource);
    check('F4: a former holder cannot release the new owner\'s lock',
      releaseByA.status !== 200 && stillBOwned?.locked_by === 'agent-b',
      { status: releaseByA.status, error: releaseByA.json?.error, holder: stillBOwned?.locked_by ?? null });

    const fenceAcquire = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: 'tgg-world:f4-fence', agent_id: 'agent-c', ttl_ms: 60000, fence_token: 'tok-c' },
    });
    const wrongToken = await http('/v1/flow/locks/release', {
      method: 'POST', payload: { resource: 'tgg-world:f4-fence', agent_id: 'agent-c', fence_token: 'tok-WRONG' },
    });
    const rightToken = await http('/v1/flow/locks/release', {
      method: 'POST', payload: { resource: 'tgg-world:f4-fence', agent_id: 'agent-c', fence_token: 'tok-c' },
    });
    check('F4: release requires a matching fence token',
      fenceAcquire.status === 200 && wrongToken.status === 409 && wrongToken.json?.error === 'fence_token_mismatch' && rightToken.status === 200,
      { wrongStatus: wrongToken.status, wrongError: wrongToken.json?.error, rightStatus: rightToken.status });

    // Stale writer: A holds a lock, B steals it after expiry, A then writes with
    // the token it still believes in. The write must be rejected.
    const staleAcquire = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: 'tgg-world:f4b', agent_id: 'agent-a', ttl_ms: 900, fence_token: 'tok-stale' },
    });
    const staleExec = await http('/v1/flow/executions', { method: 'POST', payload: { definition_id: 'remed-def', project_id: 'f4b' } });
    const staleTask = await http('/v1/flow/tasks', {
      method: 'POST',
      payload: { execution_id: staleExec.json?.execution?.id, task_name: 'F4 stale write', project_id: 'f4b', agent_id: 'supervisor' },
    });
    const staleTaskId = staleTask.json?.task?.id;
    const staleExpires = Date.parse(staleAcquire.json?.lock?.expires_at || '');
    while (Number.isFinite(staleExpires) && Date.now() < staleExpires + 250) await sleep(50);
    let stealB = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: 'tgg-world:f4b', agent_id: 'agent-b', ttl_ms: 60000, fence_token: 'tok-new' },
    });
    if (stealB.status !== 200) {
      // Takeover is broken, so force the displacement A is being fenced against.
      await fs.rm(join(flowRoot, 'locks', 'tgg-world:f4b.json'), { force: true });
      stealB = await http('/v1/flow/locks/acquire', {
        method: 'POST', payload: { resource: 'tgg-world:f4b', agent_id: 'agent-b', ttl_ms: 60000, fence_token: 'tok-new' },
      });
    }
    const staleWrite = staleTaskId
      ? await http(`/v1/flow/tasks/${staleTaskId}`, {
        method: 'PATCH',
        payload: { agent_id: 'agent-a', status: 'completed', output: 'stale', fence_token: 'tok-stale' },
      })
      : { status: 0, json: {} };
    const staleStored = staleTaskId ? await http(`/v1/flow/tasks/${staleTaskId}`) : { json: {} };
    check('F4: a stale writer cannot mutate a task after being fenced',
      Boolean(staleTaskId) && stealB.status === 200 && [403, 409].includes(staleWrite.status) && staleStored.json?.task?.status !== 'completed',
      { stealStatus: stealB.status, writeStatus: staleWrite.status, storedStatus: staleStored.json?.task?.status, error: staleWrite.json?.error });

    /* ---- F5: DLQ counts match stored statuses ---- */
    const dlq1 = await http('/v1/flow/dlq', { method: 'POST', payload: { type: 'task', reason: 'probe_one' } });
    const dlq2 = await http('/v1/flow/dlq', { method: 'POST', payload: { type: 'task', reason: 'probe_two' } });
    const beforeStatus = await http('/v1/flow/coordination/status');
    const queuedBefore = await http('/v1/flow/dlq?status=queued');
    await http(`/v1/flow/dlq/${dlq1.json?.item?.id}/replay`, { method: 'POST', payload: {} });
    const afterStatus = await http('/v1/flow/coordination/status');
    const queuedAfter = await http('/v1/flow/dlq?status=queued');
    const replayed = await http('/v1/flow/dlq?status=replayed');
    check('F5: status.dlq_pending matches the stored queued count',
      dlq1.status === 201 && dlq2.status === 201 &&
      beforeStatus.json?.coordination?.dlq_pending === (queuedBefore.json?.items || []).length &&
      afterStatus.json?.coordination?.dlq_pending === (queuedAfter.json?.items || []).length &&
      afterStatus.json?.coordination?.dlq_pending === beforeStatus.json?.coordination?.dlq_pending - 1 &&
      (replayed.json?.items || []).length === 1,
      {
        queuedBefore: (queuedBefore.json?.items || []).length,
        queuedAfter: (queuedAfter.json?.items || []).length,
        statusBefore: beforeStatus.json?.coordination?.dlq_pending,
        statusAfter: afterStatus.json?.coordination?.dlq_pending,
        replayed: (replayed.json?.items || []).length,
      });

    /* ---- F6: lease listing ---- */
    const lease = await http('/v1/flow/leases/acquire', {
      // acquireLease clamps the TTL to a 5 s minimum, so the wait must exceed it.
      method: 'POST', payload: { resource: 'lease:f6', agent_id: 'agent-a', ttl_ms: 5000 },
    });
    await sleep(5400);
    // An active lease is created too: a listing that returns only expired leases
    // would otherwise pass, which is exactly the pre-fix behaviour.
    const activeLease = await http('/v1/flow/leases/acquire', {
      method: 'POST', payload: { resource: 'lease:f6-active', agent_id: 'agent-a', ttl_ms: 60000 },
    });
    const allLeases = await http('/v1/flow/leases');
    const activeOnly = await http('/v1/flow/leases?include_expired=false');
    const expiredOnly = await http('/v1/flow/leases/expired');
    const findLease = (list, resource) => (list || []).find((l) => l.resource === resource);
    check('F6: lease listing includes active and expired leases correctly',
      lease.status === 200 && activeLease.status === 200 &&
      findLease(allLeases.json?.leases, 'lease:f6')?.expired === true &&
      findLease(allLeases.json?.leases, 'lease:f6-active')?.expired === false &&
      !findLease(activeOnly.json?.leases, 'lease:f6') &&
      Boolean(findLease(activeOnly.json?.leases, 'lease:f6-active')) &&
      Boolean(findLease(expiredOnly.json?.expired, 'lease:f6')) &&
      !findLease(expiredOnly.json?.expired, 'lease:f6-active'),
      {
        expiredInAll: findLease(allLeases.json?.leases, 'lease:f6')?.expired ?? null,
        activeInAll: findLease(allLeases.json?.leases, 'lease:f6-active')?.expired ?? null,
        expiredInActiveOnly: Boolean(findLease(activeOnly.json?.leases, 'lease:f6')),
        activeInActiveOnly: Boolean(findLease(activeOnly.json?.leases, 'lease:f6-active')),
        expiredInExpiredList: Boolean(findLease(expiredOnly.json?.expired, 'lease:f6')),
        activeInExpiredList: Boolean(findLease(expiredOnly.json?.expired, 'lease:f6-active')),
      });

    /* ---- F7: concurrent duplicate task creation ---- */
    await fs.rm(goFile, { force: true });
    const dupRun = (n) => {
      const child = spawn(process.execPath, [
        posterFile, String(PORT), '/v1/flow/tasks',
        JSON.stringify({
          execution_id: executionId,
          task_name: 'F7 duplicate',
          project_id: 'f7',
          agent_id: 'supervisor',
          idempotency_key: 'f7-duplicate-key',
        }),
        goFile,
      ], { stdio: ['ignore', 'pipe', 'ignore'] });
      let out = '';
      let armedResolve;
      const armed = new Promise((r) => { armedResolve = r; });
      child.stdout.on('data', (c) => { out += c.toString(); if (out.includes('ARMED')) armedResolve(true); });
      const done = new Promise((r) => child.on('exit', () => {
        const match = out.match(/RESULT (\{.*\})/);
        r({ n, result: match ? JSON.parse(match[1]) : null });
      }));
      return { armed, done };
    };
    const contenders = Array.from({ length: 12 }, (_, i) => dupRun(i));
    await Promise.all(contenders.map((c) => c.armed));
    await fs.writeFile(goFile, 'go');
    const dupResults = await Promise.all(contenders.map((c) => c.done));
    const createdIds = [...new Set(dupResults
      .filter((r) => r.result?.status === 201)
      .map((r) => r.result?.json?.task?.id)
      .filter(Boolean))];
    const storedDup = await http(`/v1/flow/tasks?execution_id=${executionId}`);
    const storedDupCount = (storedDup.json?.tasks || []).filter((t) => t.task_name === 'F7 duplicate').length;
    check('F7: 12 concurrent duplicates produce exactly one task',
      createdIds.length === 1 && storedDupCount === 1,
      { distinctIds: createdIds.length, storedTasks: storedDupCount, statuses: dupResults.map((r) => r.result?.status) });

    /* ---- F8: permission enforcement ---- */
    const f8Exec = await http('/v1/flow/executions', { method: 'POST', payload: { definition_id: 'remed-def', project_id: 'f8' } });
    const f8Task = await http('/v1/flow/tasks', {
      method: 'POST',
      payload: { execution_id: f8Exec.json?.execution?.id, task_name: 'F8 protected', project_id: 'f8', agent_id: 'supervisor' },
    });
    const f8TaskId = f8Task.json?.task?.id;
    const unregisteredPatch = f8TaskId
      ? await http(`/v1/flow/tasks/${f8TaskId}`, { method: 'PATCH', payload: { agent_id: 'ghost-agent', status: 'completed' } })
      : { status: 0, json: {} };
    check('F8: an unregistered agent cannot mutate a protected task',
      unregisteredPatch.status === 403, { status: unregisteredPatch.status, error: unregisteredPatch.json?.error });

    const strangerPatch = f8TaskId
      ? await http(`/v1/flow/tasks/${f8TaskId}`, { method: 'PATCH', payload: { agent_id: 'stranger', status: 'running' } })
      : { status: 0, json: {} };
    check('F8: a registered agent without a grant cannot mutate another agent\'s task',
      strangerPatch.status === 403, { status: strangerPatch.status, error: strangerPatch.json?.error });

    await http('/v1/flow/permissions/grant', {
      method: 'POST',
      payload: { agent_id: 'agent-b', resource: 'tgg-world:f8', action: 'execute', effect: 'deny' },
    });
    const deniedPatch = f8TaskId
      ? await http(`/v1/flow/tasks/${f8TaskId}`, { method: 'PATCH', payload: { agent_id: 'agent-b', status: 'cancelled' } })
      : { status: 0, json: {} };
    check('F8: an explicit deny blocks a registered agent',
      deniedPatch.status === 403, { status: deniedPatch.status, error: deniedPatch.json?.error });

    const deniedCreate = await http('/v1/flow/tasks', {
      method: 'POST',
      payload: { execution_id: f8Exec.json?.execution?.id, task_name: 'F8 denied create', project_id: 'f8', agent_id: 'agent-b' },
    });
    check('F8: an explicit deny blocks task creation',
      deniedCreate.status === 403, { status: deniedCreate.status, error: deniedCreate.json?.error });
    /* ---- F10/F11: the joint endpoints against a real L1 ---- */
    const l1Holder = spawn(process.execPath, [l1File], { stdio: ['ignore', 'pipe', 'pipe'] });
    let l1Pid = null;
    let l1Err = '';
    let l1Out = '';
    l1Holder.stdout.on('data', (c) => {
      l1Out += c.toString();
      const match = l1Out.match(/READY (\{.*\})/);
      if (match && !l1Pid) { try { l1Pid = JSON.parse(match[1]).pid; } catch { /* partial */ } }
    });
    l1Holder.stderr.on('data', (c) => { l1Err += c.toString(); });
    const l1Exit = new Promise((r) => l1Holder.on('exit', () => r(true)));
    for (let i = 0; i < 100 && !l1Pid; i += 1) await sleep(50);
    const l1Status = async () => (await new DurableLocks({ dataDir: l1Data }).status()).locks || [];
    const l1Live = async () => (await l1Status()).some((l) => l.pid === l1Pid && l.live);

    const jointHeld = await http('/v1/flow/coordination/acquire-joint-lock', {
      method: 'POST', payload: { resource: 'tgg-world:f10', agent_id: 'agent-a' },
    });
    const heldClaim = jointHeld.json?.locks?.external_mutex?.status;
    check('F10: joint acquire refuses while a live process holds L1',
      Boolean(l1Pid) && await l1Live() && jointHeld.status === 409 && !String(heldClaim || '').startsWith('acquired'),
      { l1Pid, l1Live: await l1Live(), status: jointHeld.status, external_mutex: jointHeld.json?.locks?.external_mutex ?? null, l1Output: l1Out.slice(-200), l1ErrorHead: l1Err.slice(0, 500), l1ErrorTail: l1Err.slice(-120) });

    const l2ForRelease = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: 'tgg-world:f11', agent_id: 'agent-a', ttl_ms: 60000 },
    });
    const jointRelease = await http('/v1/flow/coordination/release-joint-lock', {
      method: 'POST', payload: { resource: 'tgg-world:f11', agent_id: 'agent-a' },
    });
    const releaseClaim = jointRelease.json?.locks?.external_mutex?.status;
    check('F11: joint release neither claims nor removes L1',
      l2ForRelease.status === 200 && jointRelease.status === 200 &&
      !String(releaseClaim || '').startsWith('released') && await l1Live(),
      { l2Acquired: l2ForRelease.status, status: jointRelease.status, external_mutex: jointRelease.json?.locks?.external_mutex ?? null, l1Live: await l1Live() });

    l1Holder.kill('SIGKILL');
    await l1Exit;

    /* ---- F12: execute respects locks and reports only real completion ---- */
    const f12Project = 'p12';
    const f12Lock = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: `tgg-world:${f12Project}`, agent_id: 'agent-a', ttl_ms: 120000 },
    });
    const f12Before = await http('/v1/flow/executions?limit=1000');
    const f12Execute = await http('/v1/flow/execute', {
      method: 'POST', payload: { instruction: 'F12 contention', project_id: f12Project, created_by: 'agent-b' },
    });
    const f12After = await http('/v1/flow/executions?limit=1000');
    const f12Created = (f12After.json?.executions || []).filter((e) => e.project_id === f12Project).length
      - (f12Before.json?.executions || []).filter((e) => e.project_id === f12Project).length;
    check('F12: execute refuses while another agent holds the project lock',
      f12Lock.status === 200 && f12Execute.status === 409 && f12Created === 0,
      { lock: f12Lock.status, status: f12Execute.status, error: f12Execute.json?.error ?? null, createdExecutions: f12Created });
    await http('/v1/flow/locks/release', { method: 'POST', payload: { resource: `tgg-world:${f12Project}`, agent_id: 'agent-a' } });

    const f12Control = await http('/v1/flow/execute', {
      method: 'POST', payload: { instruction: 'F12 control', project_id: 'ctl12', created_by: 'agent-a' },
    });
    const controlExecutionId = f12Control.json?.execution?.id || f12Control.json?.execution_id || null;
    const controlTasks = controlExecutionId ? await http(`/v1/flow/tasks?execution_id=${controlExecutionId}`) : { json: {} };
    const controlCompleted = (controlTasks.json?.tasks || []).filter((t) => t.status === 'completed').length;
    const controlRan = [200, 201, 202].includes(f12Control.status) && Number(f12Control.json?.plan?.task_count) > 0;
    check('F12: execute does not claim work it did not complete',
      controlRan && (f12Control.json?.auto_executed !== true || controlCompleted > 0),
      {
        controlRan,
        controlStatus: f12Control.status,
        auto_executed: f12Control.json?.auto_executed ?? null,
        executionId: controlExecutionId,
        completedInStore: controlCompleted,
        status: f12Control.json?.status?.task_counts ?? null,
      });

    /* ---- F13: stale task + disconnection recovery ---- */
    const recoveryRun = await http('/v1/flow/coordination/test-recovery', {
      method: 'POST', payload: { resource: 'tgg-world:f13', project_id: 'f13' },
    });
    const recoveryTaskId = recoveryRun.json?.recovery_test?.task_id || recoveryRun.json?.task_id || null;
    const recoveryStored = recoveryTaskId ? await http(`/v1/flow/tasks/${recoveryTaskId}`) : { json: {} };
    check('F13: a stale claimed task is actually returned to pending',
      recoveryRun.json?.recovery_test?.task_recovered === true &&
      recoveryStored.json?.task?.status === 'pending' &&
      !recoveryStored.json?.task?.assigned_agent,
      {
        reported: recoveryRun.json?.recovery_test ?? recoveryRun.json ?? null,
        stored: { status: recoveryStored.json?.task?.status ?? null, assigned: recoveryStored.json?.task?.assigned_agent ?? null },
      });

    /* ---- F14: evidence separated from transaction journals ---- */
    // Generate evidence explicitly so the check cannot pass because an earlier
    // failure meant nothing was recorded.
    const f14Evidence = await http('/v1/flow/coordination/acquire-joint-lock', {
      method: 'POST', payload: { resource: 'tgg-world:f14', agent_id: 'agent-a' },
    });
    await http('/v1/flow/coordination/release-joint-lock', { method: 'POST', payload: { resource: 'tgg-world:f14', agent_id: 'agent-a' } });
    const journalFiles = await fs.readdir(join(flowRoot, 'journal')).catch(() => []);
    const archiveFiles = await fs.readdir(join(flowRoot, 'journal-archive')).catch(() => []);
    const evidenceInJournal = [...journalFiles, ...archiveFiles].filter((f) => /joint-lock|auto-execute/.test(f));
    const evidenceElsewhere = [];
    for (const entry of await fs.readdir(flowRoot, { withFileTypes: true }).catch(() => [])) {
      if (!entry.isDirectory() || ['journal', 'journal-archive'].includes(entry.name)) continue;
      const files = await fs.readdir(join(flowRoot, entry.name)).catch(() => []);
      evidenceElsewhere.push(...files.filter((f) => /joint-lock|auto-execute/.test(f)).map((f) => `${entry.name}/${f}`));
    }
    check('F14: joint/execute evidence is not stored in the transaction journal',
      f14Evidence.status === 200 && evidenceInJournal.length === 0 && evidenceElsewhere.length > 0,
      { evidenceRequest: f14Evidence.status, journalFiles, archiveFiles, evidenceInJournal, evidenceElsewhere });

    /* ---- F15: independent multi-process contention corroborates the self-test ---- */
    const rounds = [];
    for (let round = 0; round < 1; round += 1) {
      const resource = `tgg-world:f15-${round}`;
      await fs.rm(contentionGo, { force: true });
      const run = (agentId) => {
        const child = spawn(process.execPath, [
          posterFile, String(PORT), '/v1/flow/coordination/acquire-joint-lock',
          JSON.stringify({ resource, agent_id: agentId }), contentionGo,
        ], { stdio: ['ignore', 'pipe', 'ignore'] });
        let out = '';
        let armedResolve;
        const armed = new Promise((r) => { armedResolve = r; });
        child.stdout.on('data', (c) => { out += c.toString(); if (out.includes('ARMED')) armedResolve(true); });
        const done = new Promise((r) => child.on('exit', () => {
          const match = out.match(/RESULT (\{.*\})/);
          r({ agentId, result: match ? JSON.parse(match[1]) : null });
        }));
        return { armed, done };
      };
      const a = run('agent-a');
      const b = run('agent-b');
      await Promise.all([a.armed, b.armed]);
      await fs.writeFile(contentionGo, 'go');
      const [ra, rb] = await Promise.all([a.done, b.done]);
      const statuses = [ra.result?.status, rb.result?.status].sort();
      rounds.push({ round, statuses });
      const winner = [ra, rb].find((r) => r.result?.status === 200);
      if (winner) {
        await http('/v1/flow/coordination/release-joint-lock', {
          method: 'POST', payload: { resource, agent_id: winner.agentId },
        });
      }
    }
    // F15 scores one winner per round. A 500 in the other slot is F16's defect
    // (journal-recovery race) and is reported there, not double-counted here.
    const independentOk = rounds.every((r) => r.statuses.filter((st) => st === 200).length === 1);
    const nonRefusalLosers = rounds.filter((r) => r.statuses.filter((st) => st !== 200 && st !== 409).length > 0);
    const selfTest = await http('/v1/flow/coordination/test-contention', {
      method: 'POST', payload: { resource: 'tgg-world:f15-self', agent_a: 'agent-a', agent_b: 'agent-b' },
    });
    check('F15: server self-test agrees with an independent multi-process race',
      independentOk && selfTest.json?.contention_test?.exactly_one_winner === true,
      { rounds, nonRefusalLosers, selfTest: selfTest.json?.contention_test ?? null });

    /* ---- F16: injected failure after acquisition must not orphan the lock ---- */
    const eventsDir = join(flowRoot, 'events');
    await fs.mkdir(eventsDir, { recursive: true });
    await fs.chmod(eventsDir, 0o500);
    // Use the joint endpoint: it records an event after acquiring at both
    // commits, so the read-only events directory trips a post-acquisition path.
    const orphanAttempt = await http('/v1/flow/coordination/acquire-joint-lock', {
      method: 'POST', payload: { resource: 'tgg-world:f16-events', agent_id: 'agent-a' },
    });
    await fs.chmod(eventsDir, 0o700);
    let orphanLocks = (await http('/v1/flow/locks')).json?.locks || [];
    const orphanAfterEvents = orphanLocks.filter((l) => l.resource === 'tgg-world:f16-events');
    await http('/v1/flow/locks/release', { method: 'POST', payload: { resource: 'tgg-world:f16-events', agent_id: 'agent-a' } });

    const journalDirF16 = join(flowRoot, 'journal');
    await fs.chmod(journalDirF16, 0o500);
    const journalFailAttempt = await http('/v1/flow/locks/acquire', {
      method: 'POST', payload: { resource: 'tgg-world:f16-journal', agent_id: 'agent-a', ttl_ms: 60000 },
    });
    await fs.chmod(journalDirF16, 0o700);
    orphanLocks = (await http('/v1/flow/locks')).json?.locks || [];
    const orphanAfterJournal = orphanLocks.filter((l) => l.resource === 'tgg-world:f16-journal');
    await http('/v1/flow/locks/release', { method: 'POST', payload: { resource: 'tgg-world:f16-journal', agent_id: 'agent-a' } });

    const eventsTriggered = orphanAttempt.status >= 500;
    const journalTriggered = journalFailAttempt.status >= 500;
    check('F16: a failure after lock creation does not orphan the lock',
      eventsTriggered && journalTriggered &&
      orphanAfterEvents.length === 0 && orphanAfterJournal.length === 0,
      {
        eventsStage: { triggered: eventsTriggered, status: orphanAttempt.status, error: orphanAttempt.json?.error ?? null, leftover: orphanAfterEvents.length },
        journalStage: { triggered: journalTriggered, status: journalFailAttempt.status, error: journalFailAttempt.json?.error ?? null, leftover: orphanAfterJournal.length },
      });

    try { l1Holder.kill('SIGKILL'); } catch { /* gone */ }
  } finally {
    await stopServer().catch(() => {});
    await fs.rm(scratch, { recursive: true, force: true }).catch(() => {});
  }
}

main()
  .catch((error) => { check('verifier completed', false, { error: String(error?.message || error) }); })
  .finally(() => {
    const passed = results.filter((r) => r.pass).length;
    process.stdout.write(`\n${passed}/${results.length} checks passed\n`);
    process.exit(results.every((r) => r.pass) ? 0 : 1);
  });
