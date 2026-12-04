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

test('planner blocks duplicate task IDs instead of scheduling ambiguous work', () => {
  const result = buildWorkPlan({
    autonomy: 'build',
    tasks: [
      { id: 'same-id', title: 'First task', risk: 'code' },
      { id: 'same-id', title: 'Second task', risk: 'code' },
    ],
  });
  assert.equal(result.plan.length, 0);
  assert.ok(result.blocked.every((item) => item.reason.includes('Duplicate task ID')));
});

test('planner detects dependency cycles and explains the blocker', () => {
  const result = buildWorkPlan({
    autonomy: 'build',
    tasks: [
      { id: 'cycle-a', title: 'Cycle A', risk: 'code', dependencies: ['cycle-b'] },
      { id: 'cycle-b', title: 'Cycle B', risk: 'code', dependencies: ['cycle-a'] },
      { id: 'self-cycle', title: 'Self cycle', risk: 'code', dependencies: ['self-cycle'] },
    ],
  });
  assert.equal(result.plan.length, 0);
  assert.equal(result.blocked.length, 3);
  assert.ok(result.blocked.every((item) => item.reason.includes('Dependency cycle detected')));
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
  assert.equal(result.plan[0].decision, 'approval-required');
  assert.equal(result.plan[0].risk, 'invalid');
  assert.equal(result.summary.executable, 0);
});
