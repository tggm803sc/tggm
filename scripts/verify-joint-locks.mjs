#!/usr/bin/env node
/**
 * Joint lock verification — FreeBuff durable mutex (L1) against TGG FLOW (L2).
 *
 * This is a probe, not a unit test: it needs Kilo's TGG FLOW tree on disk.
 *   TGG_FLOW_DIR=/path/to/kilo-worktree node scripts/verify-joint-locks.mjs
 *
 * It starts Kilo's flow server against a scratch root, holds the real FreeBuff
 * mutex from a separate live process, and asks the joint-lock endpoints to do
 * their job. A pass means both locks were genuinely required and released; a
 * failure means one endpoint claimed something it did not do.
 *
 * Exits 1 when any check fails, so it can gate integration.
 */
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { DurableLocks } from '../server/lib/lock.mjs';

const FLOW_DIR = resolve(process.env.TGG_FLOW_DIR || '');
const PORT = Number(process.env.TGG_FLOW_PORT || 10071);
const BASE = `http://127.0.0.1:${PORT}`;
const results = [];

const check = (name, pass, detail) => {
  results.push({ name, pass, detail });
  process.stdout.write(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${JSON.stringify(detail)}` : ''}\n`);
};

const body = async (path, payload) => {
  const response = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return { status: response.status, json: await response.json().catch(() => ({})) };
};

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

async function main() {
  if (!FLOW_DIR || !await fs.stat(join(FLOW_DIR, 'server.mjs')).then(() => true, () => false)) {
    process.stderr.write('TGG_FLOW_DIR must point at Kilo\'s tgg-flow directory (contains server.mjs).\n');
    process.exit(2);
  }

  const scratch = await fs.mkdtemp(join(tmpdir(), 'tgg-joint-'));
  const dataDir = join(scratch, 'data');
  const flowRoot = join(scratch, 'flow');
  const holderFile = join(scratch, 'holder.mjs');
  await fs.mkdir(dataDir, { recursive: true });

  await fs.writeFile(holderFile, `
import { DurableLocks } from ${JSON.stringify(resolve('server/lib/lock.mjs'))};
const locks = new DurableLocks({ dataDir: ${JSON.stringify(dataDir)} });
const held = await locks.acquire({ operation: 'joint-probe external holder' });
process.stdout.write('READY\\n');
const stop = async () => { await locks.release(held).catch(() => {}); process.exit(0); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
setInterval(() => {}, 1000);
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
  let holderReady = false;
  holder.stdout.on('data', (c) => { if (c.toString().includes('READY')) holderReady = true; });

  const cleanup = async () => {
    try { holder.kill('SIGTERM'); } catch { /* gone */ }
    try { server.kill('SIGTERM'); } catch { /* gone */ }
    await fs.rm(scratch, { recursive: true, force: true }).catch(() => {});
  };

  try {
    if (!await waitForHealth()) {
      check('TGG FLOW server starts', false, { log: serverLog.slice(-400) });
      return;
    }
    check('TGG FLOW server starts', true);

    for (let i = 0; i < 40 && !holderReady; i += 1) await new Promise((r) => setTimeout(r, 100));
    check('external L1 holder is alive and holds the mutex', holderReady);

    const locks = new DurableLocks({ dataDir });
    const status = await locks.status();
    check('L1 reports a live holder', (status.locks || []).some((l) => l.live), status.locks);

    // 1. Joint acquire while L1 is held by someone else.
    const acquire = await body('/v1/flow/coordination/acquire-joint-lock', {
      resource: 'tgg-world:joint1', agent_id: 'freebuff-agent', project_id: 'joint1',
    });
    const claimsExternal = acquire.json?.locks?.external_mutex?.status === 'acquired' ||
      acquire.json?.locks?.external_mutex?.status === 'acquired_via_reconcile';
    check('joint acquire refuses while another process holds L1',
      acquire.status === 409 && !claimsExternal,
      { status: acquire.status, external_mutex: acquire.json?.locks?.external_mutex, error: acquire.json?.error });

    // 2. Did it take L1 anyway (it must not)?
    const after = await locks.status();
    const stillMine = (after.locks || []).length === 1;
    check('joint acquire does not displace the external holder', stillMine, after.locks);

    // 3. Joint release must not claim to release L1 it never held.
    const release = await body('/v1/flow/coordination/release-joint-lock', {
      resource: 'tgg-world:joint1', agent_id: 'freebuff-agent',
    });
    const l1ReleaseStatus = release.json?.locks?.external_mutex?.status;
    const claimedL1Release = typeof l1ReleaseStatus === 'string' && l1ReleaseStatus.startsWith('released');
    const afterRelease = await locks.status();
    check('joint release does not claim the external mutex', !claimedL1Release,
      { status: release.status, external_mutex: release.json?.locks?.external_mutex });
    check('external mutex survives joint release', (afterRelease.locks || []).length === 1, afterRelease.locks);

    // 4. The recovery "test" must actually recover a stuck task.
    const recovery = await body('/v1/flow/coordination/test-recovery', { resource: 'tgg-world:recovery1' });
    check('disconnection test recovers a stuck task', recovery.json?.recovery_test?.task_recovered === true,
      recovery.json?.recovery_test);

    // 5. A second agent must not execute while the project lock is held.
    const held = await body('/v1/flow/coordination/acquire-joint-lock', {
      resource: 'tgg-world:exec1', agent_id: 'agent-a', project_id: 'exec1',
    });
    const execute = await body('/v1/flow/execute', { instruction: 'Upgrade TGG World graphics', project_id: 'exec1', created_by: 'agent-b' });
    check('execute refuses while the project lock is held by another agent',
      execute.status === 409 || execute.json?.already_executed === true,
      { status: execute.status, auto_executed: execute.json?.auto_executed, error: execute.json?.error });
    check('execute does not claim production execution it did not perform',
      execute.json?.auto_executed !== true || execute.json?.executed === true,
      { auto_executed: execute.json?.auto_executed, status: execute.json?.status });
    await body('/v1/flow/coordination/release-joint-lock', { resource: 'tgg-world:exec1', agent_id: 'agent-a' });

    // 6. L1 staleness: after the holder dies, our mutex is recoverable.
    holder.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 500));
    const takeOver = await new DurableLocks({ dataDir }).acquire({ operation: 'joint-probe take over', waitMs: 3000 })
      .then((handle) => handle, (error) => ({ error: error.message }));
    check('L1 recovers the mutex after the holder exits', !takeOver.error, takeOver.error || 'acquired');
    if (!takeOver.error) await new DurableLocks({ dataDir }).release(takeOver).catch(() => {});
  } finally {
    await cleanup();
  }
}

main()
  .catch((error) => { check('probe completed', false, { error: String(error?.message || error) }); })
  .finally(() => {
    const failed = results.filter((r) => !r.pass).length;
    process.stdout.write(`\n${results.length - failed}/${results.length} joint checks passed, ${failed} failed\n`);
    process.exit(failed ? 1 : 0);
  });
