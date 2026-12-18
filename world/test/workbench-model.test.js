import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BOARD_COLUMNS,
  checkpointDiff,
  filterActivities,
  formatWhen,
  groupWorkOrders,
  shortId,
  sortWorkspaces,
  workOrderProgress,
} from '../src/workbench/workbench-model.js';

const orders = [
  { id: 'a', title: 'Low one', status: 'backlog', priority: 'low', updatedAt: '2026-11-28T09:00:00.000Z' },
  { id: 'b', title: 'Urgent one', status: 'backlog', priority: 'urgent', updatedAt: '2026-11-28T08:00:00.000Z' },
  { id: 'c', title: 'Working', status: 'in-progress', priority: 'normal', updatedAt: '2026-11-28T10:00:00.000Z' },
  { id: 'd', title: 'Stuck', status: 'blocked', priority: 'high', updatedAt: '2026-11-28T07:00:00.000Z', blockingReason: 'Waiting' },
  { id: 'e', title: 'Shipped', status: 'done', priority: 'normal', updatedAt: '2026-11-28T06:00:00.000Z' },
  { id: 'f', title: 'Dropped', status: 'cancelled', priority: 'normal', updatedAt: '2026-11-28T05:00:00.000Z' },
];

test('progress counts what is open and ignores cancelled work in the percentage', () => {
  const progress = workOrderProgress(orders);
  assert.equal(progress.total, 6);
  assert.equal(progress.done, 1);
  assert.equal(progress.cancelled, 1);
  assert.equal(progress.open, 4);
  assert.equal(progress.blocked, 1);
  assert.equal(progress.percent, 20);
  assert.equal(workOrderProgress([]).percent, 0);
  assert.equal(workOrderProgress([orders[5]]).percent, 0);
});

test('the board shows every column and sorts by priority inside it', () => {
  const columns = groupWorkOrders(orders);
  assert.deepEqual(columns.map((column) => column.status), BOARD_COLUMNS.map((column) => column.status));
  assert.deepEqual(columns[0].orders.map((order) => order.id), ['b', 'a']);
  assert.deepEqual(columns[1].orders.map((order) => order.id), ['c']);
  assert.equal(columns.find((column) => column.status === 'review').orders.length, 0);
  const backlog = columns.find((column) => column.status === 'backlog');
  assert.deepEqual(backlog.next, ['in-progress', 'cancelled']);
  assert.deepEqual(groupWorkOrders([]).map((column) => column.orders.length), [0, 0, 0, 0, 0, 0]);
});

test('the checkpoint preview reports updates, unchanged and skipped work', () => {
  const capture = {
    workspace: { name: 'Before', summary: '', mission: '', defaultBranch: 'main' },
    workOrders: [
      { id: 'a', title: 'Low one', status: 'done', priority: 'low' },
      { id: 'c', title: 'Working', status: 'in-progress', priority: 'normal' },
      { id: 'gone', title: 'Was removed', status: 'backlog', priority: 'normal' },
    ],
  };
  const diff = checkpointDiff(capture, orders);
  assert.deepEqual(diff.updates, [
    { id: 'a', title: 'Low one', changes: ['status: Backlog → Done'] },
  ]);
  assert.deepEqual(diff.unchanged, ['c']);
  assert.deepEqual(diff.skipped.map((item) => [item.id, item.reason]), [
    ['gone', 'removed'],
    ['b', 'created_after'],
    ['d', 'created_after'],
    ['e', 'created_after'],
    ['f', 'created_after'],
  ]);
});

test('activity filters, workspace ordering and relative times are deterministic', () => {
  const activities = [
    { workspaceId: 'w1', kind: 'workspace.created' },
    { workspaceId: 'w1', kind: 'workorder.created' },
    { workspaceId: 'w2', kind: 'workorder.moved' },
    { workspaceId: 'w1', kind: 'checkpoint.created' },
  ];
  assert.deepEqual(
    filterActivities(activities, { workspaceId: 'w1', group: 'workorder' }).map((item) => item.kind),
    ['workorder.created'],
  );
  assert.equal(filterActivities(activities).length, 4);

  const sorted = sortWorkspaces([
    { name: 'Archived later', status: 'archived', updatedAt: '2026-11-28T12:00:00.000Z' },
    { name: 'Older active', status: 'active', updatedAt: '2026-11-28T08:00:00.000Z' },
    { name: 'Newer active', status: 'active', updatedAt: '2026-11-28T11:00:00.000Z' },
  ]);
  assert.deepEqual(sorted.map((item) => item.name), ['Newer active', 'Older active', 'Archived later']);

  const now = Date.parse('2026-11-28T12:00:00.000Z');
  assert.equal(formatWhen('2026-11-28T11:59:40.000Z', now), 'just now');
  assert.equal(formatWhen('2026-11-28T11:45:00.000Z', now), '15 min ago');
  assert.equal(formatWhen('2026-11-28T09:00:00.000Z', now), '3 h ago');
  assert.equal(formatWhen('2026-11-26T12:00:00.000Z', now), '2 d ago');
  assert.equal(formatWhen('2026-10-01T12:00:00.000Z', now), '2026-10-01');
  assert.equal(formatWhen('not a date', now), 'unknown');
  assert.equal(shortId('workspace-1234567890abcdef'), 'workspac…cdef');
  assert.equal(shortId('short'), 'short');
});
