/**
 * TGG Flow durable execution contracts.
 *
 * These are workflow-history contracts, not a second Engineering audit chain.
 * The history is scoped to a workflow and is replayed to reconstruct state.
 */
import {
  ENGINEERING_ACTOR_KINDS,
  EngineeringContractError,
  clonePlain,
  isIsoDate,
  isPlainObject,
  makeId,
  optionalString,
  requiredString,
  toIso,
} from '../contracts.js';

export const FLOW_SCHEMA_VERSION = 1;
export const FLOW_DEFINITION_FORMAT = 'tgg-engineering-flow-definition';
export const FLOW_WORKFLOW_FORMAT = 'tgg-engineering-flow-workflow';
export const FLOW_HISTORY_FORMAT = 'tgg-engineering-flow-history';
export const FLOW_EVENT_FORMAT = 'tgg-engineering-flow-event';
export const FLOW_STORAGE_KEY = 'tgg-engineering-flow:v1';

export const FLOW_STATES = Object.freeze([
  'CREATED',
  'RUNNING',
  'WAITING',
  'PAUSED',
  'COMPLETED',
  'FAILED',
  'CANCEL_REQUESTED',
  'CANCELLED',
  'TERMINATED',
  'RECOVERING',
]);

export const FLOW_TERMINAL_STATES = Object.freeze([
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'TERMINATED',
]);

export const FLOW_EVENT_TYPES = Object.freeze([
  'WorkflowStarted',
  'ActivityScheduled',
  'ActivityStarted',
  'ActivityCompleted',
  'ActivityFailed',
  'ActivityRetryScheduled',
  'TimerScheduled',
  'TimerFired',
  'TimerCancelled',
  'SignalReceived',
  'SignalConsumed',
  'ApprovalRequested',
  'ApprovalGranted',
  'ApprovalRejected',
  'ChildWorkflowStarted',
  'ChildWorkflowCompleted',
  'ChildWorkflowFailed',
  'WorkflowPaused',
  'WorkflowResumed',
  'CancellationRequested',
  'WorkflowCancelled',
  'WorkflowTerminated',
  'WorkflowCompleted',
  'WorkflowFailed',
  'CompensationStarted',
  'CompensationCompleted',
  'CompensationFailed',
]);

const FLOW_EVENT_TYPE_SET = new Set(FLOW_EVENT_TYPES);
const WORKFLOW_TYPE_PATTERN = /^[a-z][a-z0-9]*(?:[.-][a-z0-9-]+)*$/;

export const FLOW_RETRY_DEFAULTS = Object.freeze({
  maxAttempts: 1,
  baseDelayMs: 0,
  maxDelayMs: 0,
});

export class FlowActivityError extends Error {
  constructor(code, message, { retryable = false } = {}) {
    super(message);
    this.name = 'FlowActivityError';
    this.code = code;
    this.retryable = retryable;
  }
}

export function normalizeFlowActor(input) {
  const actor = input == null ? { kind: 'human', id: 'local-owner', name: 'Local owner' } : input;
  if (!isPlainObject(actor)) throw new EngineeringContractError('invalid_actor', 'actor must be an object.');
  const kind = requiredString(actor.kind || 'human', 'actor.kind');
  if (!ENGINEERING_ACTOR_KINDS.includes(kind)) {
    throw new EngineeringContractError('invalid_actor', `Unknown actor kind: ${kind}.`);
  }
  return {
    kind,
    id: requiredString(actor.id, 'actor.id'),
    name: optionalString(actor.name) || actor.id,
  };
}

export function normalizeRetryPolicy(input = null) {
  const policy = input == null ? {} : input;
  if (!isPlainObject(policy)) throw new EngineeringContractError('invalid_retry', 'retry must be an object.');
  const maxAttempts = Number(policy.maxAttempts ?? FLOW_RETRY_DEFAULTS.maxAttempts);
  const baseDelayMs = Number(policy.baseDelayMs ?? FLOW_RETRY_DEFAULTS.baseDelayMs);
  const maxDelayMs = Number(policy.maxDelayMs ?? Math.max(baseDelayMs, FLOW_RETRY_DEFAULTS.maxDelayMs));
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 100) {
    throw new EngineeringContractError('invalid_retry', 'retry.maxAttempts must be an integer from 1 to 100.');
  }
  if (!Number.isInteger(baseDelayMs) || baseDelayMs < 0 || baseDelayMs > 86_400_000) {
    throw new EngineeringContractError('invalid_retry', 'retry.baseDelayMs must be between 0 and 86400000.');
  }
  if (!Number.isInteger(maxDelayMs) || maxDelayMs < baseDelayMs || maxDelayMs > 86_400_000) {
    throw new EngineeringContractError('invalid_retry', 'retry.maxDelayMs must be between baseDelayMs and 86400000.');
  }
  return { maxAttempts, baseDelayMs, maxDelayMs };
}

export function retryDelayMs(policy, attempt) {
  if (!policy.baseDelayMs) return 0;
  return Math.min(policy.maxDelayMs, policy.baseDelayMs * (2 ** Math.max(0, attempt - 1)));
}

function normalizeStep(step, index) {
  if (!isPlainObject(step)) {
    throw new EngineeringContractError('invalid_step', `steps[${index}] must be an object.`);
  }
  return {
    id: requiredString(step.id, `steps[${index}].id`),
    activity: requiredString(step.activity, `steps[${index}].activity`),
    retry: normalizeRetryPolicy(step.retry),
  };
}

export function createWorkflowDefinition({
  type,
  version = 1,
  steps,
} = {}) {
  const workflowType = requiredString(type, 'type');
  if (!WORKFLOW_TYPE_PATTERN.test(workflowType)) {
    throw new EngineeringContractError('invalid_type', 'Workflow type must be lowercase and dot/hyphen separated.');
  }
  const definitionVersion = Number(version);
  if (!Number.isInteger(definitionVersion) || definitionVersion < 1) {
    throw new EngineeringContractError('invalid_version', 'Workflow definition version must be a positive integer.');
  }
  if (!Array.isArray(steps) || !steps.length) {
    throw new EngineeringContractError('invalid_steps', 'A workflow definition needs at least one step.');
  }
  const normalized = steps.map(normalizeStep);
  const ids = new Set();
  for (const step of normalized) {
    if (ids.has(step.id)) throw new EngineeringContractError('duplicate_step', `Duplicate workflow step: ${step.id}.`);
    ids.add(step.id);
  }
  return {
    format: FLOW_DEFINITION_FORMAT,
    schemaVersion: FLOW_SCHEMA_VERSION,
    type: workflowType,
    version: definitionVersion,
    steps: normalized,
  };
}

export function createFlowEvent({
  id = null,
  workflowId,
  sequence,
  previousEventId = null,
  type,
  at = null,
  data = {},
} = {}) {
  const eventType = requiredString(type, 'type');
  if (!FLOW_EVENT_TYPE_SET.has(eventType)) {
    throw new EngineeringContractError('invalid_event_type', `Unknown Flow event type: ${eventType}.`);
  }
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new EngineeringContractError('invalid_sequence', 'Event sequence must be a positive integer.');
  }
  if (!isPlainObject(data)) throw new EngineeringContractError('invalid_data', 'Event data must be an object.');
  if (previousEventId != null && typeof previousEventId !== 'string') {
    throw new EngineeringContractError('invalid_previous_event', 'previousEventId must be a string or null.');
  }
  return {
    format: FLOW_EVENT_FORMAT,
    version: FLOW_SCHEMA_VERSION,
    id: id ? requiredString(id, 'event.id') : makeId('flow-event'),
    workflowId: requiredString(workflowId, 'workflowId'),
    sequence,
    previousEventId,
    type: eventType,
    at: toIso(at || Date.now(), 'at'),
    data: clonePlain(data),
  };
}

export function validateFlowEvent(event) {
  const issues = [];
  const add = (message) => issues.push(message);
  if (!isPlainObject(event)) return { ok: false, issues: ['Flow event must be an object.'] };
  if (event.format !== FLOW_EVENT_FORMAT) add(`format must be ${FLOW_EVENT_FORMAT}.`);
  if (Number(event.version) > FLOW_SCHEMA_VERSION) {
    add(`Unsupported Flow event version ${event.version}.`);
    return { ok: false, issues };
  }
  if (Number(event.version) !== FLOW_SCHEMA_VERSION) add(`version must be ${FLOW_SCHEMA_VERSION}.`);
  if (typeof event.id !== 'string' || !event.id.trim()) add('id is required.');
  if (typeof event.workflowId !== 'string' || !event.workflowId.trim()) add('workflowId is required.');
  if (!Number.isInteger(event.sequence) || event.sequence < 1) add('sequence must be a positive integer.');
  if (event.previousEventId != null && typeof event.previousEventId !== 'string') add('previousEventId must be a string or null.');
  if (!FLOW_EVENT_TYPE_SET.has(event.type)) add('type is unknown.');
  if (!isIsoDate(event.at)) add('at must be an ISO date.');
  if (!isPlainObject(event.data)) add('data must be an object.');
  return { ok: issues.length === 0, issues };
}

export function stateAfterEvent(current, type) {
  switch (type) {
    case 'WorkflowStarted': return 'CREATED';
    case 'ActivityScheduled':
    case 'ActivityStarted':
    case 'ActivityCompleted':
    case 'ActivityFailed':
    case 'ActivityRetryScheduled':
    case 'TimerFired':
    case 'SignalReceived':
    case 'SignalConsumed':
    case 'ApprovalGranted':
    case 'ApprovalRejected':
    case 'ChildWorkflowStarted':
    case 'ChildWorkflowCompleted':
    case 'ChildWorkflowFailed':
    case 'WorkflowResumed':
      return 'RUNNING';
    case 'TimerScheduled':
    case 'ApprovalRequested':
      return 'WAITING';
    case 'WorkflowPaused': return 'PAUSED';
    case 'CancellationRequested': return 'CANCEL_REQUESTED';
    case 'WorkflowCancelled': return 'CANCELLED';
    case 'WorkflowTerminated': return 'TERMINATED';
    case 'WorkflowCompleted': return 'COMPLETED';
    case 'WorkflowFailed': return 'FAILED';
    default: return current;
  }
}

export function isTerminalFlowState(state) {
  return FLOW_TERMINAL_STATES.includes(state);
}
