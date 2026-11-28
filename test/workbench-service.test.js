import test from 'node:test';
import assert from 'node:assert/strict';

import { EngineeringMemoryStorage } from '../src/engineering/storage.js';
import { PermissionError } from '../src/engineering/permissions.js';
import {
  WORKBENCH_STORAGE_KEY,
  verifyCheckpoint,
  verifyExportDocument,
} from '../src/workbench/contracts.js';
import { WorkbenchWorkspace } from '../src/workbench/service.js';
import { WorkbenchStore } from '../src/workbench/store.js';

function clock(start = '2026-11-28T09:00:00.000Z') {
  let value = Date.parse(start);
  return () => {
    value += 1000;
    return value;
  };
}

function workspaceWith(options = {}) {
  const storage = new EngineeringMemoryStorage();
  return {
    storage,
    service: new WorkbenchWorkspace({ storage, now: clock(), ...options }),
  };
}

test('workbench mutations are audited into the shared Engineering chain', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({
    name: 'Audited slice',
    summary: 'One vertical slice.',
  });
  await service.createWorkOrder({ workspaceId: workspace.id, title: 'Draft the board' });

  const audit = service.listAudit();
  assert.equal(audit.length, 2);
  assert.deepEqual(audit.map((item) => item.action), [
    'workbench.workspace.created',
    'workbench.workorder.created',
  ]);
  assert.equal(audit[0].outcome, 'success');
  assert.equal(audit[0].projectId, `engineering-tgg-workbench-${workspace.id}`);
  assert.equal(audit[0].details.policy.role, 'admin');
  const verify = await service.verifyAudit();
  assert.equal(verify.ok, true);
  assert.equal(service.snapshot().workspaceCount, 1);
  assert.equal(service.snapshot().owner.authenticated, false);
});

test('a viewer is denied with an audit record and no domain change', async () => {
  const { service } = workspaceWith({ role: 'viewer' });
  await assert.rejects(() => service.createWorkspace({ name: 'Should not exist' }), PermissionError);
  assert.equal(service.snapshot().workspaceCount, 0);
  assert.equal(service.listAudit().length, 1);
  assert.equal(service.listAudit()[0].action, 'permission.denied');
  assert.equal(service.listAudit()[0].details.requestedAction, 'workbench.manage');
  assert.equal(service.listAudit()[0].details.role, 'viewer');
});

test('an invalid move is audited as a failure and leaves the board unchanged', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Failure path' });
  const { workOrder } = await service.createWorkOrder({ workspaceId: workspace.id, title: 'Landing copy' });
  await assert.rejects(
    () => service.moveWorkOrder({ workspaceId: workspace.id, workOrderId: workOrder.id, status: 'done' }),
    (error) => error.code === 'invalid_status_transition',
  );
  const audit = service.listAudit();
  assert.equal(audit.at(-1).action, 'workbench.manage');
  assert.equal(audit.at(-1).outcome, 'failure');
  assert.equal(audit.at(-1).details.code, 'invalid_status_transition');
  assert.equal(service.store.getWorkOrder(workOrder.id).status, 'backlog');
  assert.equal((await service.verifyAudit()).ok, true);
});

test('a checkpoint captures state, is verifiable and restores forward-only', async () => {
  const { service, storage } = workspaceWith();
  const { workspace } = await service.createWorkspace({
    name: 'Checkpoint run',
    summary: 'Before the detour.',
    mission: 'Prove restore without deleting work.',
  });
  const first = (await service.createWorkOrder({ workspaceId: workspace.id, title: 'First' })).workOrder;
  const second = (await service.createWorkOrder({ workspaceId: workspace.id, title: 'Second' })).workOrder;
  await service.moveWorkOrder({ workspaceId: workspace.id, workOrderId: first.id, status: 'in-progress' });

  const { checkpoint, digest } = await service.checkpointWorkspace({
    workspaceId: workspace.id,
    label: 'Before review',
    note: 'Captured after the first move.',
  });
  assert.equal(checkpoint.digest, digest);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(checkpoint.capture.workOrders.length, 2);
  assert.equal((await verifyCheckpoint(checkpoint)).ok, true);

  const tampered = structuredClone(checkpoint);
  tampered.capture.workOrders[0].status = 'done';
  const tamperCheck = await verifyCheckpoint(tampered);
  assert.equal(tamperCheck.ok, false);
  assert.match(tamperCheck.issues.join(' '), /digest does not match/);

  await service.moveWorkOrder({ workspaceId: workspace.id, workOrderId: first.id, status: 'review' });
  await service.moveWorkOrder({ workspaceId: workspace.id, workOrderId: second.id, status: 'cancelled' });
  const later = (await service.createWorkOrder({ workspaceId: workspace.id, title: 'Third, after the capture' })).workOrder;

  const restored = await service.restoreCheckpoint({ checkpointId: checkpoint.id });
  assert.deepEqual(restored.restored.map((item) => item.id).sort(), [first.id, second.id].sort());
  const restoredFirst = restored.restored.find((item) => item.id === first.id);
  assert.equal(restoredFirst.from, 'review');
  assert.equal(restoredFirst.to, 'in-progress');
  assert.deepEqual(restored.skipped, [{ id: later.id, title: 'Third, after the capture', reason: 'created_after' }]);
  assert.equal(service.store.getWorkOrder(first.id).status, 'in-progress');
  assert.equal(service.store.getWorkOrder(second.id).status, 'backlog');
  assert.equal(service.store.getWorkOrder(later.id).status, 'backlog');
  assert.equal(service.store.listCheckpoints(workspace.id).length, 1);

  const activity = service.store.listActivities({ workspaceId: workspace.id }).at(-1);
  assert.equal(activity.kind, 'checkpoint.restored');
  assert.match(activity.summary, /2 updated, 1 skipped/);

  const actions = service.listAudit().map((item) => item.action);
  assert.equal(actions.at(-1), 'workbench.checkpoint.restored');
  assert.equal((await service.verifyAudit()).ok, true);

  const reloaded = new WorkbenchStore({ storage, now: clock() });
  assert.equal(reloaded.loadError, null);
  assert.equal(reloaded.listWorkOrders(workspace.id).length, 3);
  assert.equal(reloaded.listCheckpoints(workspace.id).length, 1);
});

test('restoring needs a reviewer role, not just an operator', async () => {
  const storage = new EngineeringMemoryStorage();
  const admin = new WorkbenchWorkspace({ storage, now: clock() });
  const { workspace } = await admin.createWorkspace({ name: 'Reviewer gate' });
  const { checkpoint } = await admin.checkpointWorkspace({ workspaceId: workspace.id, label: 'Gate' });

  const operator = new WorkbenchWorkspace({ storage, now: clock(), role: 'operator' });
  const { workOrder } = await operator.createWorkOrder({ workspaceId: workspace.id, title: 'Operator can plan' });
  assert.equal(workOrder.status, 'backlog');
  await assert.rejects(
    () => operator.restoreCheckpoint({ checkpointId: checkpoint.id }),
    (error) => error instanceof PermissionError && error.action === 'workbench.restore',
  );
  const denied = operator.listAudit().filter((item) => item.action === 'permission.denied');
  assert.equal(denied.length, 1);
  assert.equal(denied[0].details.requestedAction, 'workbench.restore');
  assert.equal(operator.store.getWorkOrder(workOrder.id).status, 'backlog');
});

test('export hashes the exact workspace payload and reset only discards an unreadable store', async () => {
  const { service, storage } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Exportable' });
  await service.createWorkOrder({ workspaceId: workspace.id, title: 'Write it down' });
  const exported = await service.exportWorkspace({ workspaceId: workspace.id });
  assert.equal(exported.format, 'tgg-workbench-export');
  assert.equal(exported.algorithm, 'sha256(stable-json)');
  assert.match(exported.exportHash, /^[a-f0-9]{64}$/);
  assert.equal(exported.payload.workspace.id, workspace.id);
  assert.equal(exported.payload.counts.workOrders, 1);
  assert.equal((await verifyExportDocument(exported)).ok, true);

  // The downloaded file verifies itself, and a changed payload does not.
  const roundTripped = JSON.parse(JSON.stringify(exported));
  assert.equal((await verifyExportDocument(roundTripped)).ok, true);
  roundTripped.payload.workOrders[0].status = 'done';
  const tampered = await verifyExportDocument(roundTripped);
  assert.equal(tampered.ok, false);
  assert.match(tampered.issues.join(' '), /does not match/);

  assert.equal(service.listAudit().at(-1).action, 'workbench.workspace.exported');
  assert.equal(service.listAudit().at(-1).details.exportHash, exported.exportHash);

  await assert.rejects(() => service.resetStore(), (error) => error.code === 'workbench_store_healthy');

  storage.setItem(WORKBENCH_STORAGE_KEY, 'not json at all');
  const broken = new WorkbenchWorkspace({ storage, now: clock() });
  assert.equal(broken.snapshot().loadError.code, 'invalid_workbench_store');
  const after = await broken.resetStore();
  assert.equal(after.loadError, null);
  assert.equal(after.workspaceCount, 0);
  assert.equal(storage.getItem(WORKBENCH_STORAGE_KEY), null);
  assert.equal(broken.listAudit().at(-1).action, 'workbench.store.reset');
});
