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

function setup({
  storage = new EngineeringMemoryStorage(),
  clock = makeClock(),
  audit = null,
  autoFlush = true,
  flushRetryDelayMs = 5,
  maxAuditFlushAttempts = 5,
} = {}) {
  const store = new FlowStore({ storage, now: clock.now });
  const engine = new EngineeringFlowEngine({ store, definitions: [definition()], activities: {} });
  const runtime = new FlowRuntime({
    store,
    engine,
    now: clock.now,
    audit,
    autoFlush,
    flushRetryDelayMs,
    maxAuditFlushAttempts,
  });
  return { clock, storage, store, engine, runtime };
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

function denySignal(runtime, workflowId, name = 'release') {
  return assert.throws(
    () => runtime.sendSignal({ workflowId, name, role: 'viewer' }),
    /Permission denied/,
  );
}

test('pending decisions reach the audit log automatically and routine allows stay out of the chain', async () => {
  const storage = new EngineeringMemoryStorage();
  const clock = makeClock();
  const log = new EngineeringAuditLog({ storage, now: clock.now });
  const context = setup({ storage, clock, audit: log });
  const { runtime, engine } = context;
  const started = await engine.start({ id: 'flow-auto', type: 'flow.worker', input: {} });

  runtime.enqueueTask({
    id: 'task-auto',
    queue: 'build',
    workflowId: started.workflowId,
    stepId: 'prepare',
    activity: 'prepare',
    role: 'admin',
  });
  runtime.requestApproval({
    id: 'approval-auto',
    workflowId: started.workflowId,
    name: 'ship release',
    role: 'admin',
  });
  denySignal(runtime, started.workflowId);

  // No manual flush: delivery happens on its own.
  const idle = await runtime.whenAuditIdle();
  assert.equal(idle.delivered, true);
  assert.equal(idle.pending, 0);

  const records = log.list({});
  const denied = records.filter((record) => record.action === 'flow.permission.denied');
  assert.equal(denied.length, 1);
  assert.equal(denied[0].outcome, 'denied');
  assert.equal(typeof denied[0].eventId, 'string');
  assert.ok(records.some(
    (record) => record.action === 'flow.permission.allowed'
      && record.details.requestedAction === 'flow.workflow.modify',
  ));
  assert.equal(runtime.auditEntries({ status: 'pending' }).length, 0);
  assert.equal((await log.verify()).ok, true);

  // Routine worker allows do not add rows; administrative rows still do.
  const beforeRoutine = log.list({}).length;
  runtime.registerWorker(worker('worker-auto'));
  const claimed = runtime.claimTask('worker-auto', { queue: 'build' });
  assert.equal(claimed.task.id, 'task-auto');
  runtime.heartbeat('worker-auto');
  runtime.heartbeatTask({
    workerId: 'worker-auto',
    taskId: claimed.task.id,
    leaseToken: claimed.lease.token,
  });
  runtime.completeTask({
    workerId: 'worker-auto',
    taskId: claimed.task.id,
    leaseToken: claimed.lease.token,
    result: { done: true },
  });
  const afterRoutine = await runtime.whenAuditIdle();
  assert.equal(afterRoutine.delivered, true);

  const routineRows = log.list({}).slice(beforeRoutine)
    .filter((record) => ['flow.worker.claim', 'flow.worker.heartbeat'].includes(record.details?.requestedAction));
  assert.deepEqual(routineRows, []);
  assert.ok(log.list({}).slice(beforeRoutine).some((record) => record.action === 'flow.worker.registered'));

  // A denied routine action is still audited.
  runtime.registerWorker({
    ...worker('worker-unscoped'),
    id: 'worker-unscoped',
    role: 'operator',
    registrationRole: 'admin',
    scopes: [],
  });
  assert.throws(() => runtime.claimTask('worker-unscoped', { queue: 'build' }), /Permission denied/);
  await runtime.whenAuditIdle();
  assert.ok(log.list({}).some(
    (record) => record.action === 'flow.permission.denied'
      && record.details.requestedAction === 'flow.worker.claim'
      && record.details.reason === 'scope_denied',
  ));
  assert.equal((await log.verify()).ok, true);
});

test('a flush interrupted between the audit append and outbox settlement reconciles on restart', async () => {
  const storage = new EngineeringMemoryStorage();
  const clock = makeClock();
  const real = new EngineeringAuditLog({ storage, now: clock.now });
  const crashy = {
    append: async (record) => {
      await real.append(record);
      throw new Error('runtime exited before settlement');
    },
    list: (options) => real.list(options),
  };
  const context = setup({ storage, clock, audit: crashy, flushRetryDelayMs: 1, maxAuditFlushAttempts: 1 });
  const started = await context.engine.start({ id: 'flow-crash', type: 'flow.worker', input: {} });
  denySignal(context.runtime, started.workflowId);

  const stalled = await context.runtime.whenAuditIdle();
  assert.equal(stalled.delivered, false);
  assert.equal(stalled.stalled, true);
  const pendingEntry = context.runtime.auditEntries({ status: 'pending' })[0];
  assert.equal(pendingEntry.flushAttempts, 1);
  assert.match(pendingEntry.lastFlushError.message, /before settlement/);
  assert.equal(real.list({}).filter((record) => record.eventId === pendingEntry.id).length, 1);

  // Restart with a working sink: the record already in the chain is reused.
  const restartedLog = new EngineeringAuditLog({ storage, now: clock.now });
  const restarted = setup({ storage, clock, audit: restartedLog });
  const idle = await restarted.runtime.whenAuditIdle();
  assert.equal(idle.delivered, true);

  const records = restartedLog.list({});
  assert.equal(records.length, 1, 'the re-flush must not append a duplicate audit record');
  assert.equal(records[0].eventId, pendingEntry.id);
  const settled = restarted.runtime.auditEntries()[0];
  assert.equal(settled.status, 'flushed');
  assert.equal(settled.auditSequence, records[0].sequence);
  assert.equal(settled.auditHash, records[0].hash);
  assert.equal((await restartedLog.verify()).ok, true);
});

test('decisions wait durably without an audit sink and are delivered after recovery', async () => {
  const storage = new EngineeringMemoryStorage();
  const clock = makeClock();
  const context = setup({ storage, clock, audit: null });
  const started = await context.engine.start({ id: 'flow-offline', type: 'flow.worker', input: {} });
  denySignal(context.runtime, started.workflowId);

  const idle = await context.runtime.whenAuditIdle();
  assert.equal(idle.delivered, false);
  assert.equal(idle.pending, 1);
  await assert.rejects(context.runtime.flushAudit(), /audit log is required/);

  const persisted = JSON.parse(storage.getItem(FLOW_KEY));
  assert.equal(persisted.runtime.audit.entries.length, 1);
  assert.equal(persisted.runtime.audit.entries[0].status, 'pending');

  const log = new EngineeringAuditLog({ storage, now: clock.now });
  const restarted = setup({ storage, clock, audit: log });
  const afterRestart = await restarted.runtime.whenAuditIdle();
  assert.equal(afterRestart.delivered, true);

  const records = log.list({});
  assert.equal(records.length, 1);
  assert.equal(records[0].action, 'flow.permission.denied');
  assert.equal(records[0].outcome, 'denied');
  assert.equal(records[0].details.reason, 'role_denied');
  assert.equal(restarted.runtime.auditEntries()[0].status, 'flushed');
  assert.equal((await log.verify()).ok, true);
});

test('a transient audit-storage failure is retried automatically until delivery succeeds', async () => {
  const storage = new EngineeringMemoryStorage();
  const clock = makeClock();
  const real = new EngineeringAuditLog({ storage, now: clock.now });
  let failuresLeft = 2;
  const flaky = {
    append: async (record) => {
      if (failuresLeft > 0) {
        failuresLeft -= 1;
        throw Object.assign(new Error('audit storage offline'), { code: 'audit_storage_unavailable' });
      }
      return real.append(record);
    },
    list: (options) => real.list(options),
  };
  const context = setup({ storage, clock, audit: flaky, flushRetryDelayMs: 5, maxAuditFlushAttempts: 5 });
  const started = await context.engine.start({ id: 'flow-flaky', type: 'flow.worker', input: {} });
  denySignal(context.runtime, started.workflowId);

  const idle = await context.runtime.whenAuditIdle({ timeoutMs: 3000 });
  assert.equal(idle.delivered, true);
  assert.equal(idle.failures, 0);
  assert.equal(idle.stalled, false);

  assert.equal(real.list({}).length, 1);
  const entry = context.runtime.auditEntries()[0];
  assert.equal(entry.status, 'flushed');
  assert.equal(entry.flushAttempts, 2);
  assert.equal(entry.lastFlushError.code, 'audit_storage_unavailable');
  assert.equal((await real.verify()).ok, true);
});

test('concurrent flush requests deliver each decision exactly once', async () => {
  const storage = new EngineeringMemoryStorage();
  const clock = makeClock();
  const real = new EngineeringAuditLog({ storage, now: clock.now });
  const slow = {
    append: async (record) => {
      await new Promise((resolve) => { setTimeout(resolve, 10); });
      return real.append(record);
    },
    list: (options) => real.list(options),
  };
  const context = setup({ storage, clock, audit: slow, autoFlush: false });
  const started = await context.engine.start({ id: 'flow-multi', type: 'flow.worker', input: {} });
  denySignal(context.runtime, started.workflowId, 'first');
  denySignal(context.runtime, started.workflowId, 'second');

  const results = await Promise.all([
    context.runtime.flushAudit(),
    context.runtime.flushAudit(),
    context.runtime.flushAudit(),
  ]);
  assert.equal(results.reduce((total, result) => total + result.flushed, 0), 2);

  const records = real.list({});
  assert.equal(records.length, 2);
  assert.equal(new Set(records.map((record) => record.eventId)).size, 2);
  assert.equal(context.runtime.auditEntries({ status: 'pending' }).length, 0);
  assert.equal((await real.verify()).ok, true);
});

test('shutdown attempts a final delivery and never discards pending decisions', async () => {
  const storage = new EngineeringMemoryStorage();
  const clock = makeClock();
  const offline = {
    append: async () => { throw new Error('audit chain unavailable'); },
    list: () => [],
  };
  const context = setup({ storage, clock, audit: offline, autoFlush: false });
  const started = await context.engine.start({ id: 'flow-shutdown', type: 'flow.worker', input: {} });
  denySignal(context.runtime, started.workflowId);

  const shutdown = await context.runtime.shutdown();
  assert.equal(shutdown.flushed, 0);
  assert.equal(shutdown.pending, 1);
  assert.equal(shutdown.durable, true);
  assert.equal(shutdown.closed, false);
  assert.match(shutdown.error, /audit chain unavailable/);

  const persisted = JSON.parse(storage.getItem(FLOW_KEY));
  assert.equal(persisted.runtime.audit.entries.length, 1);
  assert.equal(persisted.runtime.audit.entries[0].status, 'pending');
  assert.equal(persisted.runtime.audit.entries[0].flushAttempts, 1);
  assert.equal(context.runtime.auditEntries({ status: 'pending' }).length, 1);

  const log = new EngineeringAuditLog({ storage, now: clock.now });
  const restarted = setup({ storage, clock, audit: log });
  const idle = await restarted.runtime.whenAuditIdle();
  assert.equal(idle.delivered, true);
  assert.equal(log.list({}).length, 1);
  assert.equal((await log.verify()).ok, true);

  denySignal(restarted.runtime, started.workflowId, 'after-restart');
  const clean = await restarted.runtime.shutdown();
  assert.ok(clean.flushed >= 1);
  assert.equal(clean.pending, 0);
  assert.equal(clean.closed, true);
  assert.equal(log.list({}).length, 2);
  assert.equal((await log.verify()).ok, true);
});

test('malformed outbox data fails safely without rewriting storage', async () => {
  const malformed = JSON.stringify({
    format: 'tgg-engineering-flow-history',
    version: 1,
    workflows: {},
    runtime: {
      format: 'tgg-engineering-flow-runtime',
      version: 1,
      workers: {},
      queues: {},
      tasks: {},
      leases: {},
      timers: {},
      signals: {},
      approvals: {},
      children: {},
      sagas: {},
      audit: { format: 'tgg-engineering-flow-audit', version: 1, entries: 'not-an-array' },
      events: [],
    },
  });
  const storage = new EngineeringMemoryStorage({ [FLOW_KEY]: malformed });
  const log = new EngineeringAuditLog({ storage });
  const store = new FlowStore({ storage });
  const runtime = new FlowRuntime({ store, audit: log });

  assert.equal(runtime.runtimeError.code, 'invalid_flow_runtime');
  assert.throws(() => runtime.auditEntries(), /audit|invalid/i);
  await assert.rejects(runtime.flushAudit(), /audit|invalid/i);
  assert.equal(runtime.scheduleAuditFlush(), false);
  assert.equal(runtime.pendingAuditCount(), 0);
  assert.equal(storage.getItem(FLOW_KEY), malformed);
});
