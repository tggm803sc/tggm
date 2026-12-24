import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as store from '../store.mjs';
import {runTask} from '../runner.mjs';
import {runNext, emergencyStop} from '../scheduler.mjs';
import {processAlive, terminatePidIfOwned, resetOwnedProcessTableForTests} from '../process-tree.mjs';
import {verifyVault} from '../vault.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const CLI = path.join(ROOT, 'tgg-auto', 'cli.mjs');

async function tempRoot(prefix = 'tgg-auto-res-') {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

async function waitFor(check, timeoutMs = 6000, stepMs = 100) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await new Promise((resolve) => setTimeout(resolve, stepMs));
  }
  return Boolean(await check());
}

function spawnWorker(dataRoot) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, 'next', '--data', dataRoot, '--root', ROOT], {cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true});
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => { out += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk) => { err += chunk.toString('utf8'); });
    child.on('close', (code) => resolve({code, out, err}));
  });
}

test('lease renewal extends expiry, recovery fences the old owner and stale results are rejected', async () => {
  const dataRoot = await tempRoot();
  await store.createTask({id: 'lease-task', title: 'Lease task', definitionId: 'echo', params: {text: 'leased'}, maxAttempts: 2}, {dataRoot, repoRoot: ROOT});
  const first = await store.claimNext({dataRoot, worker: 'worker-1', now: 1000, leaseMs: 3000});
  assert.equal(first.fence, 1);
  assert.equal(Date.parse(first.lease.expiresAt), 4000);
  const renewed = await store.renewLease('lease-task', {dataRoot, worker: 'worker-1', leaseId: first.lease.leaseId, fence: first.fence, leaseMs: 3000, now: 2000});
  assert.equal(Date.parse(renewed.lease.expiresAt), 5000);
  assert.equal(Date.parse(renewed.lease.renewedAt), 2000);
  assert.equal((await store.recoverStaleLeases({dataRoot, now: 4500})).length, 0);
  assert.equal((await store.getTask('lease-task', {dataRoot})).state, 'running');
  const recovered = await store.recoverStaleLeases({dataRoot, now: 5500});
  assert.equal(recovered.length, 1);
  const afterRecovery = await store.getTask('lease-task', {dataRoot});
  assert.equal(afterRecovery.state, 'queued');
  assert.equal(afterRecovery.fence, 2);
  assert.equal(afterRecovery.lease, null);
  await assert.rejects(
    () => store.finishTask('lease-task', {state: 'done', result: {ok: true}}, {dataRoot, worker: 'worker-1', leaseId: first.lease.leaseId, fence: first.fence}),
    /fencing_token_mismatch|task_not_running/,
  );
  const second = await store.claimNext({dataRoot, worker: 'worker-2', now: 6000, leaseMs: 5000});
  assert.equal(second.fence, 3);
  await assert.rejects(
    () => store.renewLease('lease-task', {dataRoot, worker: 'worker-1', leaseId: first.lease.leaseId, fence: first.fence, leaseMs: 5000, now: 7000}),
    /fencing_token_mismatch|task_not_running/,
  );
  await assert.rejects(
    () => store.finishTask('lease-task', {state: 'done', result: {ok: true}}, {dataRoot, worker: 'worker-2', leaseId: second.lease.leaseId, fence: first.fence}),
    /fencing_token_mismatch/,
  );
  const finished = await store.finishTask('lease-task', {state: 'done', result: {ok: true, exitCode: 0}}, {dataRoot, worker: 'worker-2', leaseId: second.lease.leaseId, fence: second.fence});
  assert.equal(finished.state, 'done');
});

test('concurrent worker processes: each task is claimed and executed exactly once', async () => {
  const dataRoot = await tempRoot('tgg-auto-race-');
  const waves = 5;
  const perWave = 3;
  for (let wave = 0; wave < waves; wave += 1) {
    for (let i = 0; i < perWave; i += 1) {
      await store.createTask({id: 'race-' + wave + '-' + i, title: 'Race ' + wave + '-' + i, definitionId: 'echo', params: {text: 'race' + wave + i}, maxAttempts: 1}, {dataRoot, repoRoot: ROOT});
    }
    const results = await Promise.all([spawnWorker(dataRoot), spawnWorker(dataRoot), spawnWorker(dataRoot), spawnWorker(dataRoot)]);
    for (const result of results) {
      assert.equal(result.code, 0, 'worker exit code must be 0: ' + result.out + result.err);
    }
    for (let i = 0; i < perWave; i += 1) {
      const task = await store.getTask('race-' + wave + '-' + i, {dataRoot});
      assert.equal(task.state, 'done');
      assert.equal(task.attempts, 1, 'task must be claimed exactly once');
    }
  }
  const vault = await verifyVault({dataRoot});
  assert.equal(vault.ok, true);
  assert.equal(vault.count, waves * perWave);
});

test('worker crash: stale lease recovers, the new worker runs the task once and the old worker is fenced', async () => {
  const dataRoot = await tempRoot('tgg-auto-crash-');
  await store.createTask({id: 'crash-task', title: 'Crash task', definitionId: 'echo', params: {text: 'after-crash'}, maxAttempts: 2}, {dataRoot, repoRoot: ROOT});
  const crashed = await store.claimNext({dataRoot, worker: 'worker-dead', now: 1000, leaseMs: 1000});
  assert.equal(crashed.fence, 1);
  assert.equal((await store.recoverStaleLeases({dataRoot, now: 5000}))[0].state, 'queued');
  const reclaimed = await store.claimNext({dataRoot, worker: 'worker-alive', now: 6000, leaseMs: 30000});
  assert.equal(reclaimed.fence, 3);
  const run = await runTask(reclaimed, {dataRoot, repoRoot: ROOT, worker: 'worker-alive'});
  assert.equal(run.ok, true);
  assert.equal(run.task.state, 'done');
  assert.equal(run.task.attempts, 2);
  await assert.rejects(
    () => store.finishTask('crash-task', {state: 'failed', result: {ok: false, exitCode: 99}}, {dataRoot, worker: 'worker-dead', leaseId: crashed.lease.leaseId, fence: crashed.fence}),
    /fencing_token_mismatch|task_not_running/,
  );
  const final = await store.getTask('crash-task', {dataRoot});
  assert.equal(final.state, 'done');
  assert.equal(final.result.exitCode, 0);
  const vault = await verifyVault({dataRoot});
  assert.equal(vault.ok, true);
  assert.equal(vault.count, 1, 'only one run receipt exists for the recovered task');
});

test('PID reuse and stale ownership tokens never terminate an unrelated process', async () => {
  resetOwnedProcessTableForTests();
  const dataRoot = await tempRoot('tgg-auto-pid-');
  const unrelated = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], {stdio: 'ignore', windowsHide: true});
  try {
    await new Promise((resolve, reject) => { unrelated.once('spawn', resolve); unrelated.once('error', reject); });
    assert.equal(processAlive(unrelated.pid), true);
    const refused = await terminatePidIfOwned(unrelated.pid, 'proc-not-matching');
    assert.equal(refused.terminated, false);
    assert.equal(refused.reason, 'process_not_owned');
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(processAlive(unrelated.pid), true, 'an unowned process must stay alive');
  } finally {
    unrelated.kill();
  }
  await store.createTask({id: 'pid-echo', title: 'PID echo', definitionId: 'echo', params: {text: 'pid'}, maxAttempts: 1}, {dataRoot, repoRoot: ROOT});
  const claimed = await store.claimNext({dataRoot, worker: 'test', leaseMs: 30000});
  let seen = null;
  const done = await runTask(claimed, {dataRoot, repoRoot: ROOT, worker: 'test', onSpawn: (info) => { seen = info; }});
  assert.equal(done.ok, true);
  assert.ok(seen && seen.pid && seen.token);
  const afterExit = await terminatePidIfOwned(seen.pid, seen.token);
  assert.equal(afterExit.terminated, false);
  assert.match(afterExit.reason, /process_already_exited|process_not_owned/);
  await store.createTask({id: 'pid-sleep', title: 'PID sleep', definitionId: 'sleep', params: {ms: '900'}, maxAttempts: 1, timeoutMs: 15000}, {dataRoot, repoRoot: ROOT});
  const claimedSleep = await store.claimNext({dataRoot, worker: 'test', leaseMs: 30000});
  let live = null;
  let releaseSpawn;
  const spawnSeen = new Promise((resolve) => { releaseSpawn = resolve; });
  const running = runTask(claimedSleep, {dataRoot, repoRoot: ROOT, worker: 'test', onSpawn: (info) => { live = info; releaseSpawn(); }});
  await spawnSeen;
  assert.equal(processAlive(live.pid), true);
  const stale = await terminatePidIfOwned(live.pid, 'proc-wrong-token');
  assert.equal(stale.terminated, false);
  assert.equal(stale.reason, 'stale_process_token');
  assert.equal(processAlive(live.pid), true);
  const sleepResult = await running;
  assert.equal(sleepResult.ok, true);
  const late = await terminatePidIfOwned(live.pid, live.token);
  assert.equal(late.terminated, false);
});

test('owned process tree kills an orphaned child on timeout', async () => {
  resetOwnedProcessTableForTests();
  const dataRoot = await tempRoot('tgg-auto-orphan-');
  await store.createTask({id: 'orphan-task', title: 'Orphan task', definitionId: 'spawn-orphan', maxAttempts: 1, timeoutMs: 1500}, {dataRoot, repoRoot: ROOT});
  const claimed = await store.claimNext({dataRoot, worker: 'test', leaseMs: 30000});
  const result = await runTask(claimed, {dataRoot, repoRoot: ROOT, worker: 'test'});
  assert.equal(result.ok, false);
  assert.equal(result.run.timedOut, true);
  const match = String(result.run.stdout).match(/CHILD_PID=(\d+)/);
  assert.ok(match, 'spawn-orphan must report the child PID: ' + result.run.stdout);
  const childPid = Number(match[1]);
  const dead = await waitFor(() => !processAlive(childPid), 8000);
  assert.equal(dead, true, 'orphaned child process ' + childPid + ' must be terminated');
  assert.ok(result.run.terminated && result.run.terminated.terminated === true);
  assert.equal(result.task.state, 'failed');
  const vault = await verifyVault({dataRoot});
  assert.equal(vault.ok, true);
});

test('emergency stop cancels running work, kills owned trees, pauses the scheduler and fences the worker', async () => {
  resetOwnedProcessTableForTests();
  const dataRoot = await tempRoot('tgg-auto-stop-');
  await store.createTask({id: 'stop-me', title: 'Stop me', definitionId: 'sleep', params: {ms: '15000'}, maxAttempts: 1, timeoutMs: 30000, priority: 90}, {dataRoot, repoRoot: ROOT});
  await store.createTask({id: 'queued-after', title: 'Queued after', definitionId: 'echo', params: {text: 'queued'}, maxAttempts: 1, priority: 10}, {dataRoot, repoRoot: ROOT});
  const claimed = await store.claimNext({dataRoot, worker: 'worker-stop', leaseMs: 30000});
  assert.equal(claimed.id, 'stop-me');
  let live = null;
  let releaseSpawn;
  const spawnSeen = new Promise((resolve) => { releaseSpawn = resolve; });
  const running = runTask(claimed, {dataRoot, repoRoot: ROOT, worker: 'worker-stop', onSpawn: (info) => { live = info; releaseSpawn(); }});
  await spawnSeen;
  assert.equal(processAlive(live.pid), true);
  const stop = await emergencyStop({dataRoot, actor: 'test', reason: 'emergency_stop'});
  assert.equal(stop.ok, true);
  assert.deepEqual([...stop.cancelled].sort(), ['queued-after', 'stop-me']);
  assert.equal(stop.scheduler.paused, true);
  assert.ok(stop.terminated.some((row) => row.terminated === true));
  const result = await running;
  assert.equal(result.ok, false);
  assert.equal(result.fenced, true);
  assert.equal(result.task.state, 'cancelled');
  const dead = await waitFor(() => !processAlive(live.pid), 8000);
  assert.equal(dead, true, 'running process must be dead after emergency stop');
  const blocked = await runNext({dataRoot, repoRoot: ROOT, worker: 'worker-after'});
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'scheduler_paused');
  await assert.rejects(
    () => store.finishTask('stop-me', {state: 'done', result: {ok: true, exitCode: 0}}, {dataRoot, worker: 'worker-stop', leaseId: claimed.lease.leaseId, fence: claimed.fence}),
    /fencing_token_mismatch|task_not_running/,
  );
  const queued = await store.getTask('queued-after', {dataRoot});
  assert.equal(queued.state, 'cancelled');
  const scheduler = await store.getSchedulerState({dataRoot});
  assert.equal(scheduler.paused, true);
  assert.equal(scheduler.emergencyStopBy, 'test');
  const vault = await verifyVault({dataRoot});
  assert.equal(vault.ok, true);
});
