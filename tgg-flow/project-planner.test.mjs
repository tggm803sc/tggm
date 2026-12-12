import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('a bare publish request queues preparation with durable prerequisites', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'tgg-flow-release-plan-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const previousRoot = process.env.TGG_FLOW_ROOT;
  process.env.TGG_FLOW_ROOT = root;
  t.after(() => {
    if (previousRoot === undefined) delete process.env.TGG_FLOW_ROOT;
    else process.env.TGG_FLOW_ROOT = previousRoot;
  });
  const { createProjectFromObjective, getProjectStatus, store } = await import('./project-planner.mjs');
  const plan = await createProjectFromObjective({ objective: 'publish', project_id: 'release-fixture' });
  assert.equal(plan.release_handoff_required, true);
  assert.deepEqual(plan.tasks.map((task) => task.task_name), [
    'fetch-source', 'run-build', 'run-tests', 'review-output',
  ]);
  for (let index = 1; index < plan.tasks.length; index++) {
    const task = plan.tasks[index];
    const prerequisite = plan.tasks[index - 1].task_id;
    assert.deepEqual(task.depends_on, [prerequisite]);
    assert.deepEqual((await store.getTask(task.task_id)).depends_on, [prerequisite]);
  }
  const status = await getProjectStatus('release-fixture');
  assert.equal(status.execution.input.release_handoff_required, true);
});

test('regular build and test plans retain their operation and World verification order', async () => {
  const { decompose } = await import('./project-planner.mjs');
  const normal = decompose('Build and test a sample');
  assert.equal(normal.release_handoff_required, false);
  assert.deepEqual(normal.tasks.map((task) => task.task_name), ['fetch-source', 'run-build', 'run-tests']);

  const world = decompose('Publish the World');
  assert.deepEqual(world.dependencies, [
    ['run-build', 'fetch-source'],
    ['world-integration', 'run-build'],
    ['run-tests', 'world-integration'],
    ['review-output', 'run-tests'],
  ]);
});
