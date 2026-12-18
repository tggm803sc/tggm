import test from 'node:test';
import assert from 'node:assert/strict';

import { EngineeringMemoryStorage } from '../src/engineering/storage.js';
import {
  WORKBENCH_STORAGE_KEY,
  WORK_ORDER_STATUS_LABELS,
} from '../src/workbench/contracts.js';
import { WorkbenchStore } from '../src/workbench/store.js';

function clock(start = '2026-11-28T09:00:00.000Z') {
  let value = Date.parse(start);
  return () => {
    value += 1000;
    return value;
  };
}

function storeWith(seed = {}) {
  const storage = new EngineeringMemoryStorage(seed);
  const store = new WorkbenchStore({ storage, now: clock() });
  return { storage, store };
}

test('a workspace and its work orders survive a reload', () => {
  const { storage, store } = storeWith();
  const { workspace } = store.createWorkspace({
    name: 'Harbour release',
    summary: 'Ship the notes app.',
    mission: 'One usable release, no invented scope.',
    defaultBranch: 'release/harbour',
  });
  assert.equal(workspace.status, 'active');
  assert.equal(workspace.defaultBranch, 'release/harbour');

  const { workOrder } = store.createWorkOrder({
    workspaceId: workspace.id,
    title: 'Add intake form',
    brief: 'Name and message fields.',
    priority: 'high',
  });
  assert.equal(workOrder.status, 'backlog');
  assert.equal(workOrder.priority, 'high');

  const moved = store.moveWorkOrder({
    workspaceId: workspace.id,
    workOrderId: workOrder.id,
    status: 'in-progress',
  });
  assert.equal(moved.workOrder.status, 'in-progress');

  const reloaded = new WorkbenchStore({ storage, now: clock() });
  assert.equal(reloaded.loadError, null);
  assert.equal(reloaded.listWorkspaces().length, 1);
  const orders = reloaded.listWorkOrders(workspace.id);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].status, 'in-progress');
  assert.equal(orders[0].brief, 'Name and message fields.');
  const activities = reloaded.listActivities({ workspaceId: workspace.id });
  assert.deepEqual(activities.map((item) => item.kind), [
    'workspace.created',
    'workorder.created',
    'workorder.moved',
  ]);
  assert.deepEqual(activities.map((item) => item.sequence), [1, 2, 3]);
  assert.match(activities[2].summary, /Backlog to In progress/);
});

test('status moves are validated and a refused move changes nothing', () => {
  const { store } = storeWith();
  const { workspace } = store.createWorkspace({ name: 'Board rules' });
  const { workOrder } = store.createWorkOrder({ workspaceId: workspace.id, title: 'Wire the queue' });

  assert.throws(
    () => store.moveWorkOrder({ workspaceId: workspace.id, workOrderId: workOrder.id, status: 'done' }),
    (error) => error.code === 'invalid_status_transition',
  );
  assert.throws(
    () => store.moveWorkOrder({ workspaceId: workspace.id, workOrderId: workOrder.id, status: 'backlog' }),
    (error) => error.code === 'work_order_unchanged',
  );
  assert.equal(store.getWorkOrder(workOrder.id).status, 'backlog');
  assert.equal(store.snapshot().revision, 2);

  store.moveWorkOrder({ workspaceId: workspace.id, workOrderId: workOrder.id, status: 'in-progress' });
  assert.throws(
    () => store.moveWorkOrder({ workspaceId: workspace.id, workOrderId: workOrder.id, status: 'blocked' }),
    (error) => error.code === 'blocking_reason_required',
  );
  const blocked = store.moveWorkOrder({
    workspaceId: workspace.id,
    workOrderId: workOrder.id,
    status: 'blocked',
    reason: 'Waiting on the storage decision.',
  });
  assert.equal(blocked.workOrder.status, 'blocked');
  assert.equal(blocked.workOrder.blockingReason, 'Waiting on the storage decision.');

  store.moveWorkOrder({ workspaceId: workspace.id, workOrderId: workOrder.id, status: 'in-progress' });
  assert.equal(store.getWorkOrder(workOrder.id).blockingReason, null);
  assert.equal(store.listActivities().at(-1).details.reason, null);
  assert.equal(WORK_ORDER_STATUS_LABELS.blocked, 'Blocked');
});

test('archived workspaces refuse new work until they are unarchived', () => {
  const { store } = storeWith();
  const { workspace } = store.createWorkspace({ name: 'Closed quarter' });
  store.setWorkspaceArchived({ workspaceId: workspace.id, archived: true });
  assert.throws(
    () => store.createWorkOrder({ workspaceId: workspace.id, title: 'Late idea' }),
    (error) => error.code === 'workspace_archived',
  );
  store.setWorkspaceArchived({ workspaceId: workspace.id, archived: false });
  assert.equal(store.createWorkOrder({ workspaceId: workspace.id, title: 'Late idea' }).workOrder.status, 'backlog');
  assert.throws(
    () => store.setWorkspaceArchived({ workspaceId: workspace.id, archived: false }),
    (error) => error.code === 'workspace_unchanged',
  );
});

test('a failed storage write rolls the transaction back', () => {
  const storage = new EngineeringMemoryStorage();
  const write = storage.setItem.bind(storage);
  let writes = 0;
  storage.setItem = (key, value) => {
    writes += 1;
    if (writes >= 1) throw new Error('quota exceeded');
    return write(key, value);
  };
  const store = new WorkbenchStore({ storage, now: clock() });
  assert.throws(() => store.createWorkspace({ name: 'First' }), (error) => error.code === 'workbench_storage_failed');
  assert.equal(store.listWorkspaces().length, 0);
  assert.equal(store.snapshot().revision, 0);
  assert.equal(store.listActivities().length, 0);
});

test('an unreadable or newer document is reported, kept and never overwritten', () => {
  const invalid = storeWith({ [WORKBENCH_STORAGE_KEY]: '{"format":"tgg-workbench-store",' });
  assert.equal(invalid.store.loadError.code, 'invalid_workbench_store');
  assert.equal(invalid.store.listWorkspaces().length, 0);
  assert.match(invalid.store.raw, /tgg-workbench-store/);
  assert.throws(() => invalid.store.createWorkspace({ name: 'Nope' }), /JSON|format/);

  const valid = storeWith();
  const { workspace } = valid.store.createWorkspace({ name: 'Readable' });
  const document = JSON.parse(valid.storage.getItem(WORKBENCH_STORAGE_KEY));
  document.version = 99;
  valid.storage.setItem(WORKBENCH_STORAGE_KEY, JSON.stringify(document));
  const newer = new WorkbenchStore({ storage: valid.storage, now: clock() });
  assert.equal(newer.loadError.code, 'unsupported_workbench_store');
  assert.equal(valid.storage.getItem(WORKBENCH_STORAGE_KEY), JSON.stringify(document));

  const reset = newer.resetCorrupt();
  assert.equal(reset.loadError, null);
  assert.equal(reset.workspaceCount, 0);
  assert.equal(valid.storage.getItem(WORKBENCH_STORAGE_KEY), null);
  assert.equal(newer.loadError, null);
  assert.equal(workspace.id.startsWith('workspace-'), true);
});

test('a stored record pointing at a missing workspace is refused at load', () => {
  const { storage } = storeWith();
  const store = new WorkbenchStore({ storage, now: clock() });
  const { workspace } = store.createWorkspace({ name: 'Dangling' });
  store.createWorkOrder({ workspaceId: workspace.id, title: 'Orphan in waiting' });
  const document = JSON.parse(storage.getItem(WORKBENCH_STORAGE_KEY));
  document.workOrders[0].workspaceId = 'workspace-missing';
  storage.setItem(WORKBENCH_STORAGE_KEY, JSON.stringify(document));
  const reloaded = new WorkbenchStore({ storage, now: clock() });
  assert.equal(reloaded.loadError.code, 'invalid_workbench_store');
  assert.match(reloaded.loadError.message, /missing workspace/);
});

test('an export contains the workspace, its history and its checkpoints', () => {
  const { store } = storeWith();
  const { workspace } = store.createWorkspace({ name: 'Exported' });
  store.createWorkOrder({ workspaceId: workspace.id, title: 'Document the flow' });
  const exported = store.exportWorkspace(workspace.id);
  assert.equal(exported.format, 'tgg-workbench-payload');
  assert.equal(exported.workspace.id, workspace.id);
  assert.deepEqual(exported.counts, {
    workOrders: 1,
    checkpoints: 0,
    agents: 0,
    tasks: 0,
    skills: 0,
    adapters: 0,
    activities: 2,
  });
  assert.equal(exported.workOrders[0].title, 'Document the flow');
  assert.equal(exported.activities[0].kind, 'workspace.created');
  assert.throws(() => store.exportWorkspace('workspace-missing'), (error) => error.code === 'workspace_not_found');
});
