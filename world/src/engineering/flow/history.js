/**
 * Durable Flow workflow store.
 *
 * A workflow and its complete history are written together as one local
 * document. Appends are sequence-checked and rolled back in memory when the
 * storage write fails, so replay never observes an unpersisted event.
 */
import {
  FLOW_HISTORY_FORMAT,
  FLOW_SCHEMA_VERSION,
  FLOW_STORAGE_KEY,
  FLOW_WORKFLOW_FORMAT,
  createFlowEvent,
  createWorkflowDefinition,
  isTerminalFlowState,
  normalizeFlowActor,
  stateAfterEvent,
} from './contracts.js';
import { replayWorkflow } from './replay.js';
import {
  EngineeringContractError,
  clonePlain,
  isIsoDate,
  isPlainObject,
  requiredString,
  toIso,
} from '../contracts.js';

function recordDocument(workflows, runtime, now) {
  const document = {
    format: FLOW_HISTORY_FORMAT,
    version: FLOW_SCHEMA_VERSION,
    updatedAt: new Date(now()).toISOString(),
    workflows: Object.fromEntries([...workflows.entries()].map(([id, workflow]) => [id, clonePlain(workflow)])),
  };
  if (runtime != null) document.runtime = clonePlain(runtime);
  return document;
}

function validateRecord(record, id) {
  if (!isPlainObject(record)) throw new EngineeringContractError('invalid_flow_history', `Workflow ${id} is not an object.`);
  if (record.format !== FLOW_WORKFLOW_FORMAT) {
    throw new EngineeringContractError('invalid_flow_history', `Workflow ${id} has an unknown format.`);
  }
  if (Number(record.version) > FLOW_SCHEMA_VERSION) {
    throw new EngineeringContractError('unsupported_flow_history', `Workflow ${id} is newer than this build.`);
  }
  if (record.id !== id) throw new EngineeringContractError('invalid_flow_history', `Workflow ${id} has a mismatched id.`);
  if (typeof record.type !== 'string' || !record.type.trim()) {
    throw new EngineeringContractError('invalid_flow_history', `Workflow ${id} has no type.`);
  }
  if (!Number.isInteger(record.definitionVersion) || record.definitionVersion < 1) {
    throw new EngineeringContractError('invalid_flow_history', `Workflow ${id} has no definition version.`);
  }
  if (!Array.isArray(record.history) || !record.history.length) {
    throw new EngineeringContractError('invalid_flow_history', `Workflow ${id} has no history.`);
  }
  if (!isIsoDate(record.createdAt) || !isIsoDate(record.updatedAt)) {
    throw new EngineeringContractError('invalid_flow_history', `Workflow ${id} has invalid timestamps.`);
  }
  normalizeFlowActor(record.actor);
  if (!isPlainObject(record.input)) {
    throw new EngineeringContractError('invalid_flow_history', `Workflow ${id} has no input object.`);
  }

  const replay = replayWorkflow(record.history);
  if (replay.definition.type !== record.type || replay.definition.version !== record.definitionVersion) {
    throw new EngineeringContractError('invalid_flow_history', `Workflow ${id} definition metadata does not match its history.`);
  }
  if (record.state !== replay.state) {
    throw new EngineeringContractError('invalid_flow_history', `Workflow ${id} state does not match its history.`);
  }
}

export class FlowStore {
  constructor({
    storage = null,
    key = FLOW_STORAGE_KEY,
    now = Date.now,
  } = {}) {
    this.storage = storage;
    this.key = key;
    this.now = now;
    this.workflows = new Map();
    this.runtime = null;
    this.loadError = null;
    this.load();
  }

  load() {
    this.workflows = new Map();
    this.runtime = null;
    this.loadError = null;
    if (!this.storage) {
      this.loadError = { code: 'flow_storage_unavailable', message: 'Flow storage is unavailable.' };
      return this.workflows;
    }
    let raw;
    try {
      raw = this.storage.getItem(this.key);
    } catch (error) {
      this.loadError = { code: 'flow_storage_unavailable', message: error.message };
      return this.workflows;
    }
    if (!raw) return this.workflows;
    try {
      const document = JSON.parse(raw);
      if (document?.format !== FLOW_HISTORY_FORMAT) {
        throw new EngineeringContractError('invalid_flow_history', 'Stored Flow history has an unknown format.');
      }
      if (Number(document.version) > FLOW_SCHEMA_VERSION) {
        throw new EngineeringContractError(
          'unsupported_flow_history',
          `Stored Flow history version ${document.version} is newer than ${FLOW_SCHEMA_VERSION}.`,
        );
      }
      if (!isPlainObject(document.workflows)) {
        throw new EngineeringContractError('invalid_flow_history', 'Stored Flow history has no workflows object.');
      }
      if (document.runtime != null && !isPlainObject(document.runtime)) {
        throw new EngineeringContractError('invalid_flow_runtime', 'Stored Flow runtime must be an object or null.');
      }
      for (const [id, record] of Object.entries(document.workflows)) {
        validateRecord(record, id);
        this.workflows.set(id, clonePlain(record));
      }
      this.runtime = document.runtime == null ? null : clonePlain(document.runtime);
    } catch (error) {
      this.loadError = {
        code: error.code || 'invalid_flow_history',
        message: error.message,
      };
      this.workflows = new Map();
    }
    return this.workflows;
  }

  persist() {
    if (!this.storage) {
      throw new EngineeringContractError('flow_storage_unavailable', 'Flow storage is unavailable.');
    }
    if (this.loadError) {
      throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    }
    try {
      this.storage.setItem(this.key, JSON.stringify(recordDocument(this.workflows, this.runtime, this.now)));
    } catch (error) {
      throw new EngineeringContractError('flow_storage_failed', error.message);
    }
  }

  createWorkflow({
    id,
    definition,
    input = {},
    projectId = null,
    actor,
    at = null,
    persist = true,
  }) {
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    const workflowId = requiredString(id, 'workflowId');
    if (this.workflows.has(workflowId)) {
      throw new EngineeringContractError('workflow_exists', `Workflow ${workflowId} already exists.`);
    }
    if (!isPlainObject(input)) throw new EngineeringContractError('invalid_input', 'Workflow input must be an object.');
    const normalizedDefinition = createWorkflowDefinition(definition);
    const normalizedActor = normalizeFlowActor(actor);
    const timestamp = toIso(at || this.now(), 'createdAt');
    const event = createFlowEvent({
      workflowId,
      sequence: 1,
      type: 'WorkflowStarted',
      at: timestamp,
      data: {
        definition: clonePlain(normalizedDefinition),
        input: clonePlain(input),
        projectId,
      },
    });
    const record = {
      format: FLOW_WORKFLOW_FORMAT,
      version: FLOW_SCHEMA_VERSION,
      id: workflowId,
      type: normalizedDefinition.type,
      definitionVersion: normalizedDefinition.version,
      projectId,
      actor: clonePlain(normalizedActor),
      input: clonePlain(input),
      createdAt: timestamp,
      updatedAt: timestamp,
      state: 'CREATED',
      history: [event],
    };
    this.workflows.set(workflowId, record);
    if (persist) {
      try {
        this.persist();
      } catch (error) {
        this.workflows.delete(workflowId);
        throw error;
      }
    }
    return clonePlain(record);
  }

  append(workflowId, type, data = {}, { at = null, persist = true } = {}) {
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    const existing = this.workflows.get(workflowId);
    if (!existing) throw new EngineeringContractError('workflow_not_found', `Workflow ${workflowId} does not exist.`);
    if (type === 'WorkflowStarted') {
      throw new EngineeringContractError('invalid_flow_transition', 'WorkflowStarted may only be the first event.');
    }
    const replay = replayWorkflow(existing.history);
    if (isTerminalFlowState(replay.state)) {
      throw new EngineeringContractError('workflow_terminal', `Workflow ${workflowId} is already ${replay.state}.`);
    }
    const timestamp = toIso(at || this.now(), 'at');
    const event = createFlowEvent({
      workflowId,
      sequence: existing.history.length + 1,
      previousEventId: existing.history[existing.history.length - 1].id,
      type,
      at: timestamp,
      data,
    });
    const next = {
      ...existing,
      updatedAt: timestamp,
      state: stateAfterEvent(replay.state, type),
      history: [...existing.history, event],
    };
    this.workflows.set(workflowId, next);
    if (persist) {
      try {
        this.persist();
      } catch (error) {
        this.workflows.set(workflowId, existing);
        throw error;
      }
    }
    return clonePlain(event);
  }

  transaction(fn) {
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    const workflows = new Map([...this.workflows.entries()].map(([id, workflow]) => [id, clonePlain(workflow)]));
    const runtime = clonePlain(this.runtime);
    try {
      const result = fn(this);
      this.persist();
      return result;
    } catch (error) {
      this.workflows = workflows;
      this.runtime = runtime;
      throw error;
    }
  }

  get(workflowId) {
    const workflow = this.workflows.get(workflowId);
    return workflow ? clonePlain(workflow) : null;
  }

  has(workflowId) {
    return this.workflows.has(workflowId);
  }

  list() {
    return [...this.workflows.values()].map((workflow) => clonePlain(workflow));
  }

  export() {
    return JSON.stringify(recordDocument(this.workflows, this.runtime, this.now), null, 2);
  }
}
