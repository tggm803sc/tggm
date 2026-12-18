import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FLOW_HISTORY_FORMAT,
  EngineeringFlowEngine,
  FlowRuntime,
  FlowStore,
  createPulseAdapter,
  createSentinelAdapter,
  createWorkflowDefinition,
} from '../src/engineering/flow/index.js';
import { EngineeringMemoryStorage } from '../src/engineering/storage.js';

const START = Date.UTC(2026, 10, 28, 10, 0, 0);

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

function setup({
  definitions = [definition()],
  activities = {},
  leaseMs = 1000,
  heartbeatTimeoutMs = 5000,
  observers = [],
} = {}) {
  const clock = makeClock();
  const storage = new EngineeringMemoryStorage();
  const store = new FlowStore({ storage, now: clock.now });
  const engine = new EngineeringFlowEngine({ store, definitions, activities });
  const runtime = new FlowRuntime({
    store,
    engine,
    now: clock.now,
    leaseMs,
    heartbeatTimeoutMs,
    observers,
  });
  return { clock, storage, store, engine, runtime, definitions, activities, leaseMs, heartbeatTimeoutMs };
}

function reload(context, { observers = [] } = {}) {
  const store = new FlowStore({ storage: context.storage, now: context.clock.now });
  const engine = new EngineeringFlowEngine({
    store,
    definitions: context.definitions,
    activities: context.activities,
  });
  const runtime = new FlowRuntime({
    store,
    engine,
    now: context.clock.now,
    leaseMs: context.leaseMs,
    heartbeatTimeoutMs: context.heartbeatTimeoutMs,
    observers,
  });
  return { ...context, store, engine, runtime };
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

test('two competing workers: one claim, duplicate delivery is inert, lease expiry recovers to the other worker', async () => {
  let calls = 0;
  const context = setup({
    definitions: [definition('flow.worker')],
    activities: {
      prepare: async () => {
        calls += 1;
        return { prepared: true };
      },
    },
  });
  const { runtime, engine, clock } = context;
  const started = await engine.start({ id: 'flow-worker', type: 'flow.worker', input: {} });

  const enqueued = runtime.enqueueTask({
    id: 'task-1',
    queue: 'build',
    workflowId: started.workflowId,
    stepId: 'prepare',
    activity: 'prepare',
    idempotencyKey: 'delivery-1',
    maxAttempts: 2,
    role: 'admin',
  });
  assert.equal(enqueued.duplicate, false);
  runtime.registerWorker(worker('worker-a'));
  runtime.registerWorker(worker('worker-b'));

  const first = runtime.claimTask('worker-a', { queue: 'build' });
  assert.equal(first.task.id, 'task-1');
  assert.equal(first.task.attempts, 1);
  assert.equal(first.lease.status, 'active');

  const second = runtime.claimTask('worker-b', { queue: 'build' });
  assert.equal(second.task, null);
  assert.equal(second.reason, 'empty');

  const duplicate = runtime.enqueueTask({
    id: 'task-1',
    queue: 'build',
    workflowId: started.workflowId,
    stepId: 'prepare',
    activity: 'prepare',
    idempotencyKey: 'delivery-1',
    role: 'admin',
  });
  assert.equal(duplicate.duplicate, true);
  assert.equal(runtime.queueDepth('build').build, 0);

  clock.advance(1500);
  const recovered = runtime.recover();
  assert.equal(recovered.leasesExpired, 1);
  assert.equal(runtime.workerHealth('worker-a')[0].activeLeases, 0);

  const replacement = runtime.claimTask('worker-b', { queue: 'build' });
  assert.equal(replacement.task.id, 'task-1');
  assert.equal(replacement.task.attempts, 2);

  assert.throws(
    () => runtime.completeTask({
      workerId: 'worker-a',
      taskId: 'task-1',
      leaseToken: first.lease.token,
      result: { stale: true },
    }),
    /not leased|lease/i,
  );
  runtime.completeTask({
    workerId: 'worker-b',
    taskId: 'task-1',
    leaseToken: replacement.lease.token,
    result: { prepared: true },
  });

  const view = runtime.replay(started.workflowId);
  assert.deepEqual(view.completedStepIds, ['prepare']);
  assert.equal(runtime.workerHealth('worker-b')[0].activeLeases, 0);

  await engine.run(started.workflowId);
  assert.equal(calls, 0, 'completed work must not execute again when the engine resumes');
  assert.equal(runtime.replay(started.workflowId).state, 'COMPLETED');
  assert.ok(runtime.observer.list({ type: 'worker.lease_expired' }).length >= 1);
  assert.ok(runtime.events({ type: 'task.completed' }).length >= 1);
});

test('worker heartbeat renews leases, stale workers are released and shutdown is graceful', async () => {
  const context = setup();
  const { runtime, engine, clock } = context;
  const started = await engine.start({ id: 'flow-heartbeat', type: 'flow.worker', input: {} });
  runtime.enqueueTask({
    id: 'task-heartbeat',
    queue: 'build',
    workflowId: started.workflowId,
    stepId: 'prepare',
    activity: 'prepare',
    idempotencyKey: 'heartbeat-1',
    role: 'admin',
  });
  runtime.registerWorker(worker('worker-a'));
  const claimed = runtime.claimTask('worker-a', { queue: 'build' });

  clock.advance(700);
  const heartbeat = runtime.heartbeat('worker-a');
  assert.equal(heartbeat.renewed, 1);
  assert.ok(Date.parse(runtime.workerHealth('worker-a')[0].lastHeartbeatAt) > START);

  clock.advance(600);
  const taskHeartbeat = runtime.heartbeatTask({
    workerId: 'worker-a',
    taskId: 'task-heartbeat',
    leaseToken: claimed.lease.token,
  });
  assert.ok(Date.parse(taskHeartbeat.expiresAt) > clock.now());

  clock.advance(6000);
  const stale = runtime.recover();
  assert.equal(stale.workersStale, 1);
  assert.equal(runtime.workerHealth('worker-a')[0].status, 'offline');

  runtime.registerWorker(worker('worker-b'));
  const recoveredClaim = runtime.claimTask('worker-b', { queue: 'build' });
  assert.equal(recoveredClaim.task.id, 'task-heartbeat');
  assert.equal(recoveredClaim.task.attempts, 2);
  runtime.completeTask({
    workerId: 'worker-b',
    taskId: 'task-heartbeat',
    leaseToken: recoveredClaim.lease.token,
    result: { recoveredBy: 'worker-b' },
  });

  const shutdown = runtime.shutdownWorker('worker-a');
  assert.equal(shutdown.worker.status, 'offline');
  assert.equal(shutdown.released, 0);
});

test('durable timers reconcile after restart, cancel cleanly and deduplicate recurring firings', async () => {
  const context = setup();
  const { runtime, engine, clock } = context;
  const started = await engine.start({ id: 'flow-timer', type: 'flow.worker', input: {} });

  const scheduled = runtime.scheduleTimer({
    id: 'timer-sleep',
    workflowId: started.workflowId,
    kind: 'sleep',
    delayMs: 100,
    role: 'admin',
  });
  assert.equal(scheduled.duplicate, false);
  assert.equal(runtime.replay(started.workflowId).state, 'WAITING');
  assert.equal(runtime.scheduleTimer({
    id: 'timer-sleep',
    workflowId: started.workflowId,
    delayMs: 100,
    role: 'admin',
  }).duplicate, true);

  const cancelled = runtime.scheduleTimer({
    id: 'timer-cancel',
    workflowId: started.workflowId,
    delayMs: 100,
    role: 'admin',
  });
  assert.equal(cancelled.duplicate, false);
  runtime.cancelTimer('timer-cancel', { role: 'admin' });

  clock.advance(150);
  const restarted = reload(context);
  const recovered = restarted.runtime.recover();
  assert.equal(recovered.timersFired, 1);
  assert.equal(restarted.runtime.workflow(started.workflowId).history.some((event) => event.type === 'TimerFired'), true);
  assert.equal(restarted.runtime.replay(started.workflowId).state, 'RUNNING');
  assert.equal(restarted.runtime.recover().timersFired, 0);
  assert.equal(restarted.runtime.store.runtime.timers['timer-cancel'].status, 'cancelled');

  const recurring = restarted.runtime.scheduleTimer({
    id: 'timer-recurring',
    workflowId: started.workflowId,
    kind: 'recurring',
    delayMs: 100,
    intervalMs: 100,
    role: 'admin',
  });
  assert.equal(recurring.duplicate, false);
  clock.advance(150);
  restarted.runtime.recover();
  const recurringTimer = restarted.runtime.store.runtime.timers['timer-recurring'];
  assert.equal(recurringTimer.status, 'scheduled');
  assert.ok(Date.parse(recurringTimer.fireAt) > clock.now());
  assert.ok(restarted.runtime.events({ type: 'timer.fired' }).length >= 2);
});

test('approvals survive reload, reject unauthorized decisions and expire durably', async () => {
  const context = setup();
  const { runtime, engine, clock } = context;
  const started = await engine.start({ id: 'flow-approval', type: 'flow.worker', input: {} });
  const requested = runtime.requestApproval({
    id: 'approval-1',
    workflowId: started.workflowId,
    name: 'deploy',
    timeoutMs: 1000,
    role: 'admin',
  });
  assert.equal(requested.approval.status, 'pending');
  assert.equal(runtime.replay(started.workflowId).state, 'WAITING');

  const restarted = reload(context);
  assert.equal(restarted.runtime.store.runtime.approvals['approval-1'].status, 'pending');
  assert.throws(
    () => restarted.runtime.decideApproval({
      approvalId: 'approval-1',
      decision: 'approved',
      role: 'viewer',
    }),
    /Permission denied/,
  );
  const approved = restarted.runtime.decideApproval({
    approvalId: 'approval-1',
    decision: 'approved',
    role: 'reviewer',
    actor: { kind: 'human', id: 'reviewer-1', name: 'Reviewer' },
  });
  assert.equal(approved.status, 'approved');
  assert.equal(restarted.runtime.replay(started.workflowId).state, 'RUNNING');

  const expiring = restarted.runtime.requestApproval({
    id: 'approval-expiring',
    workflowId: started.workflowId,
    name: 'ship',
    timeoutMs: 10,
    role: 'admin',
  });
  assert.equal(expiring.approval.status, 'pending');
  clock.advance(20);
  const recovery = restarted.runtime.recover();
  assert.equal(recovery.approvalsExpired, 1);
  assert.equal(restarted.runtime.store.runtime.approvals['approval-expiring'].status, 'expired');

  const waiting = await restarted.engine.start({ id: 'flow-cancel-waiting', type: 'flow.worker', input: {} });
  restarted.runtime.requestApproval({
    id: 'approval-cancel',
    workflowId: waiting.workflowId,
    name: 'manual-review',
    role: 'admin',
  });
  restarted.runtime.cancelWorkflow(waiting.workflowId, { role: 'admin' });
  assert.equal(restarted.runtime.store.runtime.approvals['approval-cancel'].status, 'cancelled');
  assert.equal(restarted.runtime.replay(waiting.workflowId).state, 'CANCELLED');
});

test('signals are correlated, deduplicated and consumed durably', async () => {
  const context = setup();
  const { runtime, engine } = context;
  const started = await engine.start({ id: 'flow-signal', type: 'flow.worker', input: {} });
  const first = runtime.sendSignal({
    workflowId: started.workflowId,
    name: 'release.ready',
    correlationId: 'corr-1',
    payload: { build: 7 },
    role: 'admin',
  });
  const duplicate = runtime.sendSignal({
    workflowId: started.workflowId,
    id: 'another-signal',
    name: 'release.ready',
    correlationId: 'corr-1',
    payload: { build: 7 },
    role: 'admin',
  });
  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.signal.id, first.signal.id);
  assert.equal(runtime.workflow(started.workflowId).history.filter((event) => event.type === 'SignalReceived').length, 1);

  const consumed = runtime.consumeSignal(first.signal.id, { role: 'admin' });
  assert.equal(consumed.consumed, true);
  assert.equal(runtime.store.runtime.signals[first.signal.id].status, 'consumed');
});

test('child workflow failure is durable and propagates to the parent', async () => {
  const context = setup({
    definitions: [definition('flow.parent'), definition('flow.child')],
  });
  const { runtime, engine } = context;
  const parent = await engine.start({ id: 'flow-parent', type: 'flow.parent', input: {} });
  const child = await runtime.startChildWorkflow({
    parentWorkflowId: parent.workflowId,
    childWorkflowId: 'flow-child',
    type: 'flow.child',
    input: { nested: true },
    role: 'admin',
  });
  assert.equal(child.relationship.status, 'running');
  assert.equal(runtime.store.runtime.children['flow-child'].parentWorkflowId, 'flow-parent');

  const finished = runtime.finishChildWorkflow({
    parentWorkflowId: 'flow-parent',
    childWorkflowId: 'flow-child',
    status: 'failed',
    error: { code: 'child_rejected', message: 'Child could not finish.' },
    role: 'admin',
  });
  assert.equal(finished.status, 'failed');
  assert.equal(runtime.replay(parent.workflowId).state, 'FAILED');
  const history = runtime.workflow(parent.workflowId).history;
  assert.ok(history.some((event) => event.type === 'ChildWorkflowStarted'));
  assert.ok(history.some((event) => event.type === 'ChildWorkflowFailed'));
  assert.ok(history.some((event) => event.type === 'WorkflowFailed'));
});

test('saga compensation runs in reverse order, reports partial rollback and resumes failed compensation', async () => {
  const context = setup();
  const { runtime, engine } = context;
  const started = await engine.start({ id: 'flow-saga', type: 'flow.worker', input: {} });
  runtime.createSaga({
    id: 'saga-1',
    workflowId: started.workflowId,
    steps: [
      { stepId: 'a', activity: 'doA', compensationActivity: 'undoA' },
      { stepId: 'b', activity: 'doB', compensationActivity: 'undoB' },
    ],
    role: 'admin',
  });
  runtime.recordForwardStep({ sagaId: 'saga-1', stepId: 'a', role: 'admin' });
  runtime.recordForwardStep({ sagaId: 'saga-1', stepId: 'b', role: 'admin' });

  const calls = [];
  let undoBFails = 1;
  const activities = {
    undoA: async () => { calls.push('undoA'); return { rolledBack: 'a' }; },
    undoB: async () => {
      calls.push('undoB');
      if (undoBFails > 0) {
        undoBFails -= 1;
        throw Object.assign(new Error('compensation interrupted'), { code: 'interrupted' });
      }
      return { rolledBack: 'b' };
    },
  };

  const partial = await runtime.compensateSaga({ sagaId: 'saga-1', activities, role: 'admin' });
  assert.deepEqual(calls, ['undoB', 'undoA']);
  assert.equal(partial.status, 'partial');
  assert.equal(partial.partial, true);
  assert.deepEqual(partial.compensatedSteps, ['a']);
  assert.deepEqual(partial.uncompensatedSteps, ['b']);

  const resumed = await runtime.resumeCompensation({ sagaId: 'saga-1', activities, role: 'admin' });
  assert.deepEqual(calls, ['undoB', 'undoA', 'undoB']);
  assert.equal(resumed.status, 'compensated');
  assert.equal(resumed.partial, false);
  assert.deepEqual(resumed.compensatedSteps, ['a', 'b']);
  assert.deepEqual(resumed.uncompensatedSteps, []);
  assert.ok(runtime.workflow(started.workflowId).history.some((event) => event.type === 'CompensationFailed'));
  assert.ok(runtime.workflow(started.workflowId).history.some((event) => event.type === 'CompensationCompleted'));
});

test('worker scopes and workflow permissions are default-deny', async () => {
  const context = setup();
  const { runtime, engine } = context;
  const started = await engine.start({ id: 'flow-security', type: 'flow.worker', input: {} });
  runtime.enqueueTask({
    id: 'task-security',
    queue: 'build',
    workflowId: started.workflowId,
    stepId: 'prepare',
    activity: 'prepare',
    idempotencyKey: 'security-1',
    role: 'admin',
  });
  runtime.registerWorker(worker('worker-unscoped', {
    role: 'operator',
    registrationRole: 'admin',
    scopes: [],
  }));
  assert.throws(
    () => runtime.claimTask('worker-unscoped', { queue: 'build' }),
    /Permission denied/,
  );
  assert.ok(runtime.observer.list({ type: 'security.denied' }).length >= 1);
  assert.throws(
    () => runtime.registerWorker(worker('viewer-worker', { role: 'viewer' })),
    /Permission denied/,
  );
  assert.throws(
    () => runtime.sendSignal({
      workflowId: started.workflowId,
      name: 'untrusted',
      role: 'viewer',
    }),
    /Permission denied/,
  );

  runtime.registerWorker(worker('worker-scoped', {
    role: 'operator',
    registrationRole: 'admin',
    scopes: ['flow.worker.claim'],
  }));
  const claimed = runtime.claimTask('worker-scoped', { queue: 'build' });
  assert.equal(claimed.task.id, 'task-security');
});

test('corrupted timer and queue records fail safely without being rewritten', () => {
  const runtimeBase = {
    format: 'tgg-engineering-flow-runtime',
    version: 1,
    workers: {},
    queues: { broken: { name: 'broken', taskIds: 'not-an-array' } },
    tasks: {},
    leases: {},
    timers: {},
    signals: {},
    approvals: {},
    children: {},
    sagas: {},
    events: [],
  };
  const queueStorage = new EngineeringMemoryStorage({
    'tgg-engineering-flow:v1': JSON.stringify({
      format: FLOW_HISTORY_FORMAT,
      version: 1,
      workflows: {},
      runtime: runtimeBase,
    }),
  });
  const queueStore = new FlowStore({ storage: queueStorage });
  const queueRuntime = new FlowRuntime({ store: queueStore });
  assert.equal(queueRuntime.runtimeError.code, 'invalid_flow_runtime');
  assert.throws(() => queueRuntime.queueDepth(), /queue|invalid/i);
  assert.ok(queueStorage.getItem('tgg-engineering-flow:v1').includes('not-an-array'));

  const timerRuntime = {
    ...runtimeBase,
    queues: {},
    timers: {
      bad: { id: 'bad', workflowId: 'missing', kind: 'sleep', status: 'scheduled', fireAt: 'not-a-date' },
    },
  };
  const timerStorage = new EngineeringMemoryStorage({
    'tgg-engineering-flow:v1': JSON.stringify({
      format: FLOW_HISTORY_FORMAT,
      version: 1,
      workflows: {},
      runtime: timerRuntime,
    }),
  });
  const timerStore = new FlowStore({ storage: timerStorage });
  const timerService = new FlowRuntime({ store: timerStore });
  assert.equal(timerService.runtimeError.code, 'invalid_flow_runtime');
  assert.throws(() => timerService.recover(), /timer|invalid/i);
  assert.ok(timerStorage.getItem('tgg-engineering-flow:v1').includes('not-a-date'));
});

test('runtime emits structured lifecycle, queue, worker, timer and recovery events', async () => {
  const seen = [];
  const pulse = [];
  const sentinel = [];
  const context = setup({
    observers: [
      (event) => seen.push(event),
      createPulseAdapter({ emit: (event) => pulse.push(event) }),
      createSentinelAdapter({ emit: (event) => sentinel.push(event) }),
    ],
  });
  const { runtime, engine } = context;
  const started = await engine.start({ id: 'flow-observe', type: 'flow.worker', input: {} });
  runtime.registerWorker(worker('worker-observe'));
  runtime.enqueueTask({
    id: 'task-observe',
    queue: 'build',
    workflowId: started.workflowId,
    stepId: 'prepare',
    activity: 'prepare',
    idempotencyKey: 'observe-1',
    role: 'admin',
  });
  runtime.claimTask('worker-observe', { queue: 'build' });
  runtime.scheduleTimer({
    id: 'timer-observe',
    workflowId: started.workflowId,
    delayMs: 1,
    role: 'admin',
  });
  runtime.recover();

  assert.ok(seen.some((event) => event.type === 'worker.registered'));
  assert.ok(seen.some((event) => event.type === 'task.enqueued'));
  assert.ok(seen.some((event) => event.type === 'worker.task_claimed'));
  assert.ok(seen.some((event) => event.type === 'timer.scheduled'));
  assert.ok(seen.some((event) => event.type === 'runtime.recovered'));
  assert.ok(runtime.events({ type: 'task.enqueued' }).length >= 1);
  assert.ok(pulse.some((event) => event.type.startsWith('pulse.flow.')));
  assert.ok(sentinel.some((event) => event.type.startsWith('sentinel.flow.')));
});
