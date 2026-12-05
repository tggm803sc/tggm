/**
 * Sequential Flow execution engine.
 *
 * Activities are injected and idempotency keys are stable per workflow step.
 * Every decision is reconstructed from the durable history, so a new engine
 * instance can continue after a process restart without repeating completed
 * steps.
 */
import {
  FlowActivityError,
  createWorkflowDefinition,
  normalizeFlowActor,
  retryDelayMs,
} from './contracts.js';
import { FlowStore } from './history.js';
import { replayWorkflow } from './replay.js';
import {
  EngineeringContractError,
  clonePlain,
  isPlainObject,
  makeId,
  requiredString,
  stableStringify,
} from '../contracts.js';

function definitionKey(type, version) {
  return `${type}@${version}`;
}

function normalizeActivityError(error) {
  return {
    code: typeof error?.code === 'string' && error.code ? error.code : 'activity_failed',
    message: typeof error?.message === 'string' && error.message ? error.message : String(error || 'Activity failed.'),
    retryable: error?.retryable !== false,
  };
}

function persistableResult(result) {
  if (result === undefined) return null;
  try {
    return clonePlain(result);
  } catch (error) {
    throw new FlowActivityError(
      'invalid_activity_result',
      `Activity result is not JSON-serializable: ${error.message}`,
      { retryable: false },
    );
  }
}

export class EngineeringFlowEngine {
  constructor({
    storage = null,
    store = null,
    key = undefined,
    now = Date.now,
    definitions = [],
    activities = {},
  } = {}) {
    this.store = store || new FlowStore({ storage, now, ...(key ? { key } : {}) });
    this.definitions = new Map();
    this.activities = { ...activities };
    definitions.forEach((definition) => this.registerDefinition(definition));
  }

  registerDefinition(input) {
    const definition = createWorkflowDefinition(input);
    const key = definitionKey(definition.type, definition.version);
    const existing = this.definitions.get(key);
    if (existing && stableStringify(existing) !== stableStringify(definition)) {
      throw new EngineeringContractError(
        'definition_conflict',
        `Workflow definition ${key} is already registered with different steps.`,
      );
    }
    this.definitions.set(key, clonePlain(definition));
    return clonePlain(definition);
  }

  getDefinition(type, version = 1) {
    const definition = this.definitions.get(definitionKey(type, Number(version)));
    return definition ? clonePlain(definition) : null;
  }

  getWorkflow(workflowId) {
    return this.store.get(workflowId);
  }

  replay(workflowId) {
    const workflow = this.store.get(workflowId);
    if (!workflow) throw new EngineeringContractError('workflow_not_found', `Workflow ${workflowId} does not exist.`);
    return replayWorkflow(workflow.history);
  }

  list() {
    return this.store.list().map((workflow) => replayWorkflow(workflow.history));
  }

  /**
   * Create a workflow record synchronously. `persist: false` lets a caller fold
   * creation into its own store transaction, which is how parent/child creation
   * stays atomic.
   */
  createWorkflow({
    id = null,
    type,
    version = 1,
    input = {},
    actor = null,
    projectId = null,
    at = null,
    persist = true,
  } = {}) {
    const definition = this.getDefinition(requiredString(type, 'type'), version);
    if (!definition) {
      throw new EngineeringContractError(
        'definition_unavailable',
        `No Flow definition is registered for ${type}@${version}.`,
      );
    }
    if (!isPlainObject(input)) throw new EngineeringContractError('invalid_input', 'Workflow input must be an object.');
    const workflowId = id ? requiredString(id, 'id') : makeId('flow');
    const record = this.store.createWorkflow({
      id: workflowId,
      definition,
      input,
      projectId,
      actor: normalizeFlowActor(actor),
      at,
      persist,
    });
    return replayWorkflow(record.history);
  }

  async start(options = {}) {
    return this.createWorkflow(options);
  }

  async run(workflowId, { maxExecutions = 100 } = {}) {
    const max = Number(maxExecutions);
    if (!Number.isInteger(max) || max < 1) {
      throw new EngineeringContractError('invalid_run_limit', 'maxExecutions must be a positive integer.');
    }
    let executions = 0;

    while (true) {
      const workflow = this.store.get(workflowId);
      if (!workflow) {
        throw new EngineeringContractError('workflow_not_found', `Workflow ${workflowId} does not exist.`);
      }
      const view = replayWorkflow(workflow.history);

      if (view.isTerminal || view.state === 'PAUSED' || view.state === 'CANCEL_REQUESTED') return view;

      if (view.pendingActivity?.status === 'started') {
        const pending = view.pendingActivity;
        await this.store.append(workflowId, 'ActivityFailed', {
          stepId: pending.stepId,
          activity: pending.activity,
          attempt: pending.attempt,
          error: {
            code: 'worker_lost',
            message: 'The worker stopped before recording an activity result.',
            retryable: true,
          },
        });
        continue;
      }

      const step = view.nextStep;
      if (!step) {
        await this.store.append(workflowId, 'WorkflowCompleted', {
          stepCount: view.definition.steps.length,
        });
        return this.replay(workflowId);
      }

      let attempt;
      let idempotencyKey;
      if (view.pendingActivity?.stepId === step.id && view.pendingActivity.status === 'scheduled') {
        attempt = view.pendingActivity.attempt;
        idempotencyKey = view.pendingActivity.idempotencyKey || `${workflowId}:${step.id}`;
        await this.store.append(workflowId, 'ActivityStarted', {
          stepId: step.id,
          activity: step.activity,
          attempt,
          idempotencyKey,
        });
      } else {
        attempt = (view.attempts[step.id] || 0) + 1;
        if (attempt > step.retry.maxAttempts) {
          await this.store.append(workflowId, 'WorkflowFailed', {
            stepId: step.id,
            activity: step.activity,
            attempts: attempt - 1,
            error: view.lastError?.code || 'retry_exhausted',
          });
          return this.replay(workflowId);
        }

        idempotencyKey = `${workflowId}:${step.id}`;
        await this.store.append(workflowId, 'ActivityScheduled', {
          stepId: step.id,
          activity: step.activity,
          attempt,
          idempotencyKey,
        });
        await this.store.append(workflowId, 'ActivityStarted', {
          stepId: step.id,
          activity: step.activity,
          attempt,
          idempotencyKey,
        });
      }

      executions += 1;
      try {
        const activity = this.activities[step.activity];
        if (typeof activity !== 'function') {
          throw new FlowActivityError(
            'activity_unavailable',
            `No local executor is registered for ${step.activity}.`,
            { retryable: false },
          );
        }
        const result = await activity({
          workflowId,
          stepId: step.id,
          activity: step.activity,
          attempt,
          idempotencyKey,
          input: clonePlain(view.input),
        });
        await this.store.append(workflowId, 'ActivityCompleted', {
          stepId: step.id,
          activity: step.activity,
          attempt,
          result: persistableResult(result),
        });
      } catch (error) {
        const failure = normalizeActivityError(error);
        await this.store.append(workflowId, 'ActivityFailed', {
          stepId: step.id,
          activity: step.activity,
          attempt,
          error: failure,
        });
        if (failure.retryable && attempt < step.retry.maxAttempts) {
          const nextAttempt = attempt + 1;
          await this.store.append(workflowId, 'ActivityRetryScheduled', {
            stepId: step.id,
            activity: step.activity,
            attempt: nextAttempt,
            delayMs: retryDelayMs(step.retry, nextAttempt),
            errorCode: failure.code,
          });
        } else {
          await this.store.append(workflowId, 'WorkflowFailed', {
            stepId: step.id,
            activity: step.activity,
            attempts: attempt,
            error: failure,
          });
          return this.replay(workflowId);
        }
      }

      if (executions >= max) return this.replay(workflowId);
    }
  }

  async pause(workflowId) {
    const view = this.replay(workflowId);
    if (view.isTerminal) return view;
    if (view.state !== 'PAUSED') await this.store.append(workflowId, 'WorkflowPaused', {});
    return this.replay(workflowId);
  }

  async resume(workflowId) {
    const view = this.replay(workflowId);
    if (view.state !== 'PAUSED') return view;
    await this.store.append(workflowId, 'WorkflowResumed', {});
    return this.replay(workflowId);
  }

  async cancel(workflowId) {
    const view = this.replay(workflowId);
    if (view.isTerminal) return view;
    if (view.state !== 'CANCEL_REQUESTED') {
      await this.store.append(workflowId, 'CancellationRequested', {});
    }
    await this.store.append(workflowId, 'WorkflowCancelled', {});
    return this.replay(workflowId);
  }
}
