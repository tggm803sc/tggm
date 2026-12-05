import test from 'node:test';
import assert from 'node:assert/strict';

import {
  EngineeringFlowEngine,
  FlowRuntime,
  FlowStore,
  createWorkflowDefinition,
} from '../src/engineering/flow/index.js';
import { EngineeringAuditLog } from '../src/engineering/audit.js';
import { EngineeringMemoryStorage } from '../src/engineering/storage.js';

const START = Date.UTC(2026, 10, 28, 10, 0, 0);
const FLOW_KEY = 'tgg-engineering-flow:v1';

function definition(type = 'flow.worker') {
  return createWorkflowDefinition({
    type,
    version: 1,
    steps: [{ id: 'prepare', activity: 'prepare', retry: { maxAttempts: 2 } }],
  });
}

function makeClock(start = START) {
  let value = start;
  return {
    now: () => value,
    advance: (ms) => { value += ms; return value; },
  };
}

class FailingStorage extends EngineeringMemoryStorage {
  constructor(seed = {}) {
    super(seed);
    this.failNext = false;
  }

  setItem(key, value) {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('disk full');
    }
    super.setItem(key, value);
  }
}

function setup({
  storage = new EngineeringMemoryStorage(),
  definitions = [definition()],
  activities = {},
  leaseMs = 1000,
  heartbeatTimeoutMs = 5000,
  audit = null,
} = {}) {
  const clock = makeClock();
  const store = new FlowStore({ storage, now: clock.now });
  const engine = new EngineeringFlowEngine({ store, definitions, activities });
  const runtime = new FlowRuntime({
    store,
    engine,
    now: clock.now,
    leaseMs,
    heartbeatTimeoutMs,
    audit,
  });
  return { clock, storage, store, engine, runtime, definitions, activities, leaseMs, heartbeatTimeoutMs };
}

function worker(id, options = {}) {
  return {
    id,
    queues: ['build'],
    concurrency: 1,
    role: 'admin',
    scopes: ['flow.worker.claim', 'flow.worker.heartbeat', 'flow.worker.shutdown'],
    ...options,
  };
}

test('child workflow creation and its parent relationship commit atomically', async () => {
  const storage = new FailingStorage();
  const definitions = [definition('flow.parent'), definition('flow.child')];
  const context = setup({ storage, definitions });
  const { runtime, engine, clock } = context;
  await engine.start({ id: 'flow-parent', type: 'flow.parent', input: {} });

  storage.failNext = true;
  await assert.rejects(
    runtime.startChildWorkflow({
      parentWorkflowId: 'flow-parent',
      childWorkflowId: 'flow-child',
      type: 'flow.child',
      role: 'admin',
    }),
    /disk full/,
  );

  // Nothing half-created survives in memory or in storage.
  assert.equal(context.store.has('flow-child'), false);
  assert.equal(runtime.store.runtime.children['flow-child'], undefined);
  assert.equal(
    runtime.workflow('flow-parent').history.some((event) => event.type === 'ChildWorkflowStarted'),
    false,
  );
  const afterFailure = JSON.parse(storage.getItem(FLOW_KEY));
  assert.equal(afterFailure.workflows['flow-child'], undefined);
  assert.equal(afterFailure.runtime.children['flow-child'], undefined);

  // A fresh runtime over the same storage sees no orphaned child either.
  const reloadedStore = new FlowStore({ storage, now: clock.now });
  const reloadedEngine = new EngineeringFlowEngine({ store: reloadedStore, definitions });
  const reloadedRuntime = new FlowRuntime({ store: reloadedStore, engine: reloadedEngine, now: clock.now });
  assert.equal(reloadedStore.has('flow-child'), false);

  const created = await reloadedRuntime.startChildWorkflow({
    parentWorkflowId: 'flow-parent',
    childWorkflowId: 'flow-child',
    type: 'flow.child',
    role: 'admin',
  });
  assert.equal(created.relationship.parentWorkflowId, 'flow-parent');
  assert.equal(created.relationship.status, 'running');
  assert.equal(created.child.workflowId, 'flow-child');

  const stored = JSON.parse(storage.getItem(FLOW_KEY));
  assert.ok(stored.workflows['flow-child'], 'the child workflow and the relationship are in one persisted document');
  assert.equal(stored.runtime.children['flow-child'].parentWorkflowId, 'flow-parent');
  assert.ok(stored.workflows['flow-parent'].history.some((event) => event.type === 'ChildWorkflowStarted'));

  // An engine with its own store is rejected rather than writing two documents.
  const otherStore = new FlowStore({ storage: new EngineeringMemoryStorage(), now: clock.now });
  const otherEngine = new EngineeringFlowEngine({ store: otherStore, definitions });
  const mismatched = new FlowRuntime({ store: reloadedStore, engine: otherEngine, now: clock.now });
  await assert.rejects(
    mismatched.startChildWorkflow({
      parentWorkflowId: 'flow-parent',
      childWorkflowId: 'flow-child-2',
      type: 'flow.child',
      role: 'admin',
    }),
    /FlowStore/,
  );
  assert.equal(reloadedStore.has('flow-child-2'), false);
  assert.equal(otherStore.has('flow-child-2'), false);
});

test('Flow authorization and administrative decisions persist to the Engineering audit log', async () => {
  const storage = new EngineeringMemoryStorage();
  const context = setup({ storage });
  const { engine, clock } = context;
  const audit = new EngineeringAuditLog({ storage, now: clock.now });
  let runtime = new FlowRuntime({ ...context, now: clock.now, audit, autoFlush: false });
  const started = await engine.start({ id: 'flow-audit', type: 'flow.worker', input: {} });
  runtime.enqueueTask({
    id: 'task-audit',
    queue: 'build',
    workflowId: started.workflowId,
    stepId: 'prepare',
    activity: 'prepare',
    role: 'admin',
  });

  assert.throws(
    () => runtime.sendSignal({ workflowId: started.workflowId, name: 'release', role: 'viewer' }),
    /Permission denied/,
  );

  // The denial is durable even though the denied call threw and rolled nothing else back.
  const store = new FlowStore({ storage, now: clock.now });
  const engineAfterReload = new EngineeringFlowEngine({ store, definitions: context.definitions });
  const auditAfterReload = new EngineeringAuditLog({ storage, now: clock.now });
  runtime = new FlowRuntime({
    ...context,
    now: clock.now,
    store,
    engine: engineAfterReload,
    audit: auditAfterReload,
    autoFlush: false,
  });

  const pendingDenials = runtime.auditEntries({ status: 'pending' })
    .filter((entry) => entry.action === 'flow.permission.denied');
  assert.equal(pendingDenials.length, 1);
  assert.equal(pendingDenials[0].outcome, 'denied');
  assert.equal(pendingDenials[0].details.reason, 'role_denied');
  assert.equal(pendingDenials[0].details.requestedAction, 'flow.signal.send');

  const withoutLog = new FlowRuntime({ ...context, now: clock.now, store, engine: engineAfterReload });
  await assert.rejects(withoutLog.flushAudit(), /audit log is required/);

  runtime.requestApproval({
    id: 'approval-audit',
    workflowId: started.workflowId,
    name: 'finalize release',
    role: 'admin',
  });
  runtime.decideApproval({
    approvalId: 'approval-audit',
    decision: 'approved',
    reason: 'budget checked',
    role: 'reviewer',
    actor: { kind: 'human', id: 'reviewer-7', name: 'Reviewer Seven' },
  });

  const flushed = await runtime.flushAudit({ audit: auditAfterReload });
  assert.ok(flushed.flushed >= 2);
  assert.equal(flushed.pending, 0);

  const records = auditAfterReload.list({});
  const denied = records.filter((record) => record.action === 'flow.permission.denied');
  assert.equal(denied.length, 1);
  assert.equal(denied[0].outcome, 'denied');
  assert.equal(denied[0].details.reason, 'role_denied');

  const granted = records.find((record) => record.action === 'flow.approval.granted');
  assert.ok(granted);
  assert.equal(granted.actor.id, 'reviewer-7');
  assert.equal(granted.details.approvalId, 'approval-audit');
  assert.equal(granted.details.reason, 'budget checked');
  assert.equal((await auditAfterReload.verify()).ok, true);

  // Flushed entries record the audit sequence and hash, and are not sent twice.
  const flushedEntry = runtime.auditEntries({ status: 'flushed' })[0];
  assert.equal(typeof flushedEntry.auditSequence, 'number');
  assert.equal(flushedEntry.auditHash, records.find((record) => record.eventId === flushedEntry.id).hash);
  const recordCount = records.length;
  const repeat = await runtime.flushAudit({ audit: auditAfterReload });
  assert.equal(repeat.flushed, 0);
  assert.equal(auditAfterReload.list({}).length, recordCount);

  // A flush interrupted after the audit write (entry still pending) does not duplicate.
  runtime.transaction(() => {
    const entry = runtime.store.runtime.audit.entries.find((item) => item.id === flushedEntry.id);
    entry.status = 'pending';
  });
  const resumed = await runtime.flushAudit({ audit: auditAfterReload });
  assert.equal(resumed.flushed, 1);
  assert.equal(auditAfterReload.list({}).length, recordCount);
  assert.equal(runtime.auditEntries({ status: 'pending' }).length, 0);
});

test('concurrent claims never double-lease a task and respect worker concurrency', async () => {
  const context = setup();
  const { runtime, engine } = context;
  const workflows = [];
  for (const id of ['flow-concurrency-a', 'flow-concurrency-b', 'flow-concurrency-c']) {
    workflows.push(await engine.start({ id, type: 'flow.worker', input: {} }));
  }
  ['task-a', 'task-b', 'task-c'].forEach((id, index) => {
    runtime.enqueueTask({
      id,
      queue: 'build',
      workflowId: workflows[index].workflowId,
      stepId: 'prepare',
      activity: 'prepare',
      idempotencyKey: `concurrency-${id}`,
      role: 'admin',
    });
  });
  runtime.registerWorker(worker('worker-1'));
  runtime.registerWorker(worker('worker-2'));

  const first = runtime.claimTask('worker-1', { queue: 'build' });
  const second = runtime.claimTask('worker-2', { queue: 'build' });
  assert.ok(first.task && second.task);
  assert.notEqual(first.task.id, second.task.id);

  const third = runtime.claimTask('worker-1', { queue: 'build' });
  assert.equal(third.task, null);
  assert.equal(third.reason, 'concurrency_exhausted');
  assert.equal(runtime.claimTask('worker-2', { queue: 'build' }).reason, 'concurrency_exhausted');

  const leased = Object.values(runtime.store.runtime.tasks)
    .filter((task) => task.status === 'leased')
    .map((task) => task.id)
    .sort();
  assert.deepEqual(leased, [first.task.id, second.task.id].sort());
  assert.equal(new Set(leased).size, 2);

  runtime.completeTask({
    workerId: 'worker-1',
    taskId: first.task.id,
    leaseToken: first.lease.token,
    result: { done: true },
  });
  assert.throws(
    () => runtime.completeTask({
      workerId: 'worker-1',
      taskId: first.task.id,
      leaseToken: first.lease.token,
      result: { done: true },
    }),
    /not leased|lease/i,
  );

  const next = runtime.claimTask('worker-1', { queue: 'build' });
  assert.equal(next.task.id, 'task-c');
  assert.equal(next.task.attempts, 1);
  assert.equal(runtime.queueDepth('build').build, 0);
  assert.equal(
    runtime.workflow(first.task.workflowId).history.filter((event) => event.type === 'ActivityCompleted').length,
    1,
  );
});

test('activity retries are bounded by maxAttempts and stop re-queueing', async () => {
  const context = setup();
  const { runtime, engine } = context;
  const started = await engine.start({ id: 'flow-retry', type: 'flow.worker', input: {} });
  runtime.enqueueTask({
    id: 'task-retry',
    queue: 'build',
    workflowId: started.workflowId,
    stepId: 'prepare',
    activity: 'prepare',
    maxAttempts: 2,
    role: 'admin',
  });
  runtime.registerWorker(worker('worker-a'));

  const first = runtime.claimTask('worker-a', { queue: 'build' });
  assert.equal(first.task.attempts, 1);
  const requeued = runtime.failTask({
    workerId: 'worker-a',
    taskId: 'task-retry',
    leaseToken: first.lease.token,
    error: { code: 'flaky', message: 'try again' },
  });
  assert.equal(requeued.status, 'queued');
  assert.equal(requeued.attempts, 1);
  assert.equal(runtime.queueDepth('build').build, 1);

  const second = runtime.claimTask('worker-a', { queue: 'build' });
  assert.equal(second.task.attempts, 2);
  const exhausted = runtime.failTask({
    workerId: 'worker-a',
    taskId: 'task-retry',
    leaseToken: second.lease.token,
    error: { code: 'flaky', message: 'still failing' },
  });
  assert.equal(exhausted.status, 'failed');
  assert.equal(exhausted.attempts, 2);
  assert.equal(runtime.queueDepth('build').build, 0);
  assert.equal(runtime.claimTask('worker-a', { queue: 'build' }).reason, 'empty');

  // Recovery never resurrects an exhausted task or exceeds the retry budget.
  const recovery = runtime.recover();
  assert.equal(recovery.leasesExpired, 0);
  assert.equal(runtime.store.runtime.tasks['task-retry'].status, 'failed');
  const history = runtime.workflow(started.workflowId).history;
  assert.equal(history.filter((event) => event.type === 'ActivityFailed').length, 2);
  assert.equal(history.filter((event) => event.type === 'ActivityRetryScheduled').length, 1);
  assert.equal(history.filter((event) => event.type === 'WorkflowFailed').length, 1);
  assert.equal(runtime.replay(started.workflowId).state, 'FAILED');

  // A non-retryable failure fails immediately even with attempts remaining.
  const other = await engine.start({ id: 'flow-retry-fatal', type: 'flow.worker', input: {} });
  runtime.enqueueTask({
    id: 'task-fatal',
    queue: 'build',
    workflowId: other.workflowId,
    stepId: 'prepare',
    activity: 'prepare',
    maxAttempts: 5,
    role: 'admin',
  });
  const claim = runtime.claimTask('worker-a', { queue: 'build' });
  const fatal = runtime.failTask({
    workerId: 'worker-a',
    taskId: 'task-fatal',
    leaseToken: claim.lease.token,
    error: { code: 'invalid_input', message: 'not retryable', retryable: false },
  });
  assert.equal(fatal.status, 'failed');
  assert.equal(fatal.attempts, 1);
  assert.equal(runtime.replay(other.workflowId).state, 'FAILED');
  assert.equal(runtime.queueDepth('build').build, 0);
});

test('activity deadlines release stale leases and bound a stalled activity', async () => {
  const context = setup();
  const { runtime, engine, clock } = context;
  const started = await engine.start({ id: 'flow-deadline', type: 'flow.worker', input: {} });
  runtime.enqueueTask({
    id: 'task-deadline',
    queue: 'build',
    workflowId: started.workflowId,
    stepId: 'prepare',
    activity: 'prepare',
    maxAttempts: 2,
    role: 'admin',
  });
  runtime.registerWorker(worker('worker-a'));
  runtime.scheduleActivityDeadline({
    id: 'deadline-1',
    workflowId: started.workflowId,
    taskId: 'task-deadline',
    delayMs: 500,
    role: 'admin',
  });
  const claimed = runtime.claimTask('worker-a', { queue: 'build' });
  assert.equal(claimed.task.status, 'leased');

  clock.advance(600);
  const recovered = runtime.recover();
  assert.equal(recovered.timersFired, 1);
  const stalled = runtime.store.runtime.tasks['task-deadline'];
  assert.equal(stalled.status, 'queued');
  assert.equal(stalled.attempts, 1);
  assert.equal(stalled.error.code, 'activity_deadline');
  assert.equal(runtime.store.runtime.leases[claimed.lease.id].status, 'activity_deadline');
  assert.ok(runtime.observer.list({ type: 'worker.lease_expired' })
    .some((event) => event.reason === 'activity_deadline'));
  assert.ok(runtime.workflow(started.workflowId).history.some(
    (event) => event.type === 'ActivityRetryScheduled' && event.data.errorCode === 'activity_deadline',
  ));
  assert.throws(
    () => runtime.heartbeatTask({
      workerId: 'worker-a',
      taskId: 'task-deadline',
      leaseToken: claimed.lease.token,
    }),
    /not leased|lease/i,
  );

  // The retry gets a fresh deadline; when that lapses too the activity fails.
  const retry = runtime.claimTask('worker-a', { queue: 'build' });
  assert.equal(retry.task.attempts, 2);
  runtime.scheduleActivityDeadline({
    id: 'deadline-2',
    workflowId: started.workflowId,
    taskId: 'task-deadline',
    delayMs: 500,
    role: 'admin',
  });
  clock.advance(600);
  assert.equal(runtime.recover().timersFired, 1);
  const failed = runtime.store.runtime.tasks['task-deadline'];
  assert.equal(failed.status, 'failed');
  assert.equal(failed.attempts, 2);
  assert.equal(runtime.queueDepth('build').build, 0);
  assert.equal(runtime.replay(started.workflowId).state, 'FAILED');
  assert.ok(runtime.workflow(started.workflowId).history.some((event) => event.type === 'WorkflowFailed'));
  assert.equal(runtime.claimTask('worker-a', { queue: 'build' }).reason, 'empty');
});
