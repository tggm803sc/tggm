/**
 * Pure Flow history projection.
 *
 * Replay must not execute activities or read the clock. It derives the durable
 * workflow state from the ordered history so a new engine can continue safely.
 */
import {
  FLOW_SCHEMA_VERSION,
  createWorkflowDefinition,
  isTerminalFlowState,
  stateAfterEvent,
} from './contracts.js';
import { EngineeringContractError, clonePlain, isPlainObject } from '../contracts.js';

function assertHistoryEvent(event, index, expectedSequence, previousId, workflowId) {
  if (!isPlainObject(event)) {
    throw new EngineeringContractError('invalid_flow_history', `History event ${index} must be an object.`);
  }
  if (event.format !== 'tgg-engineering-flow-event') {
    throw new EngineeringContractError('invalid_flow_history', `History event ${index} has an unknown format.`);
  }
  if (Number(event.version) > FLOW_SCHEMA_VERSION) {
    throw new EngineeringContractError('unsupported_flow_history', `History event ${index} is newer than this build.`);
  }
  if (event.workflowId !== workflowId) {
    throw new EngineeringContractError('invalid_flow_history', `History event ${index} belongs to another workflow.`);
  }
  if (event.sequence !== expectedSequence) {
    throw new EngineeringContractError(
      'invalid_flow_history',
      `History event ${index} has sequence ${event.sequence}; expected ${expectedSequence}.`,
    );
  }
  if (event.previousEventId !== previousId) {
    throw new EngineeringContractError('invalid_flow_history', `History event ${index} has a broken previousEventId.`);
  }
  if (!isPlainObject(event.data)) {
    throw new EngineeringContractError('invalid_flow_history', `History event ${index} has no data object.`);
  }
}

export function replayWorkflow(history) {
  if (!Array.isArray(history) || !history.length) {
    throw new EngineeringContractError('invalid_flow_history', 'A workflow history must contain at least WorkflowStarted.');
  }
  const workflowId = history[0]?.workflowId;
  if (typeof workflowId !== 'string' || !workflowId.trim()) {
    throw new EngineeringContractError('invalid_flow_history', 'The first history event has no workflowId.');
  }

  let definition = null;
  let input = null;
  let projectId = null;
  let state = null;
  let pendingActivity = null;
  let lastError = null;
  const completedStepIds = [];
  const completed = new Set();
  const attempts = {};
  let previousId = null;

  history.forEach((event, index) => {
    assertHistoryEvent(event, index, index + 1, previousId, workflowId);
    if (index > 0 && definition == null) {
      throw new EngineeringContractError('invalid_flow_history', 'WorkflowStarted must be the first history event.');
    }
    if (isTerminalFlowState(state)) {
      throw new EngineeringContractError('invalid_flow_history', `History continues after terminal state ${state}.`);
    }

    if (index === 0 && event.type !== 'WorkflowStarted') {
      throw new EngineeringContractError('invalid_flow_history', 'The first history event must be WorkflowStarted.');
    }

    switch (event.type) {
      case 'WorkflowStarted': {
        if (index !== 0) throw new EngineeringContractError('invalid_flow_history', 'WorkflowStarted may only appear once.');
        definition = createWorkflowDefinition(event.data.definition);
        input = isPlainObject(event.data.input) ? clonePlain(event.data.input) : {};
        projectId = typeof event.data.projectId === 'string' ? event.data.projectId : null;
        state = 'CREATED';
        break;
      }
      case 'ActivityScheduled': {
        const { stepId, activity, attempt } = event.data;
        if (typeof stepId !== 'string' || typeof activity !== 'string' || !Number.isInteger(attempt)) {
          throw new EngineeringContractError('invalid_flow_history', 'ActivityScheduled has invalid data.');
        }
        attempts[stepId] = Math.max(attempts[stepId] || 0, attempt);
        pendingActivity = {
          stepId,
          activity,
          attempt,
          status: 'scheduled',
          idempotencyKey: typeof event.data.idempotencyKey === 'string' ? event.data.idempotencyKey : null,
        };
        state = stateAfterEvent(state, event.type);
        break;
      }
      case 'ActivityStarted': {
        const { stepId, activity, attempt } = event.data;
        if (typeof stepId !== 'string' || typeof activity !== 'string' || !Number.isInteger(attempt)) {
          throw new EngineeringContractError('invalid_flow_history', 'ActivityStarted has invalid data.');
        }
        attempts[stepId] = Math.max(attempts[stepId] || 0, attempt);
        pendingActivity = {
          stepId,
          activity,
          attempt,
          status: 'started',
          idempotencyKey: typeof event.data.idempotencyKey === 'string' ? event.data.idempotencyKey : null,
        };
        state = stateAfterEvent(state, event.type);
        break;
      }
      case 'ActivityCompleted': {
        const { stepId, activity, attempt } = event.data;
        if (typeof stepId !== 'string' || typeof activity !== 'string' || !Number.isInteger(attempt)) {
          throw new EngineeringContractError('invalid_flow_history', 'ActivityCompleted has invalid data.');
        }
        if (!completed.has(stepId)) completedStepIds.push(stepId);
        completed.add(stepId);
        attempts[stepId] = Math.max(attempts[stepId] || 0, attempt);
        pendingActivity = null;
        state = stateAfterEvent(state, event.type);
        break;
      }
      case 'ActivityFailed': {
        const { stepId, attempt, error } = event.data;
        if (typeof stepId !== 'string' || !Number.isInteger(attempt) || !isPlainObject(error)) {
          throw new EngineeringContractError('invalid_flow_history', 'ActivityFailed has invalid data.');
        }
        attempts[stepId] = Math.max(attempts[stepId] || 0, attempt);
        pendingActivity = null;
        lastError = {
          stepId,
          activity: typeof event.data.activity === 'string' ? event.data.activity : null,
          attempt,
          code: typeof error.code === 'string' ? error.code : 'activity_failed',
          message: typeof error.message === 'string' ? error.message : 'Activity failed.',
          retryable: error.retryable !== false,
        };
        state = stateAfterEvent(state, event.type);
        break;
      }
      case 'ActivityRetryScheduled': {
        state = stateAfterEvent(state, event.type);
        pendingActivity = null;
        break;
      }
      case 'TimerScheduled':
      case 'TimerFired':
      case 'TimerCancelled':
      case 'SignalReceived':
      case 'SignalConsumed':
      case 'ApprovalRequested':
      case 'ApprovalGranted':
      case 'ApprovalRejected':
      case 'ChildWorkflowStarted':
      case 'ChildWorkflowCompleted':
      case 'ChildWorkflowFailed':
      case 'CompensationStarted':
      case 'CompensationCompleted':
      case 'CompensationFailed':
      case 'WorkflowCompleted':
      case 'WorkflowFailed':
      case 'WorkflowCancelled':
      case 'WorkflowTerminated':
      case 'WorkflowPaused':
      case 'WorkflowResumed':
      case 'CancellationRequested': {
        state = stateAfterEvent(state, event.type);
        if (event.type === 'WorkflowCompleted' || event.type === 'WorkflowFailed') pendingActivity = null;
        break;
      }
      default:
        state = stateAfterEvent(state, event.type);
        break;
    }
    previousId = event.id;
  });

  if (!definition) throw new EngineeringContractError('invalid_flow_history', 'WorkflowStarted has no definition.');
  const steps = definition.steps;
  let nextStepIndex = -1;
  if (!isTerminalFlowState(state)) {
    nextStepIndex = steps.findIndex((step) => !completed.has(step.id));
  }

  return {
    workflowId,
    definition: clonePlain(definition),
    input: clonePlain(input),
    projectId,
    state,
    isTerminal: isTerminalFlowState(state),
    completedStepIds,
    attempts: { ...attempts },
    pendingActivity: pendingActivity ? { ...pendingActivity } : null,
    lastError,
    nextStepIndex,
    nextStep: nextStepIndex >= 0 ? clonePlain(steps[nextStepIndex]) : null,
    historyCount: history.length,
    lastEventId: previousId,
  };
}
