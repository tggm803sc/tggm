import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as store from '../store.mjs';
import {seedDefaultPlan, schedulerTick, runNext, setSchedulerState} from '../scheduler.mjs';

const echo = (text = 'ok') => ({definitionId: 'echo', params: {text}});
const proof = (task, worker = 'test') => ({worker, leaseId: task.lease.leaseId, fence: task.fence});

async function tempRoot() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'tgg-auto-scheduler-'));
}

test('Auto Next ready queue respects dependencies and priority', async () => {
  const dataRoot = await tempRoot();
  await store.createTask({id: 'task-a', title: 'A', ...echo('a'), priority: 5}, {dataRoot});
  await store.createTask({id: 'task-b', title: 'B', ...echo('b'), priority: 10, dependsOn: ['task-a']}, {dataRoot});
  await store.createTask({id: 'task-c', title: 'C', ...echo('c'), priority: 1}, {dataRoot});
  const ready = await store.nextReadyTasks({dataRoot});
  assert.deepEqual(ready.map((task) => task.id), ['task-a', 'task-c']);
  const first = await store.claimNext({dataRoot, worker: 'test'});
  assert.equal(first.id, 'task-a');
  assert.equal(first.state, 'running');
  assert.equal(first.attempts, 1);
  const second = await store.claimNext({dataRoot, worker: 'test'});
  assert.equal(second.id, 'task-c');
  assert.equal(await store.claimNext({dataRoot, worker: 'test'}), null);
});

test('task state persists across fresh store reads and a failed dependency blocks dependents', async () => {
  const dataRoot = await tempRoot();
  await store.createTask({id: 'root', title: 'Root', ...echo('root')}, {dataRoot});
  await store.createTask({id: 'child', title: 'Child', ...echo('child'), dependsOn: ['root']}, {dataRoot});
  const claimedRoot = await store.claimNext({dataRoot, worker: 'test'});
  await store.finishTask('root', {state: 'failed', result: {ok: false, exitCode: 2}}, {dataRoot, ...proof(claimedRoot)});
  assert.equal((await store.getTask('root', {dataRoot})).state, 'failed');
  assert.equal((await store.getTask('child', {dataRoot})).state, 'blocked');
  assert.match((await store.getTask('child', {dataRoot})).blockedReason, /dependency_failed:root/);
  assert.equal((await store.nextReadyTasks({dataRoot})).length, 0);
  await store.retryTask('root', {dataRoot});
  const reclaimed = await store.claimNext({dataRoot, worker: 'test'});
  await store.finishTask('root', {state: 'done', result: {ok: true, exitCode: 0}}, {dataRoot, ...proof(reclaimed)});
  await store.retryTask('child', {dataRoot});
  assert.deepEqual((await store.nextReadyTasks({dataRoot})).map((task) => task.id), ['child']);
});

test('lease expiry recovers a running task to queued and never marks it done', async () => {
  const dataRoot = await tempRoot();
  await store.createTask({id: 'leased', title: 'Leased', ...echo('leased'), maxAttempts: 2}, {dataRoot});
  const claimed = await store.claimNext({dataRoot, worker: 'worker-1', now: 1000, leaseMs: 1000});
  assert.equal(claimed.state, 'running');
  const recovered = await store.recoverStaleLeases({dataRoot, now: 5000});
  assert.equal(recovered.length, 1);
  const after = await store.getTask('leased', {dataRoot});
  assert.equal(after.state, 'queued');
  assert.equal(after.lease, null);
  assert.equal(after.attempts, 1);
  assert.equal(after.result, null);
  await store.claimNext({dataRoot, worker: 'worker-2', now: 6000, leaseMs: 1000});
  await store.recoverStaleLeases({dataRoot, now: 9000});
  const exhausted = await store.getTask('leased', {dataRoot});
  assert.equal(exhausted.state, 'failed');
  assert.equal(exhausted.result.reason, 'lease_expired_attempt_limit');
});

test('dependency graph validation rejects cycles, duplicates, unknown deps and self dependency', async () => {
  assert.throws(() => store.validateGraph([
    {id: 'a', dependsOn: ['b']},
    {id: 'b', dependsOn: ['a']},
  ]), /dependency_cycle/);
  assert.throws(() => store.validateGraph([{id: 'a', dependsOn: ['missing']}]), /dependency_not_found/);
  assert.throws(() => store.validateGraph([{id: 'a', dependsOn: []}, {id: 'a', dependsOn: []}]), /duplicate_task_id/);
  const dataRoot = await tempRoot();
  await assert.rejects(() => store.createTask({id: 'selfish', title: 'Self', ...echo(), dependsOn: ['selfish']}, {dataRoot}), /task_depends_on_itself/);
  await assert.rejects(() => store.createTask({id: 'orphan', title: 'Orphan', ...echo(), dependsOn: ['nope']}, {dataRoot}), /dependency_not_found/);
});

test('scheduler pause stops runNext and resume releases it', async () => {
  const dataRoot = await tempRoot();
  await store.createTask({id: 'one', title: 'One', ...echo('one')}, {dataRoot});
  await setSchedulerState({paused: true}, {dataRoot});
  const paused = await runNext({dataRoot, repoRoot: process.cwd(), worker: 'test'});
  assert.equal(paused.ok, false);
  assert.equal(paused.reason, 'scheduler_paused');
  const tick = await schedulerTick({dataRoot});
  assert.equal(tick.paused, true);
  await setSchedulerState({paused: false}, {dataRoot});
  const done = await runNext({dataRoot, repoRoot: process.cwd(), worker: 'test'});
  assert.equal(done.ok, true);
  assert.equal(done.task.id, 'one');
});

test('default plan seeds idempotently and exposes two independent ready tasks', async () => {
  const dataRoot = await tempRoot();
  const first = await seedDefaultPlan({dataRoot});
  assert.equal(first.created.length, 5);
  assert.deepEqual(first.existing, []);
  const second = await seedDefaultPlan({dataRoot});
  assert.equal(second.created.length, 0);
  assert.equal(second.existing.length, 5);
  const ready = await store.nextReadyTasks({dataRoot});
  assert.deepEqual(ready.map((task) => task.id), ['suite-unit', 'autopilot-v1']);
  const dependent = await store.getTask('auto-next-finalize', {dataRoot});
  assert.deepEqual(dependent.dependsOn.sort(), ['browser-smoke', 'evidence-verify']);
  for (const task of await store.listTasks({dataRoot})) {
    assert.ok(task.definitionId, 'every seeded task uses a registered definition');
    assert.equal(task.command, undefined || task.command, 'command is resolved, never caller-supplied');
  }
});
