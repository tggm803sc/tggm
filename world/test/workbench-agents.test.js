import test from 'node:test';
import assert from 'node:assert/strict';

import { EngineeringMemoryStorage } from '../src/engineering/storage.js';
import { PermissionError } from '../src/engineering/permissions.js';
import {
  WORKBENCH_STORAGE_KEY,
  planRestore,
  verifyExportDocument,
} from '../src/workbench/contracts.js';
import { checkpointDiff } from '../src/workbench/workbench-model.js';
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

function storedDocument(storage) {
  return JSON.parse(storage.getItem(WORKBENCH_STORAGE_KEY));
}

test('a slice-1 document migrates on load and is written back as version 3', async () => {
  const storage = new EngineeringMemoryStorage();
  const first = new WorkbenchStore({ storage, now: clock() });
  const { workspace } = first.createWorkspace({ name: 'Older document', defaultBranch: 'release/old' });
  first.createWorkOrder({ workspaceId: workspace.id, title: 'Carried forward' });

  const legacy = storedDocument(storage);
  assert.equal(legacy.version, 3);
  // Rebuild the exact shape slice 1 wrote: no agents, tasks, skills or adapters.
  delete legacy.agents;
  delete legacy.tasks;
  delete legacy.skills;
  delete legacy.adapters;
  legacy.version = 1;
  storage.setItem(WORKBENCH_STORAGE_KEY, JSON.stringify(legacy));

  const migrated = new WorkbenchWorkspace({ storage, now: clock() });
  const snap = migrated.snapshot();
  assert.equal(snap.loadError, null);
  assert.equal(snap.storeVersion, 3);
  assert.equal(snap.migratedFrom, 1);
  assert.equal(snap.workspaceCount, 1);
  assert.equal(snap.workOrderCount, 1);
  assert.equal(snap.agentCount, 0);
  assert.equal(snap.taskCount, 0);
  // Loading alone does not rewrite the document.
  assert.equal(storedDocument(storage).version, 1);

  await migrated.createTask({ workspaceId: workspace.id, title: 'First task on the new shape' });
  const rewritten = storedDocument(storage);
  assert.equal(rewritten.version, 3);
  assert.deepEqual(rewritten.agents, []);
  assert.deepEqual(rewritten.skills, []);
  assert.deepEqual(rewritten.adapters, []);
  assert.equal(rewritten.tasks.length, 1);
  assert.equal(rewritten.workspaces[0].defaultBranch, 'release/old');
});

test('an agent is a record: registration, pause and task assignment are audited', async () => {
  const { service, storage } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Agent slice' });
  const { agent } = await service.registerAgent({
    workspaceId: workspace.id,
    name: 'Harbour reviewer',
    role: 'review',
    capabilities: ['read-brief', 'draft-notes'],
  });
  assert.equal(agent.status, 'available');
  assert.equal(agent.adapterId, 'not-connected');
  assert.deepEqual(agent.capabilities, ['read-brief', 'draft-notes']);

  const { workOrder } = await service.createWorkOrder({ workspaceId: workspace.id, title: 'Release notes' });
  const { task } = await service.createTask({
    workspaceId: workspace.id,
    title: 'Draft the notes',
    brief: 'Cover only what shipped.',
    workOrderId: workOrder.id,
  });
  assert.equal(task.status, 'queued');
  assert.equal(task.agentId, null);
  assert.equal(task.workOrderId, workOrder.id);

  // A task cannot enter work unassigned.
  await assert.rejects(
    () => service.moveTask({ workspaceId: workspace.id, taskId: task.id, status: 'in-progress' }),
    (error) => error.code === 'invalid_task_transition',
  );

  const assigned = await service.assignTask({ workspaceId: workspace.id, taskId: task.id, agentId: agent.id });
  assert.equal(assigned.task.status, 'assigned');
  const started = await service.moveTask({ workspaceId: workspace.id, taskId: task.id, status: 'in-progress' });
  assert.equal(started.task.status, 'in-progress');
  const waiting = await service.moveTask({ workspaceId: workspace.id, taskId: task.id, status: 'awaiting-approval' });
  assert.match(waiting.task.approval.requestedAt, /^20\d\d-/);

  // Approval is not a status move.
  await assert.rejects(
    () => service.moveTask({ workspaceId: workspace.id, taskId: task.id, status: 'approved' }),
    (error) => error.code === 'task_status_has_own_action',
  );
  const approved = await service.approveTask({ taskId: task.id });
  assert.equal(approved.task.status, 'approved');
  assert.equal(approved.task.approval.decidedBy, 'local-owner');
  await assert.rejects(
    () => service.cancelTask({ taskId: task.id, reason: 'Too late to cancel' }),
    (error) => error.code === 'invalid_task_transition',
  );

  await service.setAgentStatus({ workspaceId: workspace.id, agentId: agent.id, status: 'paused' });
  await assert.rejects(
    () => service.setAgentStatus({ workspaceId: workspace.id, agentId: agent.id, status: 'paused' }),
    (error) => error.code === 'agent_unchanged',
  );

  const actions = service.listAudit().map((item) => item.action);
  assert.deepEqual(actions, [
    'workbench.workspace.created',
    'workbench.agent.registered',
    'workbench.workorder.created',
    'workbench.task.created',
    'workbench.manage',
    'workbench.task.assigned',
    'workbench.task.moved',
    'workbench.task.moved',
    'workbench.manage',
    'workbench.task.approved',
    'workbench.manage',
    'workbench.agent.status-changed',
    'workbench.manage',
  ]);
  // The refused moves are failure records, the repeated status change too.
  const failures = service.listAudit().filter((item) => item.outcome === 'failure');
  assert.deepEqual(failures.map((item) => item.details.code), [
    'invalid_task_transition',
    'task_status_has_own_action',
    'invalid_task_transition',
    'agent_unchanged',
  ]);
  assert.equal((await service.verifyAudit()).ok, true);

  const reloaded = new WorkbenchStore({ storage, now: clock() });
  assert.equal(reloaded.loadError, null);
  assert.equal(reloaded.listAgents(workspace.id).length, 1);
  assert.equal(reloaded.listTasks(workspace.id)[0].status, 'approved');
});

test('a paused or foreign agent cannot take work, and cancellation needs a reason', async () => {
  const storage = new EngineeringMemoryStorage();
  const service = new WorkbenchWorkspace({ storage, now: clock() });
  const { workspace } = await service.createWorkspace({ name: 'Assignment rules' });
  const { workspace: other } = await service.createWorkspace({ name: 'Other workspace' });
  const { agent } = await service.registerAgent({ workspaceId: workspace.id, name: 'Paused agent' });
  const { agent: foreign } = await service.registerAgent({ workspaceId: other.id, name: 'Foreign agent' });
  const { task } = await service.createTask({ workspaceId: workspace.id, title: 'Needs an owner' });
  const { task: second } = await service.createTask({ workspaceId: workspace.id, title: 'Second task' });

  await assert.rejects(
    () => service.assignTask({ workspaceId: workspace.id, taskId: task.id, agentId: foreign.id }),
    (error) => error.code === 'agent_not_found',
  );

  await service.setAgentStatus({ workspaceId: workspace.id, agentId: agent.id, status: 'paused' });
  await assert.rejects(
    () => service.assignTask({ workspaceId: workspace.id, taskId: task.id, agentId: agent.id }),
    (error) => error.code === 'agent_unavailable',
  );

  await service.setAgentStatus({ workspaceId: workspace.id, agentId: agent.id, status: 'available' });
  await service.assignTask({ workspaceId: workspace.id, taskId: task.id, agentId: agent.id });

  // Pausing after assignment blocks further moves without erasing the record.
  await service.setAgentStatus({ workspaceId: workspace.id, agentId: agent.id, status: 'paused' });
  await assert.rejects(
    () => service.moveTask({ workspaceId: workspace.id, taskId: task.id, status: 'in-progress' }),
    (error) => error.code === 'agent_unavailable',
  );
  assert.equal(service.store.getTask(task.id).status, 'assigned');
  assert.equal(service.store.getTask(task.id).agentId, agent.id);

  await assert.rejects(
    () => service.cancelTask({ taskId: second.id, reason: '   ' }),
    (error) => error.code === 'cancel_reason_required',
  );
  const cancelled = await service.cancelTask({ taskId: second.id, reason: 'Superseded by the other task' });
  assert.equal(cancelled.task.status, 'cancelled');
  assert.equal(cancelled.task.cancelReason, 'Superseded by the other task');
  assert.equal(service.store.listActivities({ workspaceId: workspace.id }).at(-1).kind, 'task.cancelled');
});

test('sending a task back clears its approval request, and requeueing releases the agent', async () => {
  const { service, storage } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Approval round trip' });
  const { agent } = await service.registerAgent({ workspaceId: workspace.id, name: 'Reviewable worker' });
  const { task } = await service.createTask({ workspaceId: workspace.id, title: 'Needs sign-off', agentId: agent.id });

  await service.moveTask({ workspaceId: workspace.id, taskId: task.id, status: 'in-progress' });
  const requested = await service.moveTask({ workspaceId: workspace.id, taskId: task.id, status: 'awaiting-approval' });
  assert.match(requested.task.approval.requestedAt, /^20\d\d-/);
  assert.equal(requested.task.approval.decidedAt, null);

  // A sent-back task must not keep claiming that an approval is pending.
  const sentBack = await service.moveTask({ workspaceId: workspace.id, taskId: task.id, status: 'in-progress' });
  assert.deepEqual(sentBack.task.approval, { requestedAt: null, decidedAt: null, decidedBy: null });
  const sentBackActivity = service.store.listActivities({ workspaceId: workspace.id }).at(-1);
  assert.equal(sentBackActivity.kind, 'task.moved');
  assert.equal(sentBackActivity.details.from, 'awaiting-approval');
  assert.equal(sentBackActivity.details.to, 'in-progress');

  // Asking again starts a fresh request, and approving that one still works.
  const again = await service.moveTask({ workspaceId: workspace.id, taskId: task.id, status: 'awaiting-approval' });
  assert.notEqual(again.task.approval.requestedAt, requested.task.approval.requestedAt);
  const approved = await service.approveTask({ taskId: task.id });
  assert.equal(approved.task.status, 'approved');
  assert.match(approved.task.approval.decidedAt, /^20\d\d-/);

  // Requeueing hands the work back and releases the agent, even a paused one.
  const { task: handedBack } = await service.createTask({
    workspaceId: workspace.id,
    title: 'Hand back',
    agentId: agent.id,
  });
  await service.setAgentStatus({ workspaceId: workspace.id, agentId: agent.id, status: 'paused' });
  const requeued = await service.moveTask({ workspaceId: workspace.id, taskId: handedBack.id, status: 'queued' });
  assert.equal(requeued.task.status, 'queued');
  assert.equal(requeued.task.agentId, null);
  assert.equal(service.store.listActivities({ workspaceId: workspace.id }).at(-1).details.agentId, null);

  const reloaded = new WorkbenchStore({ storage, now: clock() });
  assert.equal(reloaded.loadError, null);
  assert.equal(reloaded.getTask(handedBack.id).agentId, null);
  assert.deepEqual(reloaded.getTask(task.id).approval.decidedBy, 'local-owner');
  assert.equal((await service.verifyAudit()).ok, true);
});

test('an operator may plan work but not approve it, and the denial is audited', async () => {
  const storage = new EngineeringMemoryStorage();
  const admin = new WorkbenchWorkspace({ storage, now: clock() });
  const { workspace } = await admin.createWorkspace({ name: 'Approval gate' });
  const { agent } = await admin.registerAgent({ workspaceId: workspace.id, name: 'Worker' });
  const { task } = await admin.createTask({ workspaceId: workspace.id, title: 'Sign-off needed', agentId: agent.id });

  const operator = new WorkbenchWorkspace({ storage, now: clock(), role: 'operator' });
  await operator.moveTask({ workspaceId: workspace.id, taskId: task.id, status: 'in-progress' });
  await operator.moveTask({ workspaceId: workspace.id, taskId: task.id, status: 'awaiting-approval' });
  await assert.rejects(
    () => operator.approveTask({ taskId: task.id }),
    (error) => error instanceof PermissionError && error.action === 'workbench.approve',
  );
  assert.equal(operator.store.getTask(task.id).status, 'awaiting-approval');
  const denial = operator.listAudit().filter((item) => item.action === 'permission.denied').at(-1);
  assert.equal(denial.details.requestedAction, 'workbench.approve');
  assert.equal(denial.details.role, 'operator');

  // A fresh instance, because the admin's in-memory copy predates the operator's moves.
  const reviewer = new WorkbenchWorkspace({ storage, now: clock() });
  const approved = await reviewer.approveTask({ taskId: task.id });
  assert.equal(approved.task.status, 'approved');
});

test('execution is refused before any record changes, and the refusal is audited', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'No runtime' });
  const { agent } = await service.registerAgent({ workspaceId: workspace.id, name: 'Would-be worker' });
  const { task } = await service.createTask({ workspaceId: workspace.id, title: 'Cannot run', agentId: agent.id });

  await assert.rejects(
    () => service.requestExecution({ taskId: task.id }),
    (error) => error.code === 'execution_unavailable' && /no runtime adapter is connected/.test(error.message),
  );
  assert.equal(service.store.getTask(task.id).status, 'assigned');
  assert.equal(service.store.getTask(task.id).updatedAt, task.updatedAt);
  const failure = service.listAudit().at(-1);
  assert.equal(failure.action, 'workbench.manage');
  assert.equal(failure.outcome, 'failure');
  assert.equal(failure.details.code, 'execution_unavailable');
  assert.equal(service.snapshot().execution.available, false);
  assert.equal(service.snapshot().execution.adapters.every((adapter) => adapter.connected === false), true);
  assert.equal((await service.verifyAudit()).ok, true);
});

test('the restore preview and the restore use the same plan', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({
    name: 'Parity',
    summary: 'Captured summary',
    mission: 'Prove preview and restore agree.',
  });
  const first = (await service.createWorkOrder({ workspaceId: workspace.id, title: 'First' })).workOrder;
  const second = (await service.createWorkOrder({ workspaceId: workspace.id, title: 'Second' })).workOrder;
  await service.moveWorkOrder({ workspaceId: workspace.id, workOrderId: first.id, status: 'in-progress' });
  const { checkpoint } = await service.checkpointWorkspace({ workspaceId: workspace.id, label: 'Parity capture' });

  // Move both orders and give the first a blocker, so status and blocking reason differ.
  await service.moveWorkOrder({ workspaceId: workspace.id, workOrderId: first.id, status: 'blocked', reason: 'Waiting on the review' });
  await service.moveWorkOrder({ workspaceId: workspace.id, workOrderId: second.id, status: 'in-progress' });
  const later = (await service.createWorkOrder({ workspaceId: workspace.id, title: 'Created after' })).workOrder;

  const before = service.store;
  const currentOrders = before.listWorkOrders(workspace.id);
  const currentWorkspace = before.getWorkspace(workspace.id);
  const plan = planRestore({ capture: checkpoint.capture, workspace: currentWorkspace, workOrders: currentOrders });
  const preview = checkpointDiff(checkpoint.capture, currentOrders, currentWorkspace);

  assert.deepEqual(preview.updates.map((item) => item.id), plan.restored.map((item) => item.id));
  assert.deepEqual(
    preview.updates.map((item) => item.changes.length),
    plan.restored.map((item) => item.changes.length),
  );
  assert.deepEqual(preview.updates.find((item) => item.id === first.id).changes, [
    'status: Blocked → In progress',
    'blocking reason',
  ]);
  assert.deepEqual(preview.skipped, plan.skipped);
  assert.deepEqual(preview.workspaceUpdates, []);

  const restored = await service.restoreCheckpoint({ checkpointId: checkpoint.id });
  assert.deepEqual(restored.restored, plan.restored);
  assert.deepEqual(restored.skipped, plan.skipped);
  assert.deepEqual(restored.unchanged.sort(), plan.unchanged.sort());
  assert.deepEqual(restored.workspaceChanges, plan.workspaceChanges);
  assert.equal(restored.restored.find((item) => item.id === first.id).from, 'blocked');
  assert.equal(restored.restored.find((item) => item.id === first.id).to, 'in-progress');
  assert.equal(service.store.getWorkOrder(later.id).title, 'Created after');

  // After applying, the same plan has nothing left to change.
  const after = planRestore({
    capture: checkpoint.capture,
    workspace: service.store.getWorkspace(workspace.id),
    workOrders: service.store.listWorkOrders(workspace.id),
  });
  assert.deepEqual(after.workspaceChanges, []);
  assert.deepEqual(after.restored, []);
  assert.deepEqual(after.unchanged.sort(), [first.id, second.id].sort());
});

test('workspace fields appear in the preview exactly when the plan changes them', () => {
  const capture = {
    workspace: { name: 'Captured name', summary: 'Captured summary', mission: 'Mission', defaultBranch: 'main' },
    workOrders: [{ id: 'a', title: 'One', status: 'backlog', priority: 'normal' }],
  };
  const workspace = { name: 'Current name', summary: 'Captured summary', mission: 'Mission', defaultBranch: 'release/x' };
  const plan = planRestore({ capture, workspace, workOrders: [{ id: 'a', title: 'One', status: 'backlog', priority: 'normal' }] });
  assert.deepEqual(plan.workspaceChanges.map((change) => [change.field, change.from, change.to]), [
    ['name', 'Current name', 'Captured name'],
    ['defaultBranch', 'release/x', 'main'],
  ]);
  assert.deepEqual(plan.restored, []);
  assert.deepEqual(plan.unchanged, ['a']);

  const preview = checkpointDiff(capture, [{ id: 'a', title: 'One', status: 'backlog', priority: 'normal' }], workspace);
  assert.deepEqual(preview.workspaceUpdates.map((item) => [item.field, item.to]), [
    ['name', 'Captured name'],
    ['defaultBranch', 'main'],
  ]);
  assert.deepEqual(preview.updates, []);
});

test('an export carries agents and tasks and still verifies itself', async () => {
  const { service } = workspaceWith();
  const { workspace } = await service.createWorkspace({ name: 'Exportable with agents' });
  const { agent } = await service.registerAgent({ workspaceId: workspace.id, name: 'Exported agent' });
  await service.createTask({ workspaceId: workspace.id, title: 'Exported task', agentId: agent.id });
  const exported = await service.exportWorkspace({ workspaceId: workspace.id });
  assert.equal(exported.version, 3);
  assert.equal(exported.payload.version, 3);
  assert.deepEqual(exported.payload.counts, {
    workOrders: 0,
    checkpoints: 0,
    agents: 1,
    tasks: 1,
    skills: 0,
    adapters: 0,
    activities: 3,
  });
  assert.equal(exported.payload.agents[0].name, 'Exported agent');
  assert.equal(exported.payload.tasks[0].title, 'Exported task');
  assert.equal((await verifyExportDocument(exported)).ok, true);
  const tampered = JSON.parse(JSON.stringify(exported));
  tampered.payload.tasks[0].status = 'approved';
  assert.equal((await verifyExportDocument(tampered)).ok, false);
});

test('a stored task pointing at a missing agent is refused at load', () => {
  const storage = new EngineeringMemoryStorage();
  const store = new WorkbenchStore({ storage, now: clock() });
  const { workspace } = store.createWorkspace({ name: 'Dangling handoff' });
  const { agent } = store.registerAgent({ workspaceId: workspace.id, name: 'Will vanish' });
  store.createTask({ workspaceId: workspace.id, title: 'Orphan task', agentId: agent.id });

  const document = storedDocument(storage);
  document.tasks[0].agentId = 'agent-missing';
  storage.setItem(WORKBENCH_STORAGE_KEY, JSON.stringify(document));
  const broken = new WorkbenchStore({ storage, now: clock() });
  assert.equal(broken.loadError.code, 'invalid_workbench_store');
  assert.match(broken.loadError.message, /missing agent/);

  // A cancelled task without a reason is refused rather than displayed.
  const other = new EngineeringMemoryStorage();
  const second = new WorkbenchStore({ storage: other, now: clock() });
  const { workspace: fresh } = second.createWorkspace({ name: 'Cancelled without reason' });
  second.createTask({ workspaceId: fresh.id, title: 'Will be cancelled' });
  const doc = JSON.parse(other.getItem(WORKBENCH_STORAGE_KEY));
  doc.tasks[0].status = 'cancelled';
  delete doc.tasks[0].cancelReason;
  other.setItem(WORKBENCH_STORAGE_KEY, JSON.stringify(doc));
  const invalid = new WorkbenchStore({ storage: other, now: clock() });
  assert.equal(invalid.loadError.code, 'invalid_workbench_store');
  assert.match(invalid.loadError.message, /cancelled without a reason/);
});
