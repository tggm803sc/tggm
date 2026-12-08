import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { FlowStore } from './workflow-store.mjs';

const worker = fileURLToPath(new URL('./worker.mjs', import.meta.url));
const exec = promisify(execFile);

test('worker honors the retry deadline and dispatches a new attempt when due', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'tgg-flow-worker-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new FlowStore({ root });
  const cycle = () => exec(process.execPath, [worker, '--once'], {
    env: { ...process.env, TGG_FLOW_ROOT: root },
  });
  const agent = await store.registerAgent({ name: 'Build runner', agent_type: 'build' });
  const task = await store.createTask({
    task_name: 'Build sample project',
    task_type: 'agent',
    retry_policy: { initial_delay_ms: 30000 },
  });

  await cycle();
  assert.equal((await store.getTask(task.id)).attempts, 1);
  await store.updateTask(task.id, { status: 'failed', error: 'build retry fixture' });
  await cycle();
  const queued = await store.getTask(task.id);
  assert.equal(queued.status, 'pending');
  assert.ok(Date.parse(queued.next_retry_at) > Date.now());
  await assert.rejects(store.claimTask(task.id, agent.id), /task_retry_not_due/);
  await cycle();
  assert.equal((await store.getTask(task.id)).attempts, 1);

  await store.updateTask(task.id, { next_retry_at: new Date(0).toISOString() });
  await cycle();
  const retried = await store.getTask(task.id);
  assert.equal(retried.status, 'running');
  assert.equal(retried.attempts, 2);
  assert.equal(retried.assigned_agent, agent.id);
});

test('dependent tasks stay pending until all prerequisites complete', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'tgg-flow-dependencies-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new FlowStore({ root });
  const agent = await store.registerAgent({ name: 'Build runner', agent_type: 'build' });
  const task = await store.createTask({ task_name: 'Release sample project', task_type: 'agent' });
  const build = await store.createTask({ task_name: 'Build sample project', task_type: 'agent' });
  const review = await store.createTask({ task_name: 'Review sample project', task_type: 'human' });

  await Promise.all([
    store.addTaskDependency(task.id, build.id),
    store.addTaskDependency(task.id, review.id),
  ]);
  assert.deepEqual(new Set((await store.getTask(task.id)).depends_on), new Set([build.id, review.id]));

  await assert.rejects(store.claimTask(task.id, agent.id), /task_dependencies_blocked/);
  await store.updateTask(build.id, { status: 'completed' });
  await assert.rejects(store.updateTask(task.id, { status: 'running' }), /task_dependencies_blocked/);
  await assert.rejects(store.updateTask(task.id, { status: 'running', depends_on: [] }), /task_dependencies_blocked/);
  const blocked = await store.getTask(task.id);
  assert.equal(blocked.status, 'pending');
  assert.equal(blocked.assigned_agent, null);
  assert.equal(blocked.attempts, 0);

  await store.updateTask(review.id, { status: 'completed' });
  const secondAgent = await store.registerAgent({ name: 'Second build runner', agent_type: 'build' });
  const claims = await Promise.allSettled([
    store.claimTask(task.id, agent.id),
    store.claimTask(task.id, secondAgent.id),
  ]);
  const winners = claims.filter((claim) => claim.status === 'fulfilled');
  const losers = claims.filter((claim) => claim.status === 'rejected');
  assert.equal(winners.length, 1);
  assert.equal(losers.length, 1);
  assert.match(losers[0].reason.message, /task_not_pending/);
  const claimed = await store.getTask(task.id);
  assert.equal(claimed.status, 'running');
  assert.equal(claimed.assigned_agent, winners[0].value.assigned_agent);
  assert.equal(claimed.attempts, 1);
});
