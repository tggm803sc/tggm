import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FLOW_HISTORY_FORMAT,
  FLOW_STORAGE_KEY,
  EngineeringFlowEngine,
  FlowStore,
  createFlowEvent,
  createWorkflowDefinition,
  replayWorkflow,
} from '../src/engineering/flow/index.js';
import { EngineeringMemoryStorage } from '../src/engineering/storage.js';

function definition() {
  return createWorkflowDefinition({
    type: 'release.pipeline',
    version: 1,
    steps: [
      { id: 'prepare', activity: 'prepare', retry: { maxAttempts: 2 } },
      { id: 'build', activity: 'build', retry: { maxAttempts: 2 } },
      { id: 'verify', activity: 'verify', retry: { maxAttempts: 2 } },
      { id: 'ship', activity: 'ship', retry: { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 2 } },
    ],
  });
}

function recorder() {
  const calls = new Map();
  const keys = new Map();
  return {
    calls,
    keys,
    async record(step, context) {
      calls.set(step, (calls.get(step) || 0) + 1);
      if (!keys.has(step)) keys.set(step, []);
      keys.get(step).push(context.idempotencyKey);
      return { step, attempt: context.attempt };
    },
  };
}

test('Flow definitions are versioned, serializable and reject duplicate steps', async () => {
  const def = definition();
  assert.equal(def.format, 'tgg-engineering-flow-definition');
  assert.equal(def.version, 1);
  assert.equal(def.steps.length, 4);
  assert.deepEqual(def.steps[3].retry, { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 2 });

  assert.throws(
    () => createWorkflowDefinition({
      type: 'release.pipeline',
      version: 1,
      steps: [
        { id: 'same', activity: 'one' },
        { id: 'same', activity: 'two' },
      ],
    }),
    /Duplicate workflow step/,
  );
  assert.throws(
    () => createWorkflowDefinition({ type: 'Not Valid', steps: [{ id: 'one', activity: 'one' }] }),
    /lowercase/,
  );
  assert.throws(
    () => createFlowEvent({
      workflowId: 'flow-1',
      sequence: 1,
      type: 'ActivityExploded',
      data: {},
    }),
    /Unknown Flow event type/,
  );

  const engine = new EngineeringFlowEngine({ definitions: [def] });
  assert.throws(
    () => engine.registerDefinition({
      ...def,
      steps: [{ id: 'other', activity: 'other' }],
    }),
    /already registered with different steps/,
  );
  await assert.rejects(
    () => engine.start({ type: 'release.pipeline', version: 99 }),
    /No Flow definition is registered/,
  );
});

test('workflow history persists, reloads and replays deterministically', async () => {
  const storage = new EngineeringMemoryStorage();
  const def = definition();
  let clock = Date.UTC(2026, 10, 28, 9, 0, 0);
  const engine = new EngineeringFlowEngine({
    storage,
    definitions: [def],
    now: () => {
      clock += 1000;
      return clock;
    },
  });

  const started = await engine.start({
    id: 'flow-release-1',
    type: def.type,
    version: def.version,
    projectId: 'engineering-project-alpha',
    input: { release: 'alpha', dryRun: true },
    actor: { kind: 'human', id: 'local-owner', name: 'Local owner' },
  });
  assert.equal(started.state, 'CREATED');
  assert.equal(started.historyCount, 1);
  assert.equal(started.completedStepIds.length, 0);

  const stored = new FlowStore({ storage });
  const record = stored.get('flow-release-1');
  assert.equal(record.history.length, 1);
  assert.equal(record.history[0].type, 'WorkflowStarted');
  assert.equal(record.history[0].sequence, 1);
  assert.equal(record.history[0].previousEventId, null);
  assert.equal(record.history[0].data.definition.type, def.type);

  const rehydrated = new EngineeringFlowEngine({ storage, definitions: [def] });
  assert.equal(rehydrated.store.loadError, null);
  const replayed = rehydrated.replay('flow-release-1');
  assert.equal(replayed.state, 'CREATED');
  assert.deepEqual(replayed.input, { release: 'alpha', dryRun: true });
  assert.equal(replayed.definition.steps[0].id, 'prepare');
  assert.equal(replayed.historyCount, 1);
  assert.deepEqual(rehydrated.list().map((workflow) => workflow.workflowId), ['flow-release-1']);
});

test('recovery skips completed steps and retries the interrupted step with one idempotency key', async () => {
  const storage = new EngineeringMemoryStorage();
  const def = definition();
  const rec = recorder();
  let shipFailures = 1;

  const activities = {
    prepare: (context) => rec.record('prepare', context),
    build: (context) => rec.record('build', context),
    verify: (context) => rec.record('verify', context),
    ship: async (context) => {
      const result = await rec.record('ship', context);
      if (shipFailures > 0) {
        shipFailures -= 1;
        throw Object.assign(new Error('transient ship failure'), { code: 'transient', retryable: true });
      }
      return result;
    },
  };

  const firstEngine = new EngineeringFlowEngine({ storage, definitions: [def], activities });
  const started = await firstEngine.start({
    id: 'flow-recovery-1',
    type: def.type,
    input: { release: 'beta' },
  });

  const afterFailure = await firstEngine.run(started.workflowId, { maxExecutions: 4 });
  assert.equal(afterFailure.state, 'RUNNING');
  assert.deepEqual(afterFailure.completedStepIds, ['prepare', 'build', 'verify']);
  assert.equal(afterFailure.attempts.ship, 1);
  assert.equal(afterFailure.pendingActivity, null);
  assert.equal(afterFailure.nextStep.id, 'ship');
  assert.equal(rec.calls.get('prepare'), 1);
  assert.equal(rec.calls.get('build'), 1);
  assert.equal(rec.calls.get('verify'), 1);
  assert.equal(rec.calls.get('ship'), 1);

  const historyAfterFailure = firstEngine.getWorkflow(started.workflowId).history;
  assert.equal(historyAfterFailure.at(-1).type, 'ActivityRetryScheduled');
  assert.equal(historyAfterFailure.at(-1).data.attempt, 2);

  const secondEngine = new EngineeringFlowEngine({ storage, definitions: [def], activities });
  const recovered = await secondEngine.run(started.workflowId);

  assert.equal(recovered.state, 'COMPLETED');
  assert.deepEqual(recovered.completedStepIds, ['prepare', 'build', 'verify', 'ship']);
  assert.equal(recovered.nextStep, null);
  assert.equal(rec.calls.get('prepare'), 1);
  assert.equal(rec.calls.get('build'), 1);
  assert.equal(rec.calls.get('verify'), 1);
  assert.equal(rec.calls.get('ship'), 2);

  const shipKeys = rec.keys.get('ship');
  assert.equal(shipKeys.length, 2);
  assert.equal(shipKeys[0], 'flow-recovery-1:ship');
  assert.equal(shipKeys[1], 'flow-recovery-1:ship');
  assert.equal(new Set([...rec.keys.values()].flat()).size, 4);

  const history = secondEngine.getWorkflow(started.workflowId).history;
  history.forEach((event, index) => {
    assert.equal(event.sequence, index + 1);
    assert.equal(event.previousEventId, index === 0 ? null : history[index - 1].id);
  });
  assert.equal(history.at(-1).type, 'WorkflowCompleted');

  const replayAfterCompletion = replayWorkflow(history);
  assert.equal(replayAfterCompletion.state, 'COMPLETED');
  assert.equal(replayAfterCompletion.historyCount, history.length);
});

test('a started activity without a result is recovered as a lost worker and retried', async () => {
  const storage = new EngineeringMemoryStorage();
  const def = createWorkflowDefinition({
    type: 'single.step',
    version: 1,
    steps: [{ id: 'work', activity: 'work', retry: { maxAttempts: 2 } }],
  });
  let calls = 0;
  const engine = new EngineeringFlowEngine({
    storage,
    definitions: [def],
    activities: {
      work: async ({ idempotencyKey }) => {
        calls += 1;
        return { idempotencyKey };
      },
    },
  });
  const started = await engine.start({ id: 'flow-lost-worker', type: def.type, input: {} });

  await engine.store.append(started.workflowId, 'ActivityScheduled', {
    stepId: 'work',
    activity: 'work',
    attempt: 1,
    idempotencyKey: 'flow-lost-worker:work',
  });
  await engine.store.append(started.workflowId, 'ActivityStarted', {
    stepId: 'work',
    activity: 'work',
    attempt: 1,
    idempotencyKey: 'flow-lost-worker:work',
  });

  const restarted = new EngineeringFlowEngine({ storage, definitions: [def], activities: engine.activities });
  const recovered = await restarted.run(started.workflowId);

  assert.equal(recovered.state, 'COMPLETED');
  assert.equal(calls, 1);
  const history = restarted.getWorkflow(started.workflowId).history;
  const failure = history.find((event) => event.type === 'ActivityFailed');
  assert.equal(failure.data.error.code, 'worker_lost');
  assert.equal(failure.data.attempt, 1);
  assert.equal(history.at(-1).type, 'WorkflowCompleted');
});

test('a scheduled activity is started after restart without a duplicate schedule', async () => {
  const storage = new EngineeringMemoryStorage();
  const def = createWorkflowDefinition({
    type: 'scheduled.step',
    version: 1,
    steps: [{ id: 'work', activity: 'work', retry: { maxAttempts: 2 } }],
  });
  let calls = 0;
  const engine = new EngineeringFlowEngine({
    storage,
    definitions: [def],
    activities: {
      work: async () => {
        calls += 1;
        return { ok: true };
      },
    },
  });
  const started = await engine.start({ id: 'flow-scheduled-recovery', type: def.type, input: {} });
  await engine.store.append(started.workflowId, 'ActivityScheduled', {
    stepId: 'work',
    activity: 'work',
    attempt: 1,
    idempotencyKey: 'flow-scheduled-recovery:work',
  });

  const restarted = new EngineeringFlowEngine({ storage, definitions: [def], activities: engine.activities });
  const recovered = await restarted.run(started.workflowId);

  assert.equal(recovered.state, 'COMPLETED');
  assert.equal(calls, 1);
  const history = restarted.getWorkflow(started.workflowId).history;
  assert.equal(history.filter((event) => event.type === 'ActivityScheduled').length, 1);
  assert.equal(history.filter((event) => event.type === 'ActivityStarted').length, 1);
});

test('corrupt or newer stored Flow history is surfaced without being overwritten', async () => {
  const original = JSON.stringify({
    format: FLOW_HISTORY_FORMAT,
    version: 99,
    workflows: {},
  });
  const storage = new EngineeringMemoryStorage({ [FLOW_STORAGE_KEY]: original });
  const engine = new EngineeringFlowEngine({ storage, definitions: [definition()] });

  assert.equal(engine.store.loadError.code, 'unsupported_flow_history');
  await assert.rejects(
    () => engine.start({ id: 'flow-blocked', type: 'release.pipeline', input: {} }),
    /newer than/,
  );
  assert.equal(storage.getItem(FLOW_STORAGE_KEY), original);

  const malformed = new EngineeringMemoryStorage({
    [FLOW_STORAGE_KEY]: JSON.stringify({ format: FLOW_HISTORY_FORMAT, version: 1, workflows: { broken: {} } }),
  });
  const malformedEngine = new EngineeringFlowEngine({ storage: malformed, definitions: [definition()] });
  assert.equal(malformedEngine.store.loadError.code, 'invalid_flow_history');
  assert.match(malformedEngine.store.loadError.message, /unknown format|no history|not an object/i);
});

test('a failed history write rolls back the in-memory append', async () => {
  const storage = new EngineeringMemoryStorage();
  const def = definition();
  const engine = new EngineeringFlowEngine({ storage, definitions: [def] });
  const started = await engine.start({ id: 'flow-write-failure', type: def.type, input: {} });

  const originalSetItem = storage.setItem.bind(storage);
  storage.setItem = () => {
    throw new Error('quota exceeded');
  };
  assert.throws(
    () => engine.store.append(started.workflowId, 'ActivityScheduled', {
      stepId: 'prepare',
      activity: 'prepare',
      attempt: 1,
      idempotencyKey: 'flow-write-failure:prepare',
    }),
    /quota exceeded/,
  );
  storage.setItem = originalSetItem;

  assert.equal(engine.getWorkflow(started.workflowId).history.length, 1);
  assert.equal(engine.replay(started.workflowId).state, 'CREATED');
});

test('Flow pause, resume and cancellation stay in history', async () => {
  const storage = new EngineeringMemoryStorage();
  const def = definition();
  const engine = new EngineeringFlowEngine({ storage, definitions: [def] });
  const started = await engine.start({ id: 'flow-controls', type: def.type, input: {} });

  assert.equal((await engine.pause(started.workflowId)).state, 'PAUSED');
  assert.equal((await engine.resume(started.workflowId)).state, 'RUNNING');
  assert.equal((await engine.cancel(started.workflowId)).state, 'CANCELLED');
  assert.deepEqual(
    engine.getWorkflow(started.workflowId).history.map((event) => event.type),
    ['WorkflowStarted', 'WorkflowPaused', 'WorkflowResumed', 'CancellationRequested', 'WorkflowCancelled'],
  );
});
