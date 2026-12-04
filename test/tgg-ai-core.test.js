import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkPlan,
  canPerformAction,
  validateTaskResult,
} from '../src/world/ai/tgg-ai-core.js';

test('build autonomy can code and test but cannot publish', () => {
  assert.equal(canPerformAction({ autonomy: 'build', risk: 'code' }), true);
  assert.equal(canPerformAction({ autonomy: 'build', risk: 'test' }), true);
  assert.equal(canPerformAction({ autonomy: 'build', risk: 'publish' }), false);
});

test('destructive, spending and permission changes always require explicit approval', () => {
  for (const risk of ['destructive', 'spend', 'permission']) {
    assert.equal(canPerformAction({ autonomy: 'release', risk }), false);
    assert.equal(canPerformAction({ autonomy: 'release', risk, explicitlyApproved: true }), true);
  }
});

test('planner respects dependencies and batches highest priority tasks first', () => {
  const result = buildWorkPlan({
    autonomy: 'build',
    maxTasks: 2,
    // 'first' is inserted before 'blocked', so this case also pins the tie-break
    // between two critical tasks: insertion order, not id order.
    tasks: [
      { id: 'later', title: 'Later', priority: 'low', risk: 'code' },
      { id: 'first', title: 'First', priority: 'critical', risk: 'test' },
      { id: 'blocked', title: 'Blocked', priority: 'critical', risk: 'code', dependencies: ['setup'] },
      { id: 'setup', title: 'Setup', priority: 'high', risk: 'code', status: 'done' },
    ],
  });
  assert.deepEqual(result.plan.map((item) => item.taskId), ['first', 'blocked']);
  assert.equal(result.summary.executable, 2);
});

test('equal-priority tasks keep the order they were inserted in', () => {
  const result = buildWorkPlan({
    autonomy: 'build',
    tasks: [
      { id: 'zulu', title: 'Zulu', priority: 'critical', risk: 'code' },
      { id: 'alpha', title: 'Alpha', priority: 'critical', risk: 'code' },
      { id: 'mike', title: 'Mike', priority: 'critical', risk: 'code' },
    ],
  });
  assert.deepEqual(result.plan.map((item) => item.taskId), ['zulu', 'alpha', 'mike']);
});

test('approval-required tasks are surfaced but not silently executed', () => {
  const result = buildWorkPlan({
    autonomy: 'build',
    tasks: [{ id: 'release', title: 'Deploy production', priority: 'high', risk: 'publish' }],
  });
  assert.equal(result.plan[0].decision, 'approval-required');
  assert.equal(result.summary.executable, 0);
});

test('task result is explicitly unverified until independent QA', () => {
  const result = validateTaskResult({ taskId: 'task-1', status: 'done', summary: 'Implementation committed.' });
  assert.equal(result.ok, true);
  assert.equal(result.record.verified, false);
  assert.equal(validateTaskResult({ taskId: '', status: 'done', summary: 'x' }).ok, false);
});

test('unknown and inherited policy keys fail closed', () => {
  assert.equal(canPerformAction({ autonomy: 'toString', risk: 'read' }), false);
  assert.equal(canPerformAction({ autonomy: 'build', risk: 'constructor' }), false);
  assert.throws(() => buildWorkPlan({ autonomy: 'toString', tasks: [] }), /Unknown TGG AI autonomy level/);
  const result = buildWorkPlan({
    autonomy: 'build',
    tasks: [{ id: 'unsafe-key', title: 'Unknown risk', priority: 'toString', risk: 'constructor' }],
  });
  assert.equal(result.plan[0].decision, 'execute');
  assert.equal(result.plan[0].risk, 'read');
});
