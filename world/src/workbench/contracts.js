/**
 * TGG Workbench contracts.
 *
 * Additive Engineering product namespace. Nothing here imports or mutates the
 * Flow runtime, the ProjectForge engine or any existing product's state.
 *
 * A Workbench workspace is a planning container: a named body of work, its
 * work orders, its checkpoints and its activity history. A work order is a
 * record, not an execution. Nothing in this module starts a process, provisions
 * an environment or claims that code ran.
 */
import {
  EngineeringContractError,
  clonePlain,
  isPlainObject,
  makeId,
  optionalString,
  requiredString,
  sha256Hex,
  stableStringify,
  toIso,
} from '../engineering/contracts.js';
import { PERMISSION_ACTION_IDS } from '../engineering/permissions.js';
import { EXECUTION_ADAPTER_IDS } from './execution.js';
import {
  ADAPTER_CATALOG_IDS,
  ADAPTER_CONNECTION_STATES,
  ADAPTER_STATUSES,
  findAdapterCatalogEntry,
} from './adapters.js';

export const WORKBENCH_STORE_FORMAT = 'tgg-workbench-store';
export const WORKBENCH_STORE_VERSION = 3;
/**
 * Version 1 predates agents and tasks; version 2 predates skills and tool
 * adapters. An older document loads with the newer collections empty and is
 * written back as version 3 on the next change, never during load.
 */
export const WORKBENCH_SUPPORTED_STORE_VERSIONS = Object.freeze([1, 2, 3]);
export const WORKBENCH_STORAGE_KEY = 'tgg-workbench:v1';

export const WORKBENCH_WORKSPACE_FORMAT = 'tgg-workbench-workspace';
export const WORKBENCH_WORK_ORDER_FORMAT = 'tgg-workbench-work-order';
export const WORKBENCH_CHECKPOINT_FORMAT = 'tgg-workbench-checkpoint';
export const WORKBENCH_ACTIVITY_FORMAT = 'tgg-workbench-activity';
export const WORKBENCH_AGENT_FORMAT = 'tgg-workbench-agent';
export const WORKBENCH_TASK_FORMAT = 'tgg-workbench-task';
export const WORKBENCH_SKILL_FORMAT = 'tgg-workbench-skill';
export const WORKBENCH_ADAPTER_FORMAT = 'tgg-workbench-adapter';
export const WORKBENCH_RECORD_VERSION = 1;

export const WORKBENCH_PAYLOAD_FORMAT = 'tgg-workbench-payload';
export const WORKBENCH_EXPORT_FORMAT = 'tgg-workbench-export';
export const WORKBENCH_PAYLOAD_VERSION = 3;
export const WORKBENCH_EXPORT_VERSION = 3;
/**
 * Older exports still verify: the hash covers whatever payload they carry, so
 * the verifier only has to accept the versions this build can read.
 */
export const WORKBENCH_SUPPORTED_EXPORT_VERSIONS = Object.freeze([1, 2, 3]);
export const WORKBENCH_EXPORT_ALGORITHM = 'sha256(stable-json)';

export const WORKBENCH_SOURCE = Object.freeze({
  system: 'tgg-workbench',
  product: 'engineering.workbench',
  version: '0.1.0',
});

export const WORKBENCH_WORKSPACE_STATUSES = Object.freeze(['active', 'archived']);

export const WORK_ORDER_STATUSES = Object.freeze([
  'backlog',
  'in-progress',
  'blocked',
  'review',
  'done',
  'cancelled',
]);

export const WORK_ORDER_STATUS_LABELS = Object.freeze({
  backlog: 'Backlog',
  'in-progress': 'In progress',
  blocked: 'Blocked',
  review: 'Review',
  done: 'Done',
  cancelled: 'Cancelled',
});

/**
 * The only status moves the store accepts. Reopening is explicit: done goes
 * back to in-progress and cancelled goes back to backlog rather than jumping
 * straight into active work.
 */
export const WORK_ORDER_TRANSITIONS = Object.freeze({
  backlog: Object.freeze(['in-progress', 'cancelled']),
  'in-progress': Object.freeze(['blocked', 'review', 'done', 'cancelled']),
  blocked: Object.freeze(['in-progress', 'cancelled']),
  review: Object.freeze(['in-progress', 'done', 'cancelled']),
  done: Object.freeze(['in-progress']),
  cancelled: Object.freeze(['backlog']),
});

export const WORK_ORDER_PRIORITIES = Object.freeze(['low', 'normal', 'high', 'urgent']);

export const WORK_ORDER_PRIORITY_RANK = Object.freeze({
  low: 1,
  normal: 2,
  high: 3,
  urgent: 4,
});

export const WORKBENCH_ACTIVITY_KINDS = Object.freeze([
  'workspace.created',
  'workspace.archived',
  'workspace.unarchived',
  'workspace.exported',
  'workorder.created',
  'workorder.moved',
  'workorder.projectforge-linked',
  'checkpoint.created',
  'checkpoint.restored',
  'agent.registered',
  'agent.status-changed',
  'task.created',
  'task.assigned',
  'task.moved',
  'task.approved',
  'task.cancelled',
  'skill.created',
  'skill.versioned',
  'skill.validated',
  'skill.activated',
  'skill.deprecated',
  'skill.archived',
  'skill.rolled-back',
  'agent.skill-pinned',
  'agent.skill-unpinned',
  'agent.adapters-set',
  'adapter.registered',
  'adapter.configured',
  'adapter.tested',
  'adapter.status-changed',
  'store.reset',
]);

export const WORKBENCH_LIMITS = Object.freeze({
  maxWorkspaces: 50,
  maxWorkOrdersPerWorkspace: 200,
  maxCheckpointsPerWorkspace: 50,
  maxName: 120,
  maxTitle: 120,
  maxSummary: 600,
  maxMission: 4000,
  maxBrief: 4000,
  maxNote: 600,
  maxLabel: 80,
  maxBranch: 120,
  maxActorId: 80,
  maxProjectReference: 160,
  maxAgentsPerWorkspace: 20,
  maxTasksPerWorkspace: 200,
  maxCapabilities: 12,
  maxCapability: 40,
  maxAgentRole: 80,
  maxCancelReason: 400,
  maxSkillsPerWorkspace: 100,
  maxSkillVersions: 20,
  maxSkillDescription: 600,
  maxInstructions: 8000,
  maxSkillInputs: 8,
  maxSkillOutputs: 8,
  maxSkillsPerAgent: 12,
  maxAdaptersPerWorkspace: 20,
  maxAdapterDescription: 400,
  maxCredentialReference: 120,
});

export const AGENT_STATUSES = Object.freeze(['available', 'paused', 'retired']);

export const AGENT_STATUS_LABELS = Object.freeze({
  available: 'Available',
  paused: 'Paused',
  retired: 'Retired',
});

/**
 * A task is a governed record of work assigned to an agent. Its statuses are
 * recorded by the operator: no runtime drives them, and approval is a separate,
 * more restricted action rather than another move on this graph.
 */
export const TASK_STATUSES = Object.freeze([
  'queued',
  'assigned',
  'in-progress',
  'awaiting-approval',
  'approved',
  'cancelled',
]);

export const TASK_STATUS_LABELS = Object.freeze({
  queued: 'Queued',
  assigned: 'Assigned',
  'in-progress': 'In progress',
  'awaiting-approval': 'Awaiting approval',
  approved: 'Approved',
  cancelled: 'Cancelled',
});

export const TASK_TRANSITIONS = Object.freeze({
  queued: Object.freeze(['assigned', 'cancelled']),
  assigned: Object.freeze(['queued', 'in-progress', 'cancelled']),
  'in-progress': Object.freeze(['awaiting-approval', 'cancelled']),
  'awaiting-approval': Object.freeze(['approved', 'in-progress', 'cancelled']),
  approved: Object.freeze([]),
  cancelled: Object.freeze([]),
});

/** The moves `moveTask` may make. Approval and cancellation have their own methods. */
export const TASK_MOVABLE_STATUSES = Object.freeze(['queued', 'assigned', 'in-progress', 'awaiting-approval']);

export function isAgentStatus(value) {
  return AGENT_STATUSES.includes(value);
}

export function isTaskStatus(value) {
  return TASK_STATUSES.includes(value);
}

export function assertAgentStatus(value, field = 'agent.status') {
  const status = requiredString(value, field);
  if (!isAgentStatus(status)) {
    throw new EngineeringContractError('invalid_agent_status', `${field} must be one of ${AGENT_STATUSES.join(', ')}.`);
  }
  return status;
}

export function assertTaskStatus(value, field = 'task.status') {
  const status = requiredString(value, field);
  if (!isTaskStatus(status)) {
    throw new EngineeringContractError('invalid_task_status', `${field} must be one of ${TASK_STATUSES.join(', ')}.`);
  }
  return status;
}

export function allowedTaskStatuses(from) {
  const allowed = TASK_TRANSITIONS[from];
  return allowed ? [...allowed] : [];
}

export function assertTaskTransition(from, to, { reason = null } = {}) {
  assertTaskStatus(from, 'task.status');
  assertTaskStatus(to, 'task.toStatus');
  if (from === to) {
    throw new EngineeringContractError('task_unchanged', `Task is already ${TASK_STATUS_LABELS[from]}.`);
  }
  if (!allowedTaskStatuses(from).includes(to)) {
    throw new EngineeringContractError(
      'invalid_task_transition',
      `A task cannot move from ${from} to ${to}. Allowed: ${allowedTaskStatuses(from).join(', ') || 'none'}.`,
    );
  }
  if (to === 'cancelled' && !optionalString(reason)) {
    throw new EngineeringContractError('cancel_reason_required', 'Cancelling a task requires a reason.');
  }
}

function normalizeApproval(value) {
  if (value == null) return { requestedAt: null, decidedAt: null, decidedBy: null };
  if (!isPlainObject(value)) {
    throw new EngineeringContractError('invalid_task_approval', 'task.approval must be an object.');
  }
  const iso = (input, field) => (input == null ? null : toIso(input, field));
  return {
    requestedAt: iso(value.requestedAt, 'task.approval.requestedAt'),
    decidedAt: iso(value.decidedAt, 'task.approval.decidedAt'),
    decidedBy: optionalString(value.decidedBy),
  };
}

function normalizeCapabilities(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    throw new EngineeringContractError('invalid_agent_capabilities', 'agent.capabilities must be an array of strings.');
  }
  if (value.length > WORKBENCH_LIMITS.maxCapabilities) {
    throw new EngineeringContractError(
      'agent_capability_limit',
      `agent.capabilities holds at most ${WORKBENCH_LIMITS.maxCapabilities} entries.`,
    );
  }
  const seen = new Set();
  const list = [];
  for (const entry of value) {
    const text = boundedText(entry, 'agent.capabilities[]', WORKBENCH_LIMITS.maxCapability, { required: true });
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(text);
  }
  return list;
}

export function isWorkOrderStatus(value) {
  return WORK_ORDER_STATUSES.includes(value);
}

export function isWorkOrderPriority(value) {
  return WORK_ORDER_PRIORITIES.includes(value);
}

export function allowedStatuses(from) {
  const allowed = WORK_ORDER_TRANSITIONS[from];
  return allowed ? [...allowed] : [];
}

export function canTransition(from, to) {
  assertWorkOrderStatus(from, 'workOrder.status');
  assertWorkOrderStatus(to, 'workOrder.status');
  return allowedStatuses(from).includes(to);
}

export function assertWorkOrderStatus(value, field = 'workOrder.status') {
  const status = requiredString(value, field);
  if (!isWorkOrderStatus(status)) {
    throw new EngineeringContractError(
      'invalid_work_order_status',
      `${field} must be one of ${WORK_ORDER_STATUSES.join(', ')}.`,
    );
  }
  return status;
}

export function assertWorkOrderPriority(value, field = 'workOrder.priority') {
  const priority = requiredString(value, field);
  if (!isWorkOrderPriority(priority)) {
    throw new EngineeringContractError(
      'invalid_work_order_priority',
      `${field} must be one of ${WORK_ORDER_PRIORITIES.join(', ')}.`,
    );
  }
  return priority;
}

/**
 * Validate one status move, including the reason a status requires. A blocked
 * work order without a stated blocker is refused rather than displayed as
 * blocked with no explanation.
 */
export function assertTransition(from, to, { reason = null } = {}) {
  assertWorkOrderStatus(from, 'workOrder.status');
  assertWorkOrderStatus(to, 'workOrder.toStatus');
  if (from === to) {
    throw new EngineeringContractError(
      'work_order_unchanged',
      `Work order is already ${WORK_ORDER_STATUS_LABELS[from]}.`,
    );
  }
  if (!canTransition(from, to)) {
    throw new EngineeringContractError(
      'invalid_status_transition',
      `A work order cannot move from ${from} to ${to}. Allowed: ${allowedStatuses(from).join(', ') || 'none'}.`,
    );
  }
  if (to === 'blocked' && !optionalString(reason)) {
    throw new EngineeringContractError(
      'blocking_reason_required',
      'Moving a work order to blocked requires a reason.',
    );
  }
}

function boundedText(value, field, max, { required = false } = {}) {
  if (!required && (value == null || String(value).trim() === '')) return '';
  const text = required ? requiredString(value, field) : String(value).trim();
  if (text.length > max) {
    throw new EngineeringContractError('field_too_long', `${field} must be at most ${max} characters.`);
  }
  return text;
}

export function normalizeBranch(value = 'main') {
  const branch = boundedText(value ?? 'main', 'workspace.defaultBranch', WORKBENCH_LIMITS.maxBranch, {
    required: true,
  }) || 'main';
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(branch) || branch.includes('..') || branch.endsWith('/')) {
    throw new EngineeringContractError(
      'invalid_branch',
      'workspace.defaultBranch must be a plain branch name without "..", spaces or a trailing slash.',
    );
  }
  return branch;
}

export function normalizeActor(actor, fallback = { id: 'local-owner', name: 'Local owner' }) {
  if (actor == null) return { kind: 'human', id: fallback.id, name: fallback.name };
  if (!isPlainObject(actor)) {
    throw new EngineeringContractError('invalid_actor', 'actor must be an object.');
  }
  const kind = actor.kind == null ? 'human' : String(actor.kind).trim();
  if (!['human', 'service', 'system', 'agent'].includes(kind)) {
    throw new EngineeringContractError('invalid_actor', `Unknown actor kind: ${kind}.`);
  }
  const id = boundedText(actor.id ?? fallback.id, 'actor.id', WORKBENCH_LIMITS.maxActorId, { required: true });
  return { kind, id, name: optionalString(actor.name) || id };
}

function reference(value, field) {
  const text = optionalString(value);
  if (!text) return null;
  return boundedText(text, field, WORKBENCH_LIMITS.maxProjectReference);
}

function normalizeSkillPins(value, at = null) {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    throw new EngineeringContractError('invalid_agent_skills', 'agent.skills must be an array of { skillId, version }.');
  }
  if (value.length > WORKBENCH_LIMITS.maxSkillsPerAgent) {
    throw new EngineeringContractError(
      'agent_skill_limit',
      `agent.skills holds at most ${WORKBENCH_LIMITS.maxSkillsPerAgent} pins.`,
    );
  }
  const fallback = toIso(at || Date.now(), 'agent.skills[].pinnedAt');
  const seen = new Set();
  const list = [];
  for (const entry of value) {
    if (!isPlainObject(entry)) {
      throw new EngineeringContractError('invalid_agent_skills', 'An agent skill pin must be an object.');
    }
    const skillId = boundedText(entry.skillId, 'agent.skills[].skillId', 120, { required: true });
    const version = Number(entry.version);
    if (!Number.isInteger(version) || version < 1) {
      throw new EngineeringContractError(
        'invalid_agent_skill_version',
        'agent.skills[].version must be a positive integer.',
      );
    }
    if (seen.has(skillId)) continue;
    seen.add(skillId);
    list.push({
      skillId,
      version,
      pinnedAt: toIso(entry.pinnedAt || fallback, 'agent.skills[].pinnedAt'),
      pinnedBy: optionalString(entry.pinnedBy),
    });
  }
  return list;
}

function normalizeAdapterAllowList(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    throw new EngineeringContractError('invalid_adapter_allow_list', 'agent.allowedAdapterIds must be an array.');
  }
  const seen = new Set();
  const list = [];
  for (const entry of value) {
    const id = requiredString(entry, 'agent.allowedAdapterIds[]');
    if (!ADAPTER_CATALOG_IDS.includes(id)) {
      throw new EngineeringContractError(
        'invalid_adapter_allow_list',
        `“${id}” is not a declared tool adapter.`,
      );
    }
    if (seen.has(id)) continue;
    seen.add(id);
    list.push(id);
  }
  return list;
}

export function createAgentRecord({
  id = null,
  workspaceId,
  name,
  role = 'general',
  adapterId = 'not-connected',
  capabilities = [],
  allowedAdapterIds = [],
  skills = [],
  status = 'available',
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'agent.at');
  assertAgentStatus(status);
  const adapter = requiredString(adapterId, 'agent.adapterId');
  if (!EXECUTION_ADAPTER_IDS.includes(adapter)) {
    throw new EngineeringContractError(
      'invalid_agent_adapter',
      `agent.adapterId must be one of ${EXECUTION_ADAPTER_IDS.join(', ')}.`,
    );
  }
  return {
    format: WORKBENCH_AGENT_FORMAT,
    version: WORKBENCH_RECORD_VERSION,
    id: id ? boundedText(id, 'agent.id', 120, { required: true }) : makeId('agent'),
    workspaceId: boundedText(workspaceId, 'agent.workspaceId', 120, { required: true }),
    name: boundedText(name, 'agent.name', WORKBENCH_LIMITS.maxName, { required: true }),
    role: boundedText(role || 'general', 'agent.role', WORKBENCH_LIMITS.maxAgentRole, { required: true }),
    adapterId: adapter,
    capabilities: normalizeCapabilities(capabilities),
    allowedAdapterIds: normalizeAdapterAllowList(allowedAdapterIds),
    skills: normalizeSkillPins(skills, timestamp),
    status,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createTaskRecord({
  id = null,
  workspaceId,
  title,
  brief = '',
  workOrderId = null,
  agentId = null,
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'task.at');
  // A task starts unassigned or assigned; every other status is a recorded move.
  const status = agentId ? 'assigned' : 'queued';
  return {
    format: WORKBENCH_TASK_FORMAT,
    version: WORKBENCH_RECORD_VERSION,
    id: id ? boundedText(id, 'task.id', 120, { required: true }) : makeId('task'),
    workspaceId: boundedText(workspaceId, 'task.workspaceId', 120, { required: true }),
    title: boundedText(title, 'task.title', WORKBENCH_LIMITS.maxTitle, { required: true }),
    brief: boundedText(brief, 'task.brief', WORKBENCH_LIMITS.maxBrief),
    workOrderId: reference(workOrderId, 'task.workOrderId'),
    agentId: reference(agentId, 'task.agentId'),
    status,
    approval: { requestedAt: null, decidedAt: null, decidedBy: null },
    cancelReason: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createWorkspaceRecord({
  id = null,
  name,
  summary = '',
  mission = '',
  ownerId = 'local-owner',
  defaultBranch = 'main',
  projectForgeProjectId = null,
  status = 'active',
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'workspace.at');
  if (!WORKBENCH_WORKSPACE_STATUSES.includes(status)) {
    throw new EngineeringContractError(
      'invalid_workspace_status',
      `Unknown workspace status: ${status}.`,
    );
  }
  return {
    format: WORKBENCH_WORKSPACE_FORMAT,
    version: WORKBENCH_RECORD_VERSION,
    id: id ? boundedText(id, 'workspace.id', 120, { required: true }) : makeId('workspace'),
    name: boundedText(name, 'workspace.name', WORKBENCH_LIMITS.maxName, { required: true }),
    summary: boundedText(summary, 'workspace.summary', WORKBENCH_LIMITS.maxSummary),
    mission: boundedText(mission, 'workspace.mission', WORKBENCH_LIMITS.maxMission),
    ownerId: boundedText(ownerId || 'local-owner', 'workspace.ownerId', WORKBENCH_LIMITS.maxActorId, {
      required: true,
    }),
    defaultBranch: normalizeBranch(defaultBranch),
    projectForgeProjectId: reference(projectForgeProjectId, 'workspace.projectForgeProjectId'),
    status,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createWorkOrderRecord({
  id = null,
  workspaceId,
  title,
  brief = '',
  status = 'backlog',
  priority = 'normal',
  ownerId = 'local-owner',
  projectForgeProjectId = null,
  blockingReason = null,
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'workOrder.at');
  assertWorkOrderStatus(status);
  assertWorkOrderPriority(priority);
  if (status === 'blocked' && !optionalString(blockingReason)) {
    throw new EngineeringContractError(
      'blocking_reason_required',
      'A work order created as blocked requires a reason.',
    );
  }
  return {
    format: WORKBENCH_WORK_ORDER_FORMAT,
    version: WORKBENCH_RECORD_VERSION,
    id: id ? boundedText(id, 'workOrder.id', 120, { required: true }) : makeId('workorder'),
    workspaceId: boundedText(workspaceId, 'workOrder.workspaceId', 120, { required: true }),
    title: boundedText(title, 'workOrder.title', WORKBENCH_LIMITS.maxTitle, { required: true }),
    brief: boundedText(brief, 'workOrder.brief', WORKBENCH_LIMITS.maxBrief),
    status,
    priority,
    ownerId: boundedText(ownerId || 'local-owner', 'workOrder.ownerId', WORKBENCH_LIMITS.maxActorId, {
      required: true,
    }),
    projectForgeProjectId: reference(projectForgeProjectId, 'workOrder.projectForgeProjectId'),
    blockingReason: status === 'blocked' ? optionalString(blockingReason) : null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

/**
 * A checkpoint is an immutable capture. `digest` is a SHA-256 over the capture's
 * canonical JSON, so any reader can recompute it and see whether the record was
 * altered after it was taken.
 */
export function createCheckpointRecord({
  id = null,
  workspaceId,
  label,
  note = '',
  digest,
  capture,
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'checkpoint.at');
  const normalized = normalizeCapture(capture);
  if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest)) {
    throw new EngineeringContractError(
      'invalid_checkpoint_digest',
      'checkpoint.digest must be a SHA-256 hex digest of the capture.',
    );
  }
  return {
    format: WORKBENCH_CHECKPOINT_FORMAT,
    version: WORKBENCH_RECORD_VERSION,
    id: id ? boundedText(id, 'checkpoint.id', 120, { required: true }) : makeId('checkpoint'),
    workspaceId: boundedText(workspaceId, 'checkpoint.workspaceId', 120, { required: true }),
    label: boundedText(label, 'checkpoint.label', WORKBENCH_LIMITS.maxLabel, { required: true }),
    note: boundedText(note, 'checkpoint.note', WORKBENCH_LIMITS.maxNote),
    digest,
    capture: normalized,
    createdAt: timestamp,
  };
}

export function normalizeCapture(capture) {
  if (!isPlainObject(capture) || !isPlainObject(capture.workspace) || !Array.isArray(capture.workOrders)) {
    throw new EngineeringContractError(
      'invalid_checkpoint_capture',
      'checkpoint.capture must be { workspace, workOrders[] }.',
    );
  }
  const workspace = {
    name: boundedText(capture.workspace.name, 'checkpoint.name', WORKBENCH_LIMITS.maxName, { required: true }),
    summary: boundedText(capture.workspace.summary, 'checkpoint.summary', WORKBENCH_LIMITS.maxSummary),
    mission: boundedText(capture.workspace.mission, 'checkpoint.mission', WORKBENCH_LIMITS.maxMission),
    defaultBranch: normalizeBranch(capture.workspace.defaultBranch),
  };
  const seen = new Set();
  const workOrders = capture.workOrders.map((order) => {
    if (!isPlainObject(order)) {
      throw new EngineeringContractError('invalid_checkpoint_capture', 'A captured work order must be an object.');
    }
    const id = boundedText(order.id, 'checkpoint.workOrders[].id', 120, { required: true });
    if (seen.has(id)) {
      throw new EngineeringContractError('invalid_checkpoint_capture', `Captured work order ${id} appears twice.`);
    }
    seen.add(id);
    const status = assertWorkOrderStatus(order.status, 'checkpoint.workOrders[].status');
    const blockingReason = optionalString(order.blockingReason);
    if (status === 'blocked' && !blockingReason) {
      throw new EngineeringContractError(
        'blocking_reason_required',
        `Captured work order ${id} is blocked without a reason.`,
      );
    }
    return {
      id,
      title: boundedText(order.title, 'checkpoint.workOrders[].title', WORKBENCH_LIMITS.maxTitle, {
        required: true,
      }),
      status,
      priority: assertWorkOrderPriority(order.priority, 'checkpoint.workOrders[].priority'),
      blockingReason: status === 'blocked' ? blockingReason : null,
    };
  });
  workOrders.sort((left, right) => left.id.localeCompare(right.id));
  return { workspace, workOrders };
}

export async function checkpointDigest(capture) {
  return sha256Hex(stableStringify(normalizeCapture(capture)));
}

export function workOrderCount(count) {
  return `${count} work order${count === 1 ? '' : 's'}`;
}

/**
 * An export is self-verifying: the hash covers the payload exactly as written,
 * so a reader can recompute it without knowing anything else about the store.
 */
export async function verifyExportDocument(document) {
  const issues = [];
  if (!isPlainObject(document)) return { ok: false, issues: ['Export must be an object.'] };
  if (document.format !== WORKBENCH_EXPORT_FORMAT) issues.push('format is unknown.');
  if (!WORKBENCH_SUPPORTED_EXPORT_VERSIONS.includes(Number(document.version))) {
    issues.push('version is unsupported.');
  }
  if (document.algorithm !== WORKBENCH_EXPORT_ALGORITHM) issues.push('algorithm is unknown.');
  if (typeof document.exportHash !== 'string' || !/^[a-f0-9]{64}$/.test(document.exportHash)) {
    issues.push('exportHash is not a SHA-256 hex digest.');
  }
  if (!isPlainObject(document.payload)) {
    issues.push('payload is missing.');
  } else {
    const expected = await sha256Hex(stableStringify(document.payload));
    if (expected !== document.exportHash) issues.push('payload hash does not match exportHash.');
  }
  return { ok: issues.length === 0, issues };
}

/**
 * One comparison, used by both the restore preview and the restore itself, so
 * the two can never disagree. It reports what would change, what already
 * matches, and what a restore leaves alone.
 */
export function planRestore({ capture, workspace = null, workOrders = [] } = {}) {
  const normalized = normalizeCapture(capture);
  const current = new Map(workOrders.map((order) => [order.id, order]));
  const capturedIds = new Set(normalized.workOrders.map((order) => order.id));
  const restored = [];
  const unchanged = [];
  const skipped = [];

  for (const saved of normalized.workOrders) {
    const order = current.get(saved.id);
    if (!order) {
      skipped.push({ id: saved.id, title: saved.title, reason: 'removed' });
      continue;
    }
    const changes = [];
    if (order.title !== saved.title) changes.push({ field: 'title', from: order.title, to: saved.title });
    if (order.status !== saved.status) changes.push({ field: 'status', from: order.status, to: saved.status });
    if (order.priority !== saved.priority) changes.push({ field: 'priority', from: order.priority, to: saved.priority });
    const currentBlock = order.blockingReason || null;
    const savedBlock = saved.blockingReason || null;
    if (currentBlock !== savedBlock) {
      changes.push({ field: 'blockingReason', from: currentBlock, to: savedBlock });
    }
    if (changes.length) {
      restored.push({ id: saved.id, title: saved.title, from: order.status, to: saved.status, changes });
    } else {
      unchanged.push(saved.id);
    }
  }

  for (const order of workOrders) {
    if (!capturedIds.has(order.id)) {
      skipped.push({ id: order.id, title: order.title, reason: 'created_after' });
    }
  }

  const workspaceChanges = [];
  if (workspace) {
    for (const field of ['name', 'summary', 'mission', 'defaultBranch']) {
      const before = (workspace[field] ?? '') || '';
      const after = normalized.workspace[field] ?? '';
      if (before !== after) workspaceChanges.push({ field, from: before, to: after });
    }
  }

  return { workspaceChanges, restored, unchanged, skipped };
}

export async function verifyCheckpoint(checkpoint) {
  const issues = [];
  if (!isPlainObject(checkpoint)) return { ok: false, issues: ['Checkpoint must be an object.'] };
  if (checkpoint.format !== WORKBENCH_CHECKPOINT_FORMAT) issues.push('format is unknown.');
  if (Number(checkpoint.version) !== WORKBENCH_RECORD_VERSION) issues.push('version is unsupported.');
  if (typeof checkpoint.digest !== 'string' || !/^[a-f0-9]{64}$/.test(checkpoint.digest)) {
    issues.push('digest is not a SHA-256 hex digest.');
  }
  try {
    const expected = await checkpointDigest(checkpoint.capture);
    if (expected !== checkpoint.digest) issues.push('digest does not match the captured state.');
  } catch (error) {
    issues.push(error.message);
  }
  return { ok: issues.length === 0, issues };
}

export function createActivityRecord({
  id = null,
  workspaceId,
  sequence,
  kind,
  summary,
  actor = null,
  details = {},
  at = null,
} = {}) {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new EngineeringContractError('invalid_sequence', 'activity.sequence must be a positive integer.');
  }
  if (!WORKBENCH_ACTIVITY_KINDS.includes(kind)) {
    throw new EngineeringContractError('invalid_activity_kind', `Unknown activity kind: ${kind}.`);
  }
  if (!isPlainObject(details)) {
    throw new EngineeringContractError('invalid_activity_details', 'activity.details must be an object.');
  }
  return {
    format: WORKBENCH_ACTIVITY_FORMAT,
    version: WORKBENCH_RECORD_VERSION,
    id: id ? boundedText(id, 'activity.id', 120, { required: true }) : makeId('activity'),
    workspaceId: optionalString(workspaceId),
    sequence,
    kind,
    summary: boundedText(summary, 'activity.summary', 400, { required: true }),
    actor: normalizeActor(actor),
    details: clonePlain(details),
    createdAt: toIso(at || Date.now(), 'activity.at'),
  };
}

function assertRecordShape(record, format, extra) {
  if (!isPlainObject(record)) {
    throw new EngineeringContractError('invalid_workbench_store', 'A stored record is not an object.');
  }
  if (record.format !== format) {
    throw new EngineeringContractError('invalid_workbench_store', `A stored record has format ${record.format}.`);
  }
  if (Number(record.version) !== WORKBENCH_RECORD_VERSION) {
    throw new EngineeringContractError('invalid_workbench_store', 'A stored record has an unsupported version.');
  }
  if (typeof record.id !== 'string' || !record.id.trim()) {
    throw new EngineeringContractError('invalid_workbench_store', 'A stored record has no id.');
  }
  extra(record);
}

export function assertWorkspaceRecord(record) {
  assertRecordShape(record, WORKBENCH_WORKSPACE_FORMAT, (item) => {
    if (!WORKBENCH_WORKSPACE_STATUSES.includes(item.status)) {
      throw new EngineeringContractError('invalid_workbench_store', `Workspace ${item.id} has status ${item.status}.`);
    }
    if (typeof item.name !== 'string' || !item.name.trim()) {
      throw new EngineeringContractError('invalid_workbench_store', `Workspace ${item.id} has no name.`);
    }
  });
  return record;
}

export function assertWorkOrderRecord(record) {
  assertRecordShape(record, WORKBENCH_WORK_ORDER_FORMAT, (item) => {
    assertWorkOrderStatus(item.status, 'workOrder.status');
    assertWorkOrderPriority(item.priority, 'workOrder.priority');
    if (typeof item.workspaceId !== 'string' || !item.workspaceId.trim()) {
      throw new EngineeringContractError('invalid_workbench_store', `Work order ${item.id} has no workspaceId.`);
    }
  });
  return record;
}

export function assertCheckpointRecord(record) {
  assertRecordShape(record, WORKBENCH_CHECKPOINT_FORMAT, (item) => {
    if (typeof item.digest !== 'string' || !/^[a-f0-9]{64}$/.test(item.digest)) {
      throw new EngineeringContractError('invalid_workbench_store', `Checkpoint ${item.id} has no valid digest.`);
    }
    normalizeCapture(item.capture);
  });
  return record;
}

export function assertAgentRecord(record) {
  assertRecordShape(record, WORKBENCH_AGENT_FORMAT, (item) => {
    assertAgentStatus(item.status, 'agent.status');
    if (typeof item.workspaceId !== 'string' || !item.workspaceId.trim()) {
      throw new EngineeringContractError('invalid_workbench_store', `Agent ${item.id} has no workspaceId.`);
    }
    if (!EXECUTION_ADAPTER_IDS.includes(item.adapterId)) {
      throw new EngineeringContractError('invalid_workbench_store', `Agent ${item.id} has adapter ${item.adapterId}.`);
    }
    normalizeCapabilities(item.capabilities);
    // Pins and allow-lists arrived with version 3; older records load without
    // them and are given an empty default rather than failing.
    if (item.skills != null) {
      if (!Array.isArray(item.skills)) {
        throw new EngineeringContractError('invalid_workbench_store', `Agent ${item.id} has a non-array skills field.`);
      }
      for (const pin of item.skills) {
        if (!isPlainObject(pin) || typeof pin.skillId !== 'string' || !pin.skillId.trim()) {
          throw new EngineeringContractError('invalid_workbench_store', `Agent ${item.id} has a skill pin without a skillId.`);
        }
        if (!Number.isInteger(pin.version) || pin.version < 1) {
          throw new EngineeringContractError('invalid_workbench_store', `Agent ${item.id} pins a skill without a version.`);
        }
      }
    }
    if (item.allowedAdapterIds != null) {
      if (!Array.isArray(item.allowedAdapterIds)) {
        throw new EngineeringContractError('invalid_workbench_store', `Agent ${item.id} has a non-array adapter allow-list.`);
      }
      for (const adapterId of item.allowedAdapterIds) {
        if (!ADAPTER_CATALOG_IDS.includes(adapterId)) {
          throw new EngineeringContractError(
            'invalid_workbench_store',
            `Agent ${item.id} allows unknown tool adapter ${adapterId}.`,
          );
        }
      }
    }
  });
  return record;
}

export function assertTaskRecord(record) {
  assertRecordShape(record, WORKBENCH_TASK_FORMAT, (item) => {
    assertTaskStatus(item.status, 'task.status');
    if (typeof item.workspaceId !== 'string' || !item.workspaceId.trim()) {
      throw new EngineeringContractError('invalid_workbench_store', `Task ${item.id} has no workspaceId.`);
    }
    normalizeApproval(item.approval);
    if (item.status === 'cancelled' && !optionalString(item.cancelReason)) {
      throw new EngineeringContractError('invalid_workbench_store', `Task ${item.id} is cancelled without a reason.`);
    }
  });
  return record;
}

export function assertActivityRecord(record) {
  assertRecordShape(record, WORKBENCH_ACTIVITY_FORMAT, (item) => {
    if (!WORKBENCH_ACTIVITY_KINDS.includes(item.kind)) {
      throw new EngineeringContractError('invalid_workbench_store', `Activity ${item.id} has kind ${item.kind}.`);
    }
    if (!Number.isInteger(item.sequence) || item.sequence < 1) {
      throw new EngineeringContractError('invalid_workbench_store', `Activity ${item.id} has no sequence.`);
    }
  });
  return record;
}

/* ------------------------------------------------------------------------- */
/* Skills                                                                    */
/* ------------------------------------------------------------------------- */

export const SKILL_STATUSES = Object.freeze(['draft', 'validated', 'active', 'deprecated', 'archived']);

export const SKILL_STATUS_LABELS = Object.freeze({
  draft: 'Draft',
  validated: 'Validated',
  active: 'Active',
  deprecated: 'Deprecated',
  archived: 'Archived',
});

/**
 * Editing content creates a new version and puts the skill back to draft, so an
 * active skill is always one whose current version was validated as written.
 * Archiving is terminal: the history stays readable, but nothing is extended,
 * activated or pinned from an archived skill.
 */
export const SKILL_TRANSITIONS = Object.freeze({
  draft: Object.freeze(['validated', 'archived']),
  validated: Object.freeze(['active', 'draft', 'archived']),
  active: Object.freeze(['deprecated', 'archived']),
  deprecated: Object.freeze(['active', 'archived']),
  archived: Object.freeze([]),
});

export function isSkillStatus(value) {
  return SKILL_STATUSES.includes(value);
}

export function assertSkillStatus(value, field = 'skill.status') {
  const status = requiredString(value, field);
  if (!isSkillStatus(status)) {
    throw new EngineeringContractError('invalid_skill_status', `${field} must be one of ${SKILL_STATUSES.join(', ')}.`);
  }
  return status;
}

export function allowedSkillStatuses(from) {
  const allowed = SKILL_TRANSITIONS[from];
  return allowed ? [...allowed] : [];
}

export function assertSkillTransition(from, to) {
  assertSkillStatus(from, 'skill.status');
  assertSkillStatus(to, 'skill.toStatus');
  if (from === to) {
    throw new EngineeringContractError('skill_unchanged', `Skill is already ${SKILL_STATUS_LABELS[from]}.`);
  }
  if (!allowedSkillStatuses(from).includes(to)) {
    throw new EngineeringContractError(
      'invalid_skill_transition',
      `A skill cannot move from ${from} to ${to}. Allowed: ${allowedSkillStatuses(from).join(', ') || 'none'}.`,
    );
  }
}

function textList(value, field, { max = WORKBENCH_LIMITS.maxCapabilities, maxLength = WORKBENCH_LIMITS.maxCapability } = {}) {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    throw new EngineeringContractError('invalid_skill_field', `${field} must be an array of strings.`);
  }
  if (value.length > max) {
    throw new EngineeringContractError('skill_field_limit', `${field} holds at most ${max} entries.`);
  }
  const seen = new Set();
  const list = [];
  for (const entry of value) {
    const text = boundedText(entry, `${field}[]`, maxLength, { required: true });
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(text);
  }
  return list;
}

/** One immutable version body. Editing never rewrites an existing version. */
export function skillVersionDraft({
  instructions = '',
  capabilities = [],
  requiredPermissions = [],
  inputs = [],
  outputs = [],
  note = '',
} = {}) {
  return {
    instructions: boundedText(instructions ?? '', 'skill.instructions', WORKBENCH_LIMITS.maxInstructions),
    capabilities: textList(capabilities, 'skill.capabilities'),
    requiredPermissions: textList(requiredPermissions, 'skill.requiredPermissions', {
      max: WORKBENCH_LIMITS.maxCapabilities,
      maxLength: 60,
    }),
    inputs: textList(inputs, 'skill.inputs', { max: WORKBENCH_LIMITS.maxSkillInputs }),
    outputs: textList(outputs, 'skill.outputs', { max: WORKBENCH_LIMITS.maxSkillOutputs }),
    note: boundedText(note, 'skill.note', WORKBENCH_LIMITS.maxNote),
  };
}

/**
 * Structural validation of one version. It reports every problem rather than
 * the first so the page can show them together. Naming a permission the
 * platform does not have is an issue, never a grant: a skill cannot widen an
 * agent's rights.
 */
export function validateSkillVersion(version = {}) {
  const issues = [];
  if (!optionalString(version.instructions)) {
    issues.push({ code: 'instructions_required', message: 'The version has no instructions.' });
  }
  const capabilities = Array.isArray(version.capabilities) ? version.capabilities : [];
  if (!capabilities.length) {
    issues.push({
      code: 'capabilities_required',
      message: 'The version declares no capability, so it would give an agent nothing.',
    });
  }
  const permissions = Array.isArray(version.requiredPermissions) ? version.requiredPermissions : [];
  for (const permission of permissions) {
    if (!PERMISSION_ACTION_IDS.includes(permission)) {
      issues.push({ code: 'unknown_permission', message: `“${permission}” is not an Engineering permission action.` });
    }
  }
  return { ok: issues.length === 0, issues };
}

export function currentSkillVersion(skill) {
  if (!skill || !Array.isArray(skill.versions)) return null;
  return skill.versions.find((version) => version.number === skill.currentVersion) || null;
}

/**
 * The compatibility check every pin must pass. Its point is refusal: a skill
 * cannot lend an agent a capability the agent does not already declare, and a
 * skill that is not active cannot be pinned at all.
 */
export function checkSkillPin({ skill = null, agent = null, version = null } = {}) {
  if (!skill) return { ok: false, code: 'skill_not_found', message: 'The skill does not exist.' };
  if (!agent) return { ok: false, code: 'agent_not_found', message: 'The agent does not exist.' };
  const number = version == null ? skill.currentVersion : Number(version);
  if (!Number.isInteger(number) || number < 1) {
    return { ok: false, code: 'skill_version_not_found', message: 'A pinned version must be a positive integer.' };
  }
  const pinned = skill.versions.find((item) => item.number === number);
  if (!pinned) {
    return {
      ok: false,
      code: 'skill_version_not_found',
      message: `Version ${number} of “${skill.name}” does not exist.`,
    };
  }
  if (skill.status !== 'active') {
    return {
      ok: false,
      code: 'skill_not_active',
      message: `Skill “${skill.name}” is ${SKILL_STATUS_LABELS[skill.status] || skill.status}; only an active skill can be pinned.`,
    };
  }
  if (agent.status === 'retired') {
    return {
      ok: false,
      code: 'agent_retired',
      message: `Agent “${agent.name}” is retired and cannot take a new skill.`,
    };
  }
  const owned = new Set(
    (Array.isArray(agent.capabilities) ? agent.capabilities : []).map((item) => String(item).toLowerCase()),
  );
  const missing = pinned.capabilities.filter((capability) => !owned.has(String(capability).toLowerCase()));
  if (missing.length) {
    return {
      ok: false,
      code: 'skill_capability_unavailable',
      message: `Agent “${agent.name}” does not declare ${missing.join(', ')}; a skill cannot grant a capability the agent does not have.`,
    };
  }
  return {
    ok: true,
    code: 'ok',
    version: number,
    message: `Version ${number} of “${skill.name}” is compatible with “${agent.name}”.`,
  };
}

export function createSkillRecord({
  id = null,
  workspaceId,
  name,
  description = '',
  ownerId = 'local-owner',
  instructions = '',
  capabilities = [],
  requiredPermissions = [],
  inputs = [],
  outputs = [],
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'skill.at');
  const draft = skillVersionDraft({ instructions, capabilities, requiredPermissions, inputs, outputs });
  const author = boundedText(ownerId || 'local-owner', 'skill.ownerId', WORKBENCH_LIMITS.maxActorId, {
    required: true,
  });
  return {
    format: WORKBENCH_SKILL_FORMAT,
    version: WORKBENCH_RECORD_VERSION,
    id: id ? boundedText(id, 'skill.id', 120, { required: true }) : makeId('skill'),
    workspaceId: boundedText(workspaceId, 'skill.workspaceId', 120, { required: true }),
    name: boundedText(name, 'skill.name', WORKBENCH_LIMITS.maxName, { required: true }),
    description: boundedText(description, 'skill.description', WORKBENCH_LIMITS.maxSkillDescription),
    ownerId: author,
    status: 'draft',
    currentVersion: 1,
    versions: [{ number: 1, ...draft, createdBy: author, createdAt: timestamp }],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

/* ------------------------------------------------------------------------- */
/* Tool adapters                                                             */
/* ------------------------------------------------------------------------- */

/** Shapes that are real secret material rather than the name of one. */
const SECRET_SHAPES = /^(gh[pousr]_|github_pat_|sk-|xox[baprs]-|AKIA|ASIA|eyJ)/;

/**
 * A credential reference is a name the host resolves, never the secret. A value
 * that looks like a real token is refused here, so a pasted key fails loudly
 * instead of landing in a browser profile.
 */
export function normalizeCredentialReference(value) {
  const text = optionalString(value);
  if (!text) return null;
  if (text.length > WORKBENCH_LIMITS.maxCredentialReference) {
    throw new EngineeringContractError(
      'field_too_long',
      `adapter.credentialReference must be at most ${WORKBENCH_LIMITS.maxCredentialReference} characters.`,
    );
  }
  if (SECRET_SHAPES.test(text) || text.includes('\n')) {
    throw new EngineeringContractError(
      'credential_reference_rejected',
      'Record the name of a credential the host will resolve; secret material is refused here.',
    );
  }
  return text;
}

export function isAdapterStatus(value) {
  return ADAPTER_STATUSES.includes(value);
}

export function assertAdapterStatus(value, field = 'adapter.status') {
  const status = requiredString(value, field);
  if (!isAdapterStatus(status)) {
    throw new EngineeringContractError(
      'invalid_adapter_status',
      `${field} must be one of ${ADAPTER_STATUSES.join(', ')}.`,
    );
  }
  return status;
}

/**
 * A registered adapter starts enabled but not connected: the record says which
 * adapter you intend to use, and `connectionState` says how far configuration
 * actually got.
 */
export function createAdapterRecord({
  id = null,
  workspaceId,
  catalogId,
  credentialReference = null,
  at = null,
} = {}) {
  const entry = findAdapterCatalogEntry(catalogId);
  if (!entry) {
    throw new EngineeringContractError(
      'invalid_adapter_catalog',
      `No adapter is declared for ${catalogId || 'an empty id'}.`,
    );
  }
  const timestamp = toIso(at || Date.now(), 'adapter.at');
  const reference = normalizeCredentialReference(credentialReference);
  return {
    format: WORKBENCH_ADAPTER_FORMAT,
    version: WORKBENCH_RECORD_VERSION,
    id: id ? boundedText(id, 'adapter.id', 120, { required: true }) : makeId('adapter'),
    workspaceId: boundedText(workspaceId, 'adapter.workspaceId', 120, { required: true }),
    catalogId: entry.id,
    label: entry.label,
    provider: entry.provider,
    adapterVersion: entry.adapterVersion,
    description: entry.description,
    capabilities: [...entry.capabilities],
    operations: [...entry.operations],
    requiredPermissions: [...entry.requiredPermissions],
    approvalPolicy: entry.approvalPolicy,
    connectionState: reference ? 'configured' : 'not-connected',
    status: 'enabled',
    credentialReference: reference,
    lastTestedAt: null,
    lastTest: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function assertSkillRecord(record) {
  assertRecordShape(record, WORKBENCH_SKILL_FORMAT, (item) => {
    assertSkillStatus(item.status, 'skill.status');
    if (typeof item.workspaceId !== 'string' || !item.workspaceId.trim()) {
      throw new EngineeringContractError('invalid_workbench_store', `Skill ${item.id} has no workspaceId.`);
    }
    if (!Array.isArray(item.versions) || !item.versions.length) {
      throw new EngineeringContractError('invalid_workbench_store', `Skill ${item.id} has no versions.`);
    }
    if (item.versions.length > WORKBENCH_LIMITS.maxSkillVersions) {
      throw new EngineeringContractError(
        'invalid_workbench_store',
        `Skill ${item.id} holds more than ${WORKBENCH_LIMITS.maxSkillVersions} versions.`,
      );
    }
    const numbers = item.versions.map((version) => version?.number);
    for (const number of numbers) {
      if (!Number.isInteger(number) || number < 1) {
        throw new EngineeringContractError('invalid_workbench_store', `Skill ${item.id} has a version without a number.`);
      }
    }
    if (new Set(numbers).size !== numbers.length) {
      throw new EngineeringContractError('invalid_workbench_store', `Skill ${item.id} repeats a version number.`);
    }
    if (!numbers.includes(item.currentVersion)) {
      throw new EngineeringContractError(
        'invalid_workbench_store',
        `Skill ${item.id} names version ${item.currentVersion} as current but does not store it.`,
      );
    }
  });
  return record;
}

export function assertAdapterRecord(record) {
  assertRecordShape(record, WORKBENCH_ADAPTER_FORMAT, (item) => {
    if (!ADAPTER_CATALOG_IDS.includes(item.catalogId)) {
      throw new EngineeringContractError(
        'invalid_workbench_store',
        `Adapter ${item.id} names undeclared adapter ${item.catalogId}.`,
      );
    }
    if (!ADAPTER_CONNECTION_STATES.includes(item.connectionState)) {
      throw new EngineeringContractError(
        'invalid_workbench_store',
        `Adapter ${item.id} has connection state ${item.connectionState}.`,
      );
    }
    assertAdapterStatus(item.status, 'adapter.status');
    if (typeof item.workspaceId !== 'string' || !item.workspaceId.trim()) {
      throw new EngineeringContractError('invalid_workbench_store', `Adapter ${item.id} has no workspaceId.`);
    }
  });
  return record;
}
