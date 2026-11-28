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
import {
  EngineeringContractError,
  clonePlain,
  isPlainObject,
  stableStringify,
  toIso,
} from '../engineering/contracts.js';
import {
  ADAPTER_CATALOG_IDS,
  ADAPTER_CONNECTION_LABELS,
  ADAPTER_STATUS_LABELS,
  allowedAdapterStatuses,
  probeAdapter,
} from './adapters.js';
import {
  SKILL_STATUS_LABELS,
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
  assertAdapterRecord,
  assertAdapterStatus,
  assertAgentRecord,
  assertAgentStatus,
  assertCheckpointRecord,
  assertSkillRecord,
  assertSkillStatus,
  assertSkillTransition,
  assertTaskRecord,
  assertTaskTransition,
  assertTransition,
  assertWorkOrderRecord,
  assertWorkspaceRecord,
  checkSkillPin,
  createActivityRecord,
  createAdapterRecord,
  createAgentRecord,
  createCheckpointRecord,
  createSkillRecord,
  createTaskRecord,
  createWorkOrderRecord,
  createWorkspaceRecord,
  currentSkillVersion,
  normalizeActor,
  normalizeCapture,
  normalizeCredentialReference,
  planRestore,
  skillVersionDraft,
  validateSkillVersion,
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
    skills: [],
    adapters: [],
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
      // Each collection arrived in a later version: agents and tasks in 2,
      // skills and adapters in 3. A document that predates one loads with that
      // collection empty; nothing is invented and nothing already stored is lost.
      const version = document.version;
      const workspaces = recordArray(document, 'workspaces');
      const workOrders = recordArray(document, 'workOrders');
      const checkpoints = recordArray(document, 'checkpoints');
      const activities = recordArray(document, 'activities');
      const agents = version < 2 ? [] : recordArray(document, 'agents');
      const tasks = version < 2 ? [] : recordArray(document, 'tasks');
      const skills = version < 3 ? [] : recordArray(document, 'skills');
      const adapters = version < 3 ? [] : recordArray(document, 'adapters');
      workspaces.forEach(assertWorkspaceRecord);
      workOrders.forEach(assertWorkOrderRecord);
      checkpoints.forEach(assertCheckpointRecord);
      activities.forEach(assertActivityRecord);
      agents.forEach(assertAgentRecord);
      tasks.forEach(assertTaskRecord);
      skills.forEach(assertSkillRecord);
      adapters.forEach(assertAdapterRecord);
      // Pins and allow-lists arrived with version 3: an older agent record has none.
      const upgradedAgents = agents.map((agent) => ({
        ...agent,
        allowedAdapterIds: Array.isArray(agent.allowedAdapterIds) ? agent.allowedAdapterIds : [],
        skills: Array.isArray(agent.skills) ? agent.skills : [],
      }));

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
      const agentsById = new Map(upgradedAgents.map((agent) => [agent.id, agent]));
      const workOrderIds = new Set(workOrders.map((order) => order.id));
      for (const agent of upgradedAgents) {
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
      const skillsById = new Map(skills.map((skill) => [skill.id, skill]));
      for (const skill of skills) {
        if (!workspaceIds.has(skill.workspaceId)) {
          throw new EngineeringContractError(
            'invalid_workbench_store',
            `Skill ${skill.id} points at a missing workspace.`,
          );
        }
      }
      for (const adapter of adapters) {
        if (!workspaceIds.has(adapter.workspaceId)) {
          throw new EngineeringContractError(
            'invalid_workbench_store',
            `Adapter ${adapter.id} points at a missing workspace.`,
          );
        }
      }
      for (const agent of upgradedAgents) {
        for (const pin of agent.skills) {
          const skill = skillsById.get(pin.skillId);
          if (!skill) {
            throw new EngineeringContractError(
              'invalid_workbench_store',
              `Agent ${agent.id} pins a missing skill.`,
            );
          }
          if (skill.workspaceId !== agent.workspaceId) {
            throw new EngineeringContractError(
              'invalid_workbench_store',
              `Agent ${agent.id} pins a skill from another workspace.`,
            );
          }
          if (pin.version > skill.currentVersion) {
            throw new EngineeringContractError(
              'invalid_workbench_store',
              `Agent ${agent.id} pins version ${pin.version} of skill ${skill.id}, which only reaches ${skill.currentVersion}.`,
            );
          }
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
        agents: clonePlain(upgradedAgents),
        tasks: clonePlain(tasks),
        skills: clonePlain(skills),
        adapters: clonePlain(adapters),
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
      skills: this.state.skills,
      adapters: this.state.adapters,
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

  /**
   * Record which ProjectForge project a work order belongs to. The caller
   * verifies the reference against ProjectForge first; the store only keeps the
   * decision and its activity record, so nothing here claims a generation.
   */
  setWorkOrderProjectForge({
    workspaceId,
    workOrderId,
    projectForgeProjectId = null,
    projectName = null,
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
        `Workspace “${workspace.name}” is archived; unarchive it before linking work to ProjectForge.`,
      );
    }
    const order = this.state.workOrders.find(
      (item) => item.id === workOrderId && item.workspaceId === workspaceId,
    );
    if (!order) {
      throw new EngineeringContractError(
        'work_order_not_found',
        `Work order ${workOrderId} does not exist in workspace ${workspaceId}.`,
      );
    }
    const next = projectForgeProjectId == null || projectForgeProjectId === ''
      ? null
      : String(projectForgeProjectId).trim();
    if (next !== null && !next) {
      throw new EngineeringContractError(
        'invalid_project_reference',
        'workOrder.projectForgeProjectId must be a non-empty string or null.',
      );
    }
    if (next && next.length > WORKBENCH_LIMITS.maxProjectReference) {
      throw new EngineeringContractError(
        'invalid_project_reference',
        `workOrder.projectForgeProjectId must be at most ${WORKBENCH_LIMITS.maxProjectReference} characters.`,
      );
    }
    if (next === order.projectForgeProjectId) {
      return { workOrder: clonePlain(order), changed: false };
    }
    const previous = order.projectForgeProjectId;
    const timestamp = toIso(at || this.now(), 'workOrder.at');
    this.transaction(() => {
      order.projectForgeProjectId = next;
      order.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'workorder.projectforge-linked',
        summary: next
          ? `Linked “${order.title}” to ProjectForge project ${projectName ? `“${projectName}”` : next}.`
          : `Cleared the ProjectForge link on “${order.title}”.`,
        actor,
        details: {
          workOrderId: order.id,
          projectForgeProjectId: next,
          previousProjectForgeProjectId: previous,
          verified: Boolean(projectName),
        },
        at: timestamp,
      });
    });
    return { workOrder: clonePlain(order), changed: true };
  }

  registerAgent({
    workspaceId,
    name,
    role = 'general',
    adapterId = 'not-connected',
    capabilities = [],
    allowedAdapterIds = [],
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
      allowedAdapterIds,
      at: at || this.now(),
    });
    this.transaction(() => {
      this.state.agents.push(record);
      this.recordActivity({
        workspaceId,
        kind: 'agent.registered',
        summary: `Registered agent “${record.name}” (${record.role}); adapter ${record.adapterId}, not connected.`,
        actor,
        details: {
          agentId: record.id,
          adapterId: record.adapterId,
          role: record.role,
          allowedAdapterIds: record.allowedAdapterIds,
        },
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

  /* ----------------------------------------------------------------------- */
  /* Skills                                                                  */
  /* ----------------------------------------------------------------------- */

  requireActiveWorkspace(workspaceId, activity) {
    const workspace = this.state.workspaces.find((item) => item.id === workspaceId);
    if (!workspace) {
      throw new EngineeringContractError('workspace_not_found', `Workspace ${workspaceId} does not exist.`);
    }
    if (workspace.status !== 'active') {
      throw new EngineeringContractError(
        'workspace_archived',
        `Workspace “${workspace.name}” is archived; unarchive it before ${activity}.`,
      );
    }
    return workspace;
  }

  listSkills(workspaceId = null) {
    const skills = workspaceId
      ? this.state.skills.filter((skill) => skill.workspaceId === workspaceId)
      : this.state.skills;
    return clonePlain(skills);
  }

  getSkill(skillId) {
    const skill = this.state.skills.find((item) => item.id === skillId);
    return skill ? clonePlain(skill) : null;
  }

  requireSkill(workspaceId, skillId) {
    const skill = this.state.skills.find(
      (item) => item.id === skillId && item.workspaceId === workspaceId,
    );
    if (!skill) {
      throw new EngineeringContractError(
        'skill_not_found',
        `Skill ${skillId} does not exist in workspace ${workspaceId}.`,
      );
    }
    return skill;
  }

  createSkill({
    workspaceId,
    name,
    description = '',
    instructions = '',
    capabilities = [],
    requiredPermissions = [],
    inputs = [],
    outputs = [],
    actor = null,
    at = null,
  } = {}) {
    this.assertUsable();
    this.requireActiveWorkspace(workspaceId, 'adding skills');
    const existing = this.state.skills.filter((skill) => skill.workspaceId === workspaceId).length;
    if (existing >= WORKBENCH_LIMITS.maxSkillsPerWorkspace) {
      throw new EngineeringContractError(
        'skill_limit_reached',
        `This workspace already holds ${WORKBENCH_LIMITS.maxSkillsPerWorkspace} skills.`,
      );
    }
    const record = createSkillRecord({
      workspaceId,
      name,
      description,
      ownerId: actor?.id || 'local-owner',
      instructions,
      capabilities,
      requiredPermissions,
      inputs,
      outputs,
      at: at || this.now(),
    });
    this.transaction(() => {
      this.state.skills.push(record);
      this.recordActivity({
        workspaceId,
        kind: 'skill.created',
        summary: `Added skill “${record.name}” as a draft at version 1.`,
        actor,
        details: { skillId: record.id, version: 1, capabilities: record.versions[0].capabilities },
        at: record.createdAt,
      });
    });
    return { skill: clonePlain(record) };
  }

  /**
   * Editing writes a new version. The current version is never rewritten, and
   * the skill drops to draft because nobody has validated the new text yet.
   */
  versionSkill({
    workspaceId,
    skillId,
    instructions,
    capabilities,
    requiredPermissions,
    inputs,
    outputs,
    note = '',
    actor = null,
    at = null,
  } = {}) {
    this.assertUsable();
    const skill = this.requireSkill(workspaceId, skillId);
    if (skill.status === 'archived') {
      throw new EngineeringContractError(
        'skill_archived',
        `Skill “${skill.name}” is archived; an archived skill takes no new version.`,
      );
    }
    if (skill.versions.length >= WORKBENCH_LIMITS.maxSkillVersions) {
      throw new EngineeringContractError(
        'skill_version_limit',
        `Skill “${skill.name}” already holds ${WORKBENCH_LIMITS.maxSkillVersions} versions.`,
      );
    }
    const draft = skillVersionDraft({ instructions, capabilities, requiredPermissions, inputs, outputs, note });
    const current = currentSkillVersion(skill);
    const unchanged = ['instructions', 'capabilities', 'requiredPermissions', 'inputs', 'outputs'].every(
      (field) => stableStringify(draft[field]) === stableStringify(current[field]),
    );
    if (unchanged) {
      throw new EngineeringContractError(
        'skill_unchanged',
        'This version would record exactly what the current version already says.',
      );
    }
    const number = skill.versions.length + 1;
    const timestamp = toIso(at || this.now(), 'skill.at');
    const from = skill.status;
    this.transaction(() => {
      skill.versions.push({ number, ...draft, createdBy: actor?.id || 'local-owner', createdAt: timestamp });
      skill.currentVersion = number;
      skill.status = 'draft';
      skill.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'skill.versioned',
        summary: `Recorded version ${number} of “${skill.name}”; it is a draft until it is validated.`,
        actor,
        details: { skillId: skill.id, version: number, previousVersion: current.number, from },
        at: timestamp,
      });
    });
    return { skill: clonePlain(skill) };
  }

  validateSkill({ workspaceId, skillId, actor = null, at = null } = {}) {
    this.assertUsable();
    const skill = this.requireSkill(workspaceId, skillId);
    if (skill.status !== 'draft') {
      throw new EngineeringContractError(
        'skill_not_draft',
        `Only a draft can be validated; “${skill.name}” is ${SKILL_STATUS_LABELS[skill.status]}.`,
      );
    }
    const current = currentSkillVersion(skill);
    const verdict = validateSkillVersion(current);
    if (!verdict.ok) {
      throw new EngineeringContractError(
        'skill_invalid',
        `Version ${current.number} of “${skill.name}” cannot be validated: ${verdict.issues
          .map((issue) => issue.message)
          .join(' ')}`,
      );
    }
    const timestamp = toIso(at || this.now(), 'skill.at');
    this.transaction(() => {
      skill.status = 'validated';
      skill.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'skill.validated',
        summary: `Validated version ${current.number} of “${skill.name}”.`,
        actor,
        details: {
          skillId: skill.id,
          version: current.number,
          capabilities: current.capabilities,
          requiredPermissions: current.requiredPermissions,
        },
        at: timestamp,
      });
    });
    return { skill: clonePlain(skill), verdict };
  }

  /** Activation, deprecation and archiving share one validated graph. */
  setSkillStatus({ workspaceId, skillId, status, actor = null, at = null } = {}) {
    this.assertUsable();
    const skill = this.requireSkill(workspaceId, skillId);
    assertSkillStatus(status);
    assertSkillTransition(skill.status, status);
    if (status === 'active') {
      const verdict = validateSkillVersion(currentSkillVersion(skill));
      if (!verdict.ok) {
        throw new EngineeringContractError(
          'skill_invalid',
          `Version ${skill.currentVersion} of “${skill.name}” cannot be activated: ${verdict.issues
            .map((issue) => issue.message)
            .join(' ')}`,
        );
      }
    }
    const from = skill.status;
    const timestamp = toIso(at || this.now(), 'skill.at');
    const kind = status === 'active' ? 'skill.activated' : status === 'deprecated' ? 'skill.deprecated' : 'skill.archived';
    const summary = status === 'active'
      ? `Activated “${skill.name}” at version ${skill.currentVersion}.`
      : status === 'deprecated'
        ? `Deprecated “${skill.name}”; existing pins keep the version they hold.`
        : `Archived “${skill.name}”.`;
    this.transaction(() => {
      skill.status = status;
      skill.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind,
        summary,
        actor,
        details: { skillId: skill.id, from, to: status, version: skill.currentVersion },
        at: timestamp,
      });
    });
    return { skill: clonePlain(skill) };
  }

  /**
   * Rollback restores an earlier body as a new version. History is appended, not
   * rewound, and the restored content still needs activating before it is usable.
   */
  rollbackSkill({ workspaceId, skillId, version, actor = null, at = null } = {}) {
    this.assertUsable();
    const skill = this.requireSkill(workspaceId, skillId);
    if (skill.status === 'archived') {
      throw new EngineeringContractError(
        'skill_archived',
        `Skill “${skill.name}” is archived; an archived skill takes no new version.`,
      );
    }
    const source = skill.versions.find((item) => item.number === Number(version));
    if (!source) {
      throw new EngineeringContractError(
        'skill_version_not_found',
        `Version ${version} of “${skill.name}” does not exist.`,
      );
    }
    if (source.number === skill.currentVersion) {
      throw new EngineeringContractError(
        'skill_unchanged',
        `Version ${source.number} is already the current version.`,
      );
    }
    if (skill.versions.length >= WORKBENCH_LIMITS.maxSkillVersions) {
      throw new EngineeringContractError(
        'skill_version_limit',
        `Skill “${skill.name}” already holds ${WORKBENCH_LIMITS.maxSkillVersions} versions.`,
      );
    }
    const draft = skillVersionDraft({
      instructions: source.instructions,
      capabilities: source.capabilities,
      requiredPermissions: source.requiredPermissions,
      inputs: source.inputs,
      outputs: source.outputs,
      note: `Rollback of version ${source.number}.`,
    });
    const verdict = validateSkillVersion(draft);
    if (!verdict.ok) {
      throw new EngineeringContractError(
        'skill_invalid',
        `Version ${source.number} cannot be restored: ${verdict.issues.map((issue) => issue.message).join(' ')}`,
      );
    }
    const number = skill.versions.length + 1;
    const timestamp = toIso(at || this.now(), 'skill.at');
    const from = skill.status;
    this.transaction(() => {
      skill.versions.push({ number, ...draft, createdBy: actor?.id || 'local-owner', createdAt: timestamp });
      skill.currentVersion = number;
      skill.status = 'validated';
      skill.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'skill.rolled-back',
        summary: `Restored version ${source.number} of “${skill.name}” as version ${number}; it needs activating.`,
        actor,
        details: { skillId: skill.id, version: number, restoredFrom: source.number, from, to: 'validated' },
        at: timestamp,
      });
    });
    return { skill: clonePlain(skill) };
  }

  pinSkill({ workspaceId, agentId, skillId, version = null, actor = null, at = null } = {}) {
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
    const skill = this.state.skills.find((item) => item.id === skillId);
    if (!skill || skill.workspaceId !== workspaceId) {
      throw new EngineeringContractError(
        'skill_not_found',
        `Skill ${skillId} does not exist in workspace ${workspaceId}.`,
      );
    }
    const verdict = checkSkillPin({ skill, agent, version });
    if (!verdict.ok) throw new EngineeringContractError(verdict.code, verdict.message);
    const existing = agent.skills.find((pin) => pin.skillId === skill.id);
    if (existing && existing.version === verdict.version) {
      throw new EngineeringContractError(
        'skill_pin_unchanged',
        `“${agent.name}” already pins “${skill.name}” at version ${verdict.version}.`,
      );
    }
    const timestamp = toIso(at || this.now(), 'agent.at');
    this.transaction(() => {
      agent.skills = [
        ...agent.skills.filter((pin) => pin.skillId !== skill.id),
        { skillId: skill.id, version: verdict.version, pinnedAt: timestamp, pinnedBy: actor?.id || 'local-owner' },
      ];
      agent.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'agent.skill-pinned',
        summary: `Pinned “${skill.name}” v${verdict.version} to agent “${agent.name}”.`,
        actor,
        details: {
          agentId: agent.id,
          skillId: skill.id,
          version: verdict.version,
          replaced: existing ? existing.version : null,
        },
        at: timestamp,
      });
    });
    return { agent: clonePlain(agent), skill: clonePlain(skill) };
  }

  unpinSkill({ workspaceId, agentId, skillId, actor = null, at = null } = {}) {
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
    const existing = agent.skills.find((pin) => pin.skillId === skillId);
    if (!existing) {
      throw new EngineeringContractError(
        'skill_not_pinned',
        `Agent “${agent.name}” does not pin skill ${skillId}.`,
      );
    }
    const timestamp = toIso(at || this.now(), 'agent.at');
    this.transaction(() => {
      agent.skills = agent.skills.filter((pin) => pin.skillId !== skillId);
      agent.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'agent.skill-unpinned',
        summary: `Removed skill ${skillId} from agent “${agent.name}”.`,
        actor,
        details: { agentId: agent.id, skillId, version: existing.version },
        at: timestamp,
      });
    });
    return { agent: clonePlain(agent) };
  }

  /**
   * The tool adapters an agent may use. An empty list allows none: an agent gains
   * nothing because a task, skill or adapter would like it to.
   */
  setAgentAdapterAllowList({ workspaceId, agentId, adapterIds = [], actor = null, at = null } = {}) {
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
    if (!Array.isArray(adapterIds)) {
      throw new EngineeringContractError('invalid_adapter_allow_list', 'adapterIds must be an array.');
    }
    const next = [];
    for (const id of adapterIds) {
      if (!ADAPTER_CATALOG_IDS.includes(id)) {
        throw new EngineeringContractError(
          'invalid_adapter_allow_list',
          `“${id}” is not a declared tool adapter.`,
        );
      }
      if (!next.includes(id)) next.push(id);
    }
    const before = [...(agent.allowedAdapterIds || [])];
    if (stableStringify(before) === stableStringify(next)) {
      throw new EngineeringContractError('agent_unchanged', 'That adapter allow-list is already recorded.');
    }
    const timestamp = toIso(at || this.now(), 'agent.at');
    this.transaction(() => {
      agent.allowedAdapterIds = next;
      agent.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'agent.adapters-set',
        summary: next.length
          ? `Agent “${agent.name}” may use ${next.join(', ')}.`
          : `Agent “${agent.name}” may use no tool adapter.`,
        actor,
        details: { agentId: agent.id, from: before, to: next },
        at: timestamp,
      });
    });
    return { agent: clonePlain(agent) };
  }

  /* ----------------------------------------------------------------------- */
  /* Tool adapters                                                           */
  /* ----------------------------------------------------------------------- */

  listAdapters(workspaceId = null) {
    const adapters = workspaceId
      ? this.state.adapters.filter((adapter) => adapter.workspaceId === workspaceId)
      : this.state.adapters;
    return clonePlain(adapters);
  }

  requireAdapter(workspaceId, adapterId) {
    const adapter = this.state.adapters.find(
      (item) => item.id === adapterId && item.workspaceId === workspaceId,
    );
    if (!adapter) {
      throw new EngineeringContractError(
        'adapter_not_found',
        `Adapter ${adapterId} does not exist in workspace ${workspaceId}.`,
      );
    }
    return adapter;
  }

  registerAdapter({ workspaceId, catalogId, credentialReference = null, actor = null, at = null } = {}) {
    this.assertUsable();
    this.requireActiveWorkspace(workspaceId, 'registering tool adapters');
    const existing = this.state.adapters.filter((adapter) => adapter.workspaceId === workspaceId);
    if (existing.length >= WORKBENCH_LIMITS.maxAdaptersPerWorkspace) {
      throw new EngineeringContractError(
        'adapter_limit_reached',
        `This workspace already holds ${WORKBENCH_LIMITS.maxAdaptersPerWorkspace} adapters.`,
      );
    }
    if (existing.some((adapter) => adapter.catalogId === catalogId)) {
      throw new EngineeringContractError(
        'adapter_exists',
        `This workspace already registers ${catalogId || 'that adapter'}.`,
      );
    }
    const record = createAdapterRecord({
      workspaceId,
      catalogId,
      credentialReference,
      at: at || this.now(),
    });
    this.transaction(() => {
      this.state.adapters.push(record);
      this.recordActivity({
        workspaceId,
        kind: 'adapter.registered',
        summary: `Registered “${record.label}” — ${ADAPTER_CONNECTION_LABELS[record.connectionState]}.`,
        actor,
        details: {
          adapterId: record.id,
          catalogId: record.catalogId,
          connectionState: record.connectionState,
          approvalPolicy: record.approvalPolicy,
        },
        at: record.createdAt,
      });
    });
    return { adapter: clonePlain(record) };
  }

  configureAdapter({ workspaceId, adapterId, credentialReference, actor = null, at = null } = {}) {
    this.assertUsable();
    const adapter = this.requireAdapter(workspaceId, adapterId);
    if (adapter.status === 'retired') {
      throw new EngineeringContractError(
        'adapter_retired',
        `“${adapter.label}” is retired and cannot be configured again.`,
      );
    }
    const reference = normalizeCredentialReference(credentialReference);
    if ((adapter.credentialReference || null) === reference) {
      throw new EngineeringContractError('adapter_unchanged', 'That credential reference is already recorded.');
    }
    const timestamp = toIso(at || this.now(), 'adapter.at');
    this.transaction(() => {
      adapter.credentialReference = reference;
      adapter.connectionState = reference ? 'configured' : 'not-connected';
      // A result from a different configuration is not evidence for this one.
      adapter.lastTest = null;
      adapter.lastTestedAt = null;
      adapter.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'adapter.configured',
        summary: reference
          ? `Configured “${adapter.label}” with credential reference “${reference}”; not yet tested.`
          : `Cleared the configuration of “${adapter.label}”.`,
        actor,
        details: {
          adapterId: adapter.id,
          credentialReference: reference,
          connectionState: adapter.connectionState,
        },
        at: timestamp,
      });
    });
    return { adapter: clonePlain(adapter) };
  }

  /**
   * Runs the adapter's real probe and records what it reported. A failed probe
   * is a completed test, not an error: the record says the adapter answered
   * unavailable and why, and no capability is claimed.
   */
  async testAdapter({ workspaceId, adapterId, actor = null, at = null } = {}) {
    this.assertUsable();
    const adapter = this.requireAdapter(workspaceId, adapterId);
    if (adapter.status === 'retired') {
      throw new EngineeringContractError(
        'adapter_retired',
        `“${adapter.label}” is retired and is never tested or reported as usable.`,
      );
    }
    if (adapter.connectionState === 'not-connected') {
      throw new EngineeringContractError(
        'adapter_not_configured',
        `“${adapter.label}” has nothing configured to test; record a credential reference first.`,
      );
    }
    const result = probeAdapter(adapter.catalogId);
    const timestamp = toIso(at || this.now(), 'adapter.at');
    this.transaction(() => {
      adapter.connectionState = result.ok ? 'tested' : 'unavailable';
      adapter.lastTestedAt = timestamp;
      adapter.lastTest = { ok: result.ok, code: result.code, message: result.message };
      adapter.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'adapter.tested',
        summary: result.ok
          ? `“${adapter.label}” passed its health check.`
          : `“${adapter.label}” reported unavailable: ${result.message}`,
        actor,
        details: {
          adapterId: adapter.id,
          ok: result.ok,
          code: result.code,
          connectionState: adapter.connectionState,
        },
        at: timestamp,
      });
    });
    return { adapter: clonePlain(adapter), result };
  }

  setAdapterStatus({ workspaceId, adapterId, status, actor = null, at = null } = {}) {
    this.assertUsable();
    const adapter = this.requireAdapter(workspaceId, adapterId);
    assertAdapterStatus(status);
    const allowed = allowedAdapterStatuses(adapter.status);
    if (!allowed.includes(status)) {
      throw new EngineeringContractError(
        'invalid_adapter_transition',
        `An adapter cannot move from ${adapter.status} to ${status}. Allowed: ${allowed.join(', ') || 'none'}.`,
      );
    }
    const from = adapter.status;
    const timestamp = toIso(at || this.now(), 'adapter.at');
    this.transaction(() => {
      adapter.status = status;
      adapter.updatedAt = timestamp;
      this.recordActivity({
        workspaceId,
        kind: 'adapter.status-changed',
        summary: `Adapter “${adapter.label}” is now ${ADAPTER_STATUS_LABELS[status]}.`,
        actor,
        details: { adapterId: adapter.id, from, to: status },
        at: timestamp,
      });
    });
    return { adapter: clonePlain(adapter) };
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
    const skills = this.listSkills(workspaceId);
    const adapters = this.listAdapters(workspaceId);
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
        skills: skills.length,
        adapters: adapters.length,
        activities: activities.length,
      },
      workOrders,
      checkpoints,
      agents,
      tasks,
      skills,
      adapters,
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
      skillCount: this.state.skills.length,
      adapterCount: this.state.adapters.length,
      activityCount: this.state.activities.length,
      loadError: this.loadError,
      formats: {
        workspace: WORKBENCH_WORKSPACE_FORMAT,
        checkpoint: WORKBENCH_CHECKPOINT_FORMAT,
      },
    };
  }
}
