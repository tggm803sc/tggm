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
  WORKBENCH_CHECKPOINT_FORMAT,
  WORKBENCH_LIMITS,
  WORKBENCH_PAYLOAD_FORMAT,
  WORKBENCH_STORAGE_KEY,
  WORKBENCH_STORE_FORMAT,
  WORKBENCH_STORE_VERSION,
  WORKBENCH_WORKSPACE_FORMAT,
  WORK_ORDER_STATUS_LABELS,
  workOrderCount,
  assertActivityRecord,
  assertCheckpointRecord,
  assertTransition,
  assertWorkOrderRecord,
  assertWorkspaceRecord,
  createActivityRecord,
  createCheckpointRecord,
  createWorkOrderRecord,
  createWorkspaceRecord,
  normalizeActor,
  normalizeCapture,
} from './contracts.js';

function emptyState() {
  return {
    format: WORKBENCH_STORE_FORMAT,
    version: WORKBENCH_STORE_VERSION,
    revision: 0,
    updatedAt: null,
    sequence: 0,
    workspaces: [],
    workOrders: [],
    checkpoints: [],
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
      if (document.version > WORKBENCH_STORE_VERSION) {
        throw new EngineeringContractError(
          'unsupported_workbench_store',
          `Stored Workbench version ${document.version} is newer than ${WORKBENCH_STORE_VERSION}.`,
        );
      }
      const workspaces = recordArray(document, 'workspaces');
      const workOrders = recordArray(document, 'workOrders');
      const checkpoints = recordArray(document, 'checkpoints');
      const activities = recordArray(document, 'activities');
      workspaces.forEach(assertWorkspaceRecord);
      workOrders.forEach(assertWorkOrderRecord);
      checkpoints.forEach(assertCheckpointRecord);
      activities.forEach(assertActivityRecord);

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
      const sequence = Number.isInteger(document.sequence) ? document.sequence : 0;
      const highest = activities.reduce((max, item) => Math.max(max, item.sequence), 0);

      this.state = {
        format: WORKBENCH_STORE_FORMAT,
        version: WORKBENCH_STORE_VERSION,
        revision: Number.isInteger(document.revision) ? document.revision : 0,
        updatedAt: document.updatedAt ?? null,
        sequence: Math.max(sequence, highest),
        workspaces: clonePlain(workspaces),
        workOrders: clonePlain(workOrders),
        checkpoints: clonePlain(checkpoints),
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
    const byId = new Map(currentOrders.map((order) => [order.id, order]));
    const capturedIds = new Set(capture.workOrders.map((order) => order.id));
    const restored = [];
    const skipped = [];
    const unchanged = [];
    for (const saved of capture.workOrders) {
      const current = byId.get(saved.id);
      if (!current) {
        skipped.push({ id: saved.id, title: saved.title, reason: 'removed' });
        continue;
      }
      if (
        current.title === saved.title
        && current.status === saved.status
        && current.priority === saved.priority
        && (current.blockingReason || null) === (saved.blockingReason || null)
      ) {
        unchanged.push(saved.id);
        continue;
      }
      restored.push({ id: saved.id, title: saved.title, from: current.status, to: saved.status });
    }
    for (const current of currentOrders) {
      if (!capturedIds.has(current.id)) {
        skipped.push({ id: current.id, title: current.title, reason: 'created_after' });
      }
    }

    const timestamp = toIso(at || this.now(), 'checkpoint.at');
    this.transaction(() => {
      workspace.name = capture.workspace.name;
      workspace.summary = capture.workspace.summary;
      workspace.mission = capture.workspace.mission;
      workspace.defaultBranch = capture.workspace.defaultBranch;
      workspace.updatedAt = timestamp;
      for (const saved of capture.workOrders) {
        const current = byId.get(saved.id);
        if (!current) continue;
        current.title = saved.title;
        current.status = saved.status;
        current.priority = saved.priority;
        current.blockingReason = saved.status === 'blocked' ? saved.blockingReason : null;
        current.updatedAt = timestamp;
      }
      this.recordActivity({
        workspaceId: workspace.id,
        kind: 'checkpoint.restored',
        summary: `Restored checkpoint “${checkpoint.label}”: ${restored.length} updated, ${skipped.length} skipped.`,
        actor,
        details: {
          checkpointId,
          restored: restored.map((item) => item.id),
          skipped,
        },
        at: timestamp,
      });
    });
    return {
      workspace: clonePlain(workspace),
      checkpoint: clonePlain(checkpoint),
      restored,
      skipped,
      unchanged,
    };
  }

  exportWorkspace(workspaceId) {
    const workspace = this.getWorkspace(workspaceId);
    if (!workspace) {
      throw new EngineeringContractError('workspace_not_found', `Workspace ${workspaceId} does not exist.`);
    }
    const workOrders = this.listWorkOrders(workspaceId);
    const checkpoints = this.listCheckpoints(workspaceId);
    const activities = this.listActivities({ workspaceId });
    return {
      format: WORKBENCH_PAYLOAD_FORMAT,
      version: 1,
      exportedAt: new Date(this.now()).toISOString(),
      workspace,
      counts: {
        workOrders: workOrders.length,
        checkpoints: checkpoints.length,
        activities: activities.length,
      },
      workOrders,
      checkpoints,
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
      workspaceCount: this.state.workspaces.length,
      activeWorkspaceCount: this.state.workspaces.filter((workspace) => workspace.status === 'active').length,
      workOrderCount: this.state.workOrders.length,
      checkpointCount: this.state.checkpoints.length,
      activityCount: this.state.activities.length,
      loadError: this.loadError,
      formats: {
        workspace: WORKBENCH_WORKSPACE_FORMAT,
        checkpoint: WORKBENCH_CHECKPOINT_FORMAT,
      },
    };
  }
}
