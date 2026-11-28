/**
 * Durable local Workbench store.
 *
 * One JSON document holds workspaces, work orders, checkpoints and the activity
 * history. Every mutation is a transaction: the in-memory state is rolled back
 * when the storage write fails, so a reload never sees a half-applied change.
 *
 * An unreadable or newer document is never overwritten silently. The store
 * refuses writes, keeps the raw text so the owner can copy it out, and only an
 * explicit reset discards it.
 */
import { EngineeringContractError, clonePlain, isPlainObject, toIso } from '../engineering/contracts.js';
import {
  TASK_MOVABLE_STATUSES,
  TASK_STATUS_LABELS,
  WORKBENCH_CHECKPOINT_FORMAT,
  WORKBENCH_LIMITS,
  WORKBENCH_PAYLOAD_FORMAT,
  WORKBENCH_PAYLOAD_VERSION,
  WORKBENCH_STORAGE_KEY,
  WORKBENCH_STORE_FORMAT,
  WORKBENCH_STORE_VERSION,
  WORKBENCH_SUPPORTED_STORE_VERSIONS,
  WORKBENCH_WORKSPACE_FORMAT,
  WORK_ORDER_STATUS_LABELS,
  assertActivityRecord,
  assertAgentRecord,
  assertAgentStatus,
  assertCheckpointRecord,
  assertTaskRecord,
  assertTaskTransition,
  assertTransition,
  assertWorkOrderRecord,
  assertWorkspaceRecord,
  createActivityRecord,
  createAgentRecord,
  createCheckpointRecord,
  createTaskRecord,
  createWorkOrderRecord,
  createWorkspaceRecord,
  normalizeActor,
  normalizeCapture,
  planRestore,
  workOrderCount,
} from './contracts.js';

function emptyState() {
  return {
    format: WORKBENCH_STORE_FORMAT,
    version: WORKBENCH_STORE_VERSION,
    revision: 0,
    updatedAt: null,
    sequence: 0,
    migratedFrom: null,
    workspaces: [],
    workOrders: [],
    checkpoints: [],
    agents: [],
    tasks: [],
    activities: [],
  };
}

function recordArray(document, field) {
  if (!Array.isArray(document[field])) {
    throw new EngineeringContractError(
      'invalid_workbench_store',
      `Stored Workbench document has no ${field} array.`,
    );
  }
  return document[field];
}

export class WorkbenchStore {
  constructor({ storage = null, key = WORKBENCH_STORAGE_KEY, now = Date.now } = {}) {
    this.storage = storage;
    this.key = key;
    this.now = now;
    this.state = emptyState();
    this.loadError = null;
    this.raw = null;
    this.load();
  }

  load() {
    this.state = emptyState();
    this.loadError = null;
    this.raw = null;
    if (!this.storage) {
      this.loadError = {
        code: 'workbench_storage_unavailable',
        message: 'Workbench storage is unavailable in this browser.',
      };
      return this.state;
    }
    let raw;
    try {
      raw = this.storage.getItem(this.key);
    } catch (error) {
      this.loadError = { code: 'workbench_storage_unavailable', message: error.message };
      return this.state;
    }
    if (!raw) return this.state;
    try {
      const document = JSON.parse(raw);
      if (!isPlainObject(document) || document.format !== WORKBENCH_STORE_FORMAT) {
        throw new EngineeringContractError(
          'invalid_workbench_store',
          'Stored Workbench document has an unknown format.',
        );
      }
      if (!Number.isInteger(document.version) || document.version < 1) {
        throw new EngineeringContractError(
          'invalid_workbench_store',
          'Stored Workbench document has no usable version.',
        );
      }
      if (!WORKBENCH_SUPPORTED_STORE_VERSIONS.includes(document.version)) {
        throw new EngineeringContractError(
          'unsupported_workbench_store',
          `Stored Workbench version ${document.version} is not supported; this build reads up to ${WORKBENCH_STORE_VERSION}.`,
        );
      }
      // A version-1 document predates agents and tasks. It loads with empty
      // collections and is written back as version 2 on the next change; nothing
      // is dropped and the document is not rewritten during load.
      const migratedFrom = document.version < WORKBENCH_STORE_VERSION ? document.version : null;
      const workspaces = recordArray(document, 'workspaces');
      const workOrders = recordArray(document, 'workOrders');
      const checkpoints = recordArray(document, 'checkpoints');
      const activities = recordArray(document, 'activities');
      const agents = migratedFrom ? [] : recordArray(document, 'agents');
      const tasks = migratedFrom ? [] : recordArray(document, 'tasks');
      workspaces.forEach(assertWorkspaceRecord);
      workOrders.forEach(assertWorkOrderRecord);
      checkpoints.forEach(assertCheckpointRecord);
      activities.forEach(assertActivityRecord);
      agents.forEach(assertAgentRecord);
      tasks.forEach(assertTaskRecord);

      const workspaceIds = new Set(workspaces.map((workspace) => workspace.id));
      for (const order of workOrders) {
        if (!workspaceIds.has(order.workspaceId)) {
          throw new EngineeringContractError(
            'invalid_workbench_store',
            `Work order ${order.id} points at a missing workspace.`,
          );
        }
      }
      for (const checkpoint of checkpoints) {
        if (!workspaceIds.has(checkpoint.workspaceId)) {
          throw new EngineeringContractError(
            'invalid_workbench_store',
            `Checkpoint ${checkpoint.id} points at a missing workspace.`,
          );
        }
      }
      const agentsById = new Map(agents.map((agent) => [agent.id, agent]));
      const workOrderIds = new Set(workOrders.map((order) => order.id));
      for (const agent of agents) {
        if (!workspaceIds.has(agent.workspaceId)) {
          throw new EngineeringContractError(
            'invalid_workbench_store',
            `Agent ${agent.id} points at a missing workspace.`,
          );
        }
      }
      for (const task of tasks) {
        if (!workspaceIds.has(task.workspaceId)) {
          throw new EngineeringContractError(
            'invalid_workbench_store',
            `Task ${task.id} points at a missing workspace.`,
          );
        }
        if (task.agentId) {
          const agent = agentsById.get(task.agentId);
          if (!agent) {
            throw new EngineeringContractError(
              'invalid_workbench_store',
              `Task ${task.id} points at a missing agent.`,
            );
          }
          if (agent.workspaceId !== task.workspaceId) {
            throw new EngineeringContractError(
              'invalid_workbench_store',
              `Task ${task.id} and its agent belong to different workspaces.`,
            );
          }
        }
        if (task.workOrderId && !workOrderIds.has(task.workOrderId)) {
          throw new EngineeringContractError(
            'invalid_workbench_store',
            `Task ${task.id} points at a missing work order.`,
          );
        }
      }
      const sequence = Number.isInteger(document.sequence) ? document.sequence : 0;
      const highest = activities.reduce((max, item) => Math.max(max, item.sequence), 0);

      this.state = {
        format: WORKBENCH_STORE_FORMAT,
        version: WORKBENCH_STORE_VERSION,
        revision: Number.isInteger(document.revision) ? document.revision : 0,
        updatedAt: document.updatedAt ?? null,
        sequence: Math.max(sequence, highest),
        migratedFrom,
        workspaces: clonePlain(workspaces),
        workOrders: clonePlain(workOrders),
        checkpoints: clonePlain(checkpoints),
        agents: clonePlain(agents),
        tasks: clonePlain(tasks),
        activities: clonePlain(activities),
      };
    } catch (error) {
      this.loadError = { code: error.code || 'invalid_workbench_store', message: error.message };
      this.raw = raw;
      this.state = emptyState();
    }
    return this.state;
  }

  assertUsable() {
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
  }

  persist() {
    if (!this.storage) {
      throw new EngineeringContractError(
        'workbench_storage_unavailable',
        'Workbench storage is unavailable in this browser.',
      );
    }
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    const document = {
      format: WORKBENCH_STORE_FORMAT,
      version: WORKBENCH_STORE_VERSION,
      revision: this.state.revision,
      updatedAt: new Date(this.now()).toISOString(),
      sequence: this.state.sequence,
      workspaces: this.state.workspaces,
      workOrders: this.state.workOrders,
      checkpoints: this.state.checkpoints,
      agents: this.state.agents,
      tasks: this.state.tasks,
      activities: this.state.activities,
    };
    try {
      this.storage.setItem(this.key, JSON.stringify(document));
      this.state.updatedAt = document.updatedAt;
    } catch (error) {
      throw new EngineeringContractError('workbench_storage_failed', error.message);
    }
  }

  transaction(fn) {
    this.assertUsable();
    const before = clonePlain(this.state);
    try {
      const result = fn();
      this.state.revision = before.revision + 1;
      this.state.updatedAt = new Date(this.now()).toISOString();
      this.persist();
      return result;
    } catch (error) {
      this.state = before;
      throw error;
    }
  }

  /** Append one activity record inside the caller's transaction. */
  recordActivity({ workspaceId = null, kind, summary, actor = null, details = {}, at = null }) {
    const sequence = this.state.sequence + 1;
    const record = createActivityRecord({
      workspaceId,
      sequence,
      kind,
      summary,
      actor: normalizeActor(actor),
      details,
      at: at || this.now(),
    });
    this.state.sequence = sequence;
    this.state.activities.push(record);
    return record;
  }

  listWorkspaces({ includeArchived = true } = {}) {
    return this.state.workspaces
      .filter((workspace) => includeArchived || workspace.status === 'active')
      .map((workspace) => clonePlain(workspace));
  }

  getWorkspace(workspaceId) {
    const workspace = this.state.workspaces.find((item) => item.id === workspaceId);
    return workspace ? clonePlain(workspace) : null;
  }

  listWorkOrders(workspaceId = null) {
    const orders = workspaceId
      ? this.state.workOrders.filter((order) => order.workspaceId === workspaceId)
      : this.state.workOrders;
    return clonePlain(orders);
  }

  getWorkOrder(workOrderId) {
    const order = this.state.workOrders.find((item) => item.id === workOrderId);
    return order ? clonePlain(order) : null;
  }

  listCheckpoints(workspaceId = null) {
    const checkpoints = workspaceId
      ? this.state.checkpoints.filter((checkpoint) => checkpoint.workspaceId === workspaceId)
      : this.state.checkpoints;
    return clonePlain(checkpoints);
  }

  getCheckpoint(checkpointId) {
    const checkpoint = this.state.checkpoints.find((item) => item.id === checkpointId);
    return checkpoint ? clonePlain(checkpoint) : null;
  }

  listAgents(workspaceId = null) {
    const agents = workspaceId
      ? this.state.agents.filter((agent) => agent.workspaceId === workspaceId)
      : this.state.agents;
    return clonePlain(agents);
  }

  getAgent(agentId) {
    const agent = this.state.agents.find((item) => item.id === agentId);
    return agent ? clonePlain(agent) : null;
  }

  listTasks(workspaceId = null) {
    const tasks = workspaceId
      ? this.state.tasks.filter((task) => task.workspaceId === workspaceId)
      : this.state.tasks;
    return clonePlain(tasks);
  }

  getTask(taskId) {
    const task = this.state.tasks.find((item) => item.id === taskId);
    return task ? clonePlain(task) : null;
  }

  listActivities({ workspaceId = null, limit = null } = {}) {
    let activities = this.state.activities;
    if (workspaceId) activities = activities.filter((item) => item.workspaceId === workspaceId);
    if (limit != null) activities = activities.slice(-Math.max(0, Number(limit)));
    return activities.map((item) => clonePlain(item));
  }

  createWorkspace({
    name,
    summary = '',
    mission = '',
    ownerId = 'local-owner',
    defaultBranch = 'main',
    projectForgeProjectId = null,
    actor = null,
    at = null,
  } = {}) {
    this.assertUsable();
    if (this.state.workspaces.length >= WORKBENCH_LIMITS.maxWorkspaces) {
      throw new EngineeringContractError(
        'workspace_limit_reached',
        `This store already holds ${WORKBENCH_LIMITS.maxWorkspaces} workspaces.`,
      );
    }
    const record = createWorkspaceRecord({
      name,
      summary,
      mission,
      ownerId,
      defaultBranch,
      projectForgeProjectId,
      at: at || this.now(),
    });
    if (this.state.workspaces.some((workspace) => workspace.id === record.id)) {
      throw new EngineeringContractError('workspace_exists', `Workspace ${record.id} already exists.`);
    }
    this.transaction(() => {
      this.state.workspaces.push(record);
      this.recordActivity({
        workspaceId: record.id,
        kind: 'workspace.created',
        summary: `Created workspace “${record.name}”.`,
        actor,
        details: { defaultBranch: record.defaultBranch },
        at: record.createdAt,
      });
    });
    return { workspace: clonePlain(record) };
  }

  setWorkspaceArchived({ workspaceId, archived = true, actor = null, at = null } = {}) {
    this.assertUsable();
    const workspace = this.state.workspaces.find((item) => item.id === workspaceId);
    if (!workspace) {
      throw new EngineeringContractError('workspace_not_found', `Workspace ${workspaceId} does not exist.`);
    }
    const status = archived ? 'archived' : 'active';
    if (workspace.status === status) {
      throw new EngineeringContractError(
        'workspace_unchanged',
        `Workspace is already ${status === 'archived' ? 'archived' : 'active'}.`,
      );
    }
    const timestamp = toIso(at || this.now(), 'workspace.at');
    this.transaction(() => {
      workspace.status = status;
      workspace.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: archived ? 'workspace.archived' : 'workspace.unarchived',
        summary: archived ? `Archived workspace “${workspace.name}”.` : `Unarchived workspace “${workspace.name}”.`,
        actor,
        at: timestamp,
      });
    });
    return { workspace: clonePlain(workspace) };
  }

  createWorkOrder({
    workspaceId,
    title,
    brief = '',
    priority = 'normal',
    ownerId = 'local-owner',
    projectForgeProjectId = null,
    actor = null,
    at = null,
  } = {}) {
    this.assertUsable();
    const workspace = this.state.workspaces.find((item) => item.id === workspaceId);
    if (!workspace) {
      throw new EngineeringContractError('workspace_not_found', `Workspace ${workspaceId} does not exist.`);
    }
    if (workspace.status !== 'active') {
      throw new EngineeringContractError(
        'workspace_archived',
        `Workspace “${workspace.name}” is archived; unarchive it before adding work orders.`,
      );
    }
    const existing = this.state.workOrders.filter((order) => order.workspaceId === workspaceId).length;
    if (existing >= WORKBENCH_LIMITS.maxWorkOrdersPerWorkspace) {
      throw new EngineeringContractError(
        'work_order_limit_reached',
        `This workspace already holds ${WORKBENCH_LIMITS.maxWorkOrdersPerWorkspace} work orders.`,
      );
    }
    const record = createWorkOrderRecord({
      workspaceId,
      title,
      brief,
      priority,
      ownerId,
      projectForgeProjectId,
      at: at || this.now(),
    });
    this.transaction(() => {
      this.state.workOrders.push(record);
      this.recordActivity({
        workspaceId,
        kind: 'workorder.created',
        summary: `Added work order “${record.title}” to ${WORK_ORDER_STATUS_LABELS[record.status]}.`,
        actor,
        details: { workOrderId: record.id, status: record.status, priority: record.priority },
        at: record.createdAt,
      });
    });
    return { workOrder: clonePlain(record) };
  }

  moveWorkOrder({ workspaceId, workOrderId, status, reason = null, actor = null, at = null } = {}) {
    this.assertUsable();
    const order = this.state.workOrders.find(
      (item) => item.id === workOrderId && item.workspaceId === workspaceId,
    );
    if (!order) {
      throw new EngineeringContractError(
        'work_order_not_found',
        `Work order ${workOrderId} does not exist in workspace ${workspaceId}.`,
      );
    }
    assertTransition(order.status, status, { reason });
    const from = order.status;
    const timestamp = toIso(at || this.now(), 'workOrder.at');
    this.transaction(() => {
      order.status = status;
      order.blockingReason = status === 'blocked' ? String(reason).trim() : null;
      order.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'workorder.moved',
        summary: `Moved “${order.title}” from ${WORK_ORDER_STATUS_LABELS[from]} to ${WORK_ORDER_STATUS_LABELS[status]}.`,
        actor,
        details: {
          workOrderId: order.id,
          from,
          to: status,
          reason: status === 'blocked' ? String(reason).trim() : null,
        },
        at: timestamp,
      });
    });
    return { workOrder: clonePlain(order) };
  }

  registerAgent({
    workspaceId,
    name,
    role = 'general',
    adapterId = 'not-connected',
    capabilities = [],
    actor = null,
    at = null,
  } = {}) {
    this.assertUsable();
    const workspace = this.state.workspaces.find((item) => item.id === workspaceId);
    if (!workspace) {
      throw new EngineeringContractError('workspace_not_found', `Workspace ${workspaceId} does not exist.`);
    }
    if (workspace.status !== 'active') {
      throw new EngineeringContractError(
        'workspace_archived',
        `Workspace “${workspace.name}” is archived; unarchive it before registering agents.`,
      );
    }
    const existing = this.state.agents.filter((agent) => agent.workspaceId === workspaceId).length;
    if (existing >= WORKBENCH_LIMITS.maxAgentsPerWorkspace) {
      throw new EngineeringContractError(
        'agent_limit_reached',
        `This workspace already holds ${WORKBENCH_LIMITS.maxAgentsPerWorkspace} agents.`,
      );
    }
    const record = createAgentRecord({
      workspaceId,
      name,
      role,
      adapterId,
      capabilities,
      at: at || this.now(),
    });
    this.transaction(() => {
      this.state.agents.push(record);
      this.recordActivity({
        workspaceId,
        kind: 'agent.registered',
        summary: `Registered agent “${record.name}” (${record.role}); adapter ${record.adapterId}, not connected.`,
        actor,
        details: { agentId: record.id, adapterId: record.adapterId, role: record.role },
        at: record.createdAt,
      });
    });
    return { agent: clonePlain(record) };
  }

  setAgentStatus({ workspaceId, agentId, status, actor = null, at = null } = {}) {
    this.assertUsable();
    const agent = this.state.agents.find(
      (item) => item.id === agentId && item.workspaceId === workspaceId,
    );
    if (!agent) {
      throw new EngineeringContractError(
        'agent_not_found',
        `Agent ${agentId} does not exist in workspace ${workspaceId}.`,
      );
    }
    assertAgentStatus(status);
    if (status === agent.status) {
      throw new EngineeringContractError('agent_unchanged', `Agent is already ${status}.`);
    }
    const previous = agent.status;
    const timestamp = toIso(at || this.now(), 'agent.at');
    this.transaction(() => {
      agent.status = status;
      agent.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'agent.status-changed',
        summary: `Agent “${agent.name}” is now ${agent.status}.`,
        actor,
        details: { agentId: agent.id, from: previous, to: agent.status },
        at: timestamp,
      });
    });
    return { agent: clonePlain(agent) };
  }

  createTask({
    workspaceId,
    title,
    brief = '',
    workOrderId = null,
    agentId = null,
    actor = null,
    at = null,
  } = {}) {
    this.assertUsable();
    const workspace = this.state.workspaces.find((item) => item.id === workspaceId);
    if (!workspace) {
      throw new EngineeringContractError('workspace_not_found', `Workspace ${workspaceId} does not exist.`);
    }
    if (workspace.status !== 'active') {
      throw new EngineeringContractError(
        'workspace_archived',
        `Workspace “${workspace.name}” is archived; unarchive it before creating tasks.`,
      );
    }
    const existing = this.state.tasks.filter((task) => task.workspaceId === workspaceId).length;
    if (existing >= WORKBENCH_LIMITS.maxTasksPerWorkspace) {
      throw new EngineeringContractError(
        'task_limit_reached',
        `This workspace already holds ${WORKBENCH_LIMITS.maxTasksPerWorkspace} tasks.`,
      );
    }
    if (workOrderId) this.requireWorkOrderIn(workspaceId, workOrderId);
    if (agentId) this.requireAvailableAgent(workspaceId, agentId);
    const record = createTaskRecord({
      workspaceId,
      title,
      brief,
      workOrderId,
      agentId,
      at: at || this.now(),
    });
    this.transaction(() => {
      this.state.tasks.push(record);
      this.recordActivity({
        workspaceId,
        kind: 'task.created',
        summary: `Added task “${record.title}” to ${TASK_STATUS_LABELS[record.status]}.`,
        actor,
        details: { taskId: record.id, agentId: record.agentId, workOrderId: record.workOrderId },
        at: record.createdAt,
      });
    });
    return { task: clonePlain(record) };
  }

  requireWorkOrderIn(workspaceId, workOrderId) {
    const order = this.state.workOrders.find(
      (item) => item.id === workOrderId && item.workspaceId === workspaceId,
    );
    if (!order) {
      throw new EngineeringContractError(
        'work_order_not_found',
        `Work order ${workOrderId} does not exist in workspace ${workspaceId}.`,
      );
    }
    return order;
  }

  requireAvailableAgent(workspaceId, agentId) {
    const agent = this.state.agents.find(
      (item) => item.id === agentId && item.workspaceId === workspaceId,
    );
    if (!agent) {
      throw new EngineeringContractError(
        'agent_not_found',
        `Agent ${agentId} does not exist in workspace ${workspaceId}.`,
      );
    }
    if (agent.status !== 'available') {
      throw new EngineeringContractError(
        'agent_unavailable',
        `Agent “${agent.name}” is ${agent.status} and cannot take new work.`,
      );
    }
    return agent;
  }

  assignTask({ workspaceId, taskId, agentId, actor = null, at = null } = {}) {
    this.assertUsable();
    const task = this.state.tasks.find(
      (item) => item.id === taskId && item.workspaceId === workspaceId,
    );
    if (!task) {
      throw new EngineeringContractError(
        'task_not_found',
        `Task ${taskId} does not exist in workspace ${workspaceId}.`,
      );
    }
    if (task.status !== 'queued' && task.status !== 'assigned') {
      throw new EngineeringContractError(
        'task_not_assignable',
        `A task that is ${TASK_STATUS_LABELS[task.status]} cannot be assigned; only queued or assigned tasks can.`,
      );
    }
    const agent = this.requireAvailableAgent(workspaceId, agentId);
    if (task.agentId === agent.id && task.status === 'assigned') {
      throw new EngineeringContractError('task_unchanged', `Task is already assigned to “${agent.name}”.`);
    }
    const timestamp = toIso(at || this.now(), 'task.at');
    this.transaction(() => {
      task.agentId = agent.id;
      task.status = 'assigned';
      task.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'task.assigned',
        summary: `Assigned “${task.title}” to agent “${agent.name}”.`,
        actor,
        details: { taskId: task.id, agentId: agent.id },
        at: timestamp,
      });
    });
    return { task: clonePlain(task) };
  }

  /**
   * Moves a task between the operator-driven statuses. Approval and
   * cancellation are deliberately not reachable here: they have their own
   * methods, their own reasons and, for approval, a stricter permission.
   * Sending a task back clears the approval request it was sent back from, and
   * moving it to queued releases its agent.
   */
  moveTask({ workspaceId, taskId, status, actor = null, at = null } = {}) {
    this.assertUsable();
    const task = this.state.tasks.find(
      (item) => item.id === taskId && item.workspaceId === workspaceId,
    );
    if (!task) {
      throw new EngineeringContractError(
        'task_not_found',
        `Task ${taskId} does not exist in workspace ${workspaceId}.`,
      );
    }
    if (!TASK_MOVABLE_STATUSES.includes(status)) {
      throw new EngineeringContractError(
        'task_status_has_own_action',
        status === 'approved'
          ? 'Approval is a separate action that needs workbench.approve.'
          : 'Cancellation is a separate action that needs a stated reason.',
      );
    }
    assertTaskTransition(task.status, status);
    if ((status === 'assigned' || status === 'in-progress') && !task.agentId) {
      throw new EngineeringContractError(
        'task_unassigned',
        'Assign the task to an available agent before moving it into work.',
      );
    }
    // Requeueing releases the agent, so a paused agent cannot trap the record.
    if (task.agentId && status !== 'queued') this.requireAvailableAgent(workspaceId, task.agentId);
    const from = task.status;
    const timestamp = toIso(at || this.now(), 'task.at');
    this.transaction(() => {
      task.status = status;
      task.updatedAt = timestamp;
      if (status === 'queued') task.agentId = null;
      if (status === 'awaiting-approval') {
        task.approval = { requestedAt: timestamp, decidedAt: null, decidedBy: null };
      } else if (from === 'awaiting-approval') {
        // The request belonged to the round trip that just ended; a sent-back
        // task must not keep claiming that an approval is pending.
        task.approval = { requestedAt: null, decidedAt: null, decidedBy: null };
      }
      this.recordActivity({
        workspaceId,
        kind: 'task.moved',
        summary: `Moved task “${task.title}” from ${TASK_STATUS_LABELS[from]} to ${TASK_STATUS_LABELS[status]}.`,
        actor,
        details: { taskId: task.id, from, to: status, agentId: task.agentId },
        at: timestamp,
      });
    });
    return { task: clonePlain(task) };
  }

  approveTask({ workspaceId, taskId, actor = null, at = null } = {}) {
    this.assertUsable();
    const task = this.state.tasks.find(
      (item) => item.id === taskId && item.workspaceId === workspaceId,
    );
    if (!task) {
      throw new EngineeringContractError(
        'task_not_found',
        `Task ${taskId} does not exist in workspace ${workspaceId}.`,
      );
    }
    assertTaskTransition(task.status, 'approved');
    const timestamp = toIso(at || this.now(), 'task.at');
    const decidedBy = actor?.id || 'local-owner';
    this.transaction(() => {
      task.status = 'approved';
      task.approval = {
        requestedAt: task.approval?.requestedAt || task.updatedAt || timestamp,
        decidedAt: timestamp,
        decidedBy,
      };
      task.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'task.approved',
        summary: `Approved task “${task.title}”.`,
        actor,
        details: { taskId: task.id, decidedBy },
        at: timestamp,
      });
    });
    return { task: clonePlain(task) };
  }

  cancelTask({ workspaceId, taskId, reason, actor = null, at = null } = {}) {
    this.assertUsable();
    const task = this.state.tasks.find(
      (item) => item.id === taskId && item.workspaceId === workspaceId,
    );
    if (!task) {
      throw new EngineeringContractError(
        'task_not_found',
        `Task ${taskId} does not exist in workspace ${workspaceId}.`,
      );
    }
    assertTaskTransition(task.status, 'cancelled', { reason });
    const why = String(reason).trim();
    const timestamp = toIso(at || this.now(), 'task.at');
    this.transaction(() => {
      task.status = 'cancelled';
      task.cancelReason = why;
      task.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'task.cancelled',
        summary: `Cancelled task “${task.title}”: ${why}`,
        actor,
        details: { taskId: task.id, reason: why },
        at: timestamp,
      });
    });
    return { task: clonePlain(task) };
  }

  /** The exact capture a checkpoint would store, without writing anything. */
  previewCheckpoint(workspaceId) {
    const workspace = this.getWorkspace(workspaceId);
    if (!workspace) {
      throw new EngineeringContractError('workspace_not_found', `Workspace ${workspaceId} does not exist.`);
    }
    return normalizeCapture({
      workspace: {
        name: workspace.name,
        summary: workspace.summary,
        mission: workspace.mission,
        defaultBranch: workspace.defaultBranch,
      },
      workOrders: this.listWorkOrders(workspaceId).map((order) => ({
        id: order.id,
        title: order.title,
        status: order.status,
        priority: order.priority,
        blockingReason: order.blockingReason,
      })),
    });
  }

  createCheckpoint({ workspaceId, label, note = '', digest, actor = null, at = null } = {}) {
    this.assertUsable();
    const workspace = this.state.workspaces.find((item) => item.id === workspaceId);
    if (!workspace) {
      throw new EngineeringContractError('workspace_not_found', `Workspace ${workspaceId} does not exist.`);
    }
    const existing = this.state.checkpoints.filter((item) => item.workspaceId === workspaceId).length;
    if (existing >= WORKBENCH_LIMITS.maxCheckpointsPerWorkspace) {
      throw new EngineeringContractError(
        'checkpoint_limit_reached',
        `This workspace already holds ${WORKBENCH_LIMITS.maxCheckpointsPerWorkspace} checkpoints.`,
      );
    }
    const capture = this.previewCheckpoint(workspaceId);
    const record = createCheckpointRecord({
      workspaceId,
      label,
      note,
      digest,
      capture,
      at: at || this.now(),
    });
    this.transaction(() => {
      this.state.checkpoints.push(record);
      this.recordActivity({
        workspaceId,
        kind: 'checkpoint.created',
        summary: `Captured checkpoint “${record.label}” (${workOrderCount(record.capture.workOrders.length)}).`,
        actor,
        details: { checkpointId: record.id, digest: record.digest },
        at: record.createdAt,
      });
    });
    return { checkpoint: clonePlain(record) };
  }

  /**
   * Restore is forward-only. It applies the captured fields to records that
   * still exist, leaves later work orders alone and reports both, then records
   * the restore as new activity. Nothing is deleted and no checkpoint is edited.
   */
  restoreCheckpoint({ checkpointId, actor = null, at = null } = {}) {
    this.assertUsable();
    const checkpoint = this.state.checkpoints.find((item) => item.id === checkpointId);
    if (!checkpoint) {
      throw new EngineeringContractError('checkpoint_not_found', `Checkpoint ${checkpointId} does not exist.`);
    }
    const workspace = this.state.workspaces.find((item) => item.id === checkpoint.workspaceId);
    if (!workspace) {
      throw new EngineeringContractError(
        'workspace_not_found',
        `Checkpoint ${checkpointId} points at a missing workspace.`,
      );
    }
    const capture = checkpoint.capture;
    const currentOrders = this.state.workOrders.filter((order) => order.workspaceId === workspace.id);
    // The same plan the checkpoint preview shows; the restore applies exactly it.
    const plan = planRestore({ capture, workspace, workOrders: currentOrders });
    const savedById = new Map(capture.workOrders.map((order) => [order.id, order]));
    const currentById = new Map(currentOrders.map((order) => [order.id, order]));

    const timestamp = toIso(at || this.now(), 'checkpoint.at');
    this.transaction(() => {
      for (const change of plan.workspaceChanges) {
        workspace[change.field] = capture.workspace[change.field] ?? '';
      }
      workspace.updatedAt = timestamp;
      for (const update of plan.restored) {
        const current = currentById.get(update.id);
        const saved = savedById.get(update.id);
        for (const change of update.changes) {
          current[change.field] = saved[change.field];
        }
        current.updatedAt = timestamp;
      }
      this.recordActivity({
        workspaceId: workspace.id,
        kind: 'checkpoint.restored',
        summary: `Restored checkpoint “${checkpoint.label}”: ${plan.restored.length} updated, ${plan.skipped.length} skipped.`,
        actor,
        details: {
          checkpointId,
          restored: plan.restored.map((item) => item.id),
          skipped: plan.skipped,
          workspaceFields: plan.workspaceChanges.map((change) => change.field),
        },
        at: timestamp,
      });
    });
    return {
      workspace: clonePlain(workspace),
      checkpoint: clonePlain(checkpoint),
      restored: clonePlain(plan.restored),
      skipped: clonePlain(plan.skipped),
      unchanged: [...plan.unchanged],
      workspaceChanges: clonePlain(plan.workspaceChanges),
    };
  }

  exportWorkspace(workspaceId) {
    const workspace = this.getWorkspace(workspaceId);
    if (!workspace) {
      throw new EngineeringContractError('workspace_not_found', `Workspace ${workspaceId} does not exist.`);
    }
    const workOrders = this.listWorkOrders(workspaceId);
    const checkpoints = this.listCheckpoints(workspaceId);
    const agents = this.listAgents(workspaceId);
    const tasks = this.listTasks(workspaceId);
    const activities = this.listActivities({ workspaceId });
    return {
      format: WORKBENCH_PAYLOAD_FORMAT,
      version: WORKBENCH_PAYLOAD_VERSION,
      exportedAt: new Date(this.now()).toISOString(),
      workspace,
      counts: {
        workOrders: workOrders.length,
        checkpoints: checkpoints.length,
        agents: agents.length,
        tasks: tasks.length,
        activities: activities.length,
      },
      workOrders,
      checkpoints,
      agents,
      tasks,
      activities,
    };
  }

  /**
   * Explicit recovery for an unreadable document. The raw text is dropped only
   * here, after the owner has chosen to start empty.
   */
  resetCorrupt() {
    if (!this.loadError) {
      throw new EngineeringContractError(
        'workbench_store_healthy',
        'The stored Workbench document is readable; reset is refused.',
      );
    }
    if (this.loadError.code === 'workbench_storage_unavailable') {
      throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    }
    try {
      this.storage.removeItem(this.key);
    } catch (error) {
      throw new EngineeringContractError('workbench_storage_failed', error.message);
    }
    this.state = emptyState();
    this.loadError = null;
    this.raw = null;
    return this.snapshot();
  }

  snapshot() {
    return {
      format: WORKBENCH_STORE_FORMAT,
      version: WORKBENCH_STORE_VERSION,
      revision: this.state.revision,
      updatedAt: this.state.updatedAt,
      storeVersion: WORKBENCH_STORE_VERSION,
      migratedFrom: this.state.migratedFrom,
      workspaceCount: this.state.workspaces.length,
      activeWorkspaceCount: this.state.workspaces.filter((workspace) => workspace.status === 'active').length,
      workOrderCount: this.state.workOrders.length,
      checkpointCount: this.state.checkpoints.length,
      agentCount: this.state.agents.length,
      taskCount: this.state.tasks.length,
      activityCount: this.state.activities.length,
      loadError: this.loadError,
      formats: {
        workspace: WORKBENCH_WORKSPACE_FORMAT,
        checkpoint: WORKBENCH_CHECKPOINT_FORMAT,
      },
    };
  }
}
