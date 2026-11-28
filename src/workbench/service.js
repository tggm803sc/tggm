/**
 * TGG Workbench workspace service.
 *
 * Composes the durable Workbench store with the shared Engineering audit chain
 * and permission policy. Every mutation is one audited action, so a denied role
 * leaves a denial record and no domain change.
 *
 * This slice plans work; it does not run it. No method here starts a process,
 * provisions an environment, generates project files or claims an execution.
 */
import { EngineeringAuditLog } from '../engineering/audit.js';
import { auditPolicy, createAuditWriter, runAuditedAction } from '../engineering/audited-action.js';
import { LOCAL_OWNER } from '../engineering/permissions.js';
import { sha256Hex, stableStringify } from '../engineering/contracts.js';
import {
  WORKBENCH_EXPORT_ALGORITHM,
  WORKBENCH_EXPORT_FORMAT,
  WORKBENCH_EXPORT_VERSION,
  checkpointDigest,
} from './contracts.js';
import { WorkbenchStore } from './store.js';

function actorFrom(actor) {
  return {
    kind: actor?.kind || 'human',
    id: actor?.id || LOCAL_OWNER.id,
    name: actor?.name || LOCAL_OWNER.name,
  };
}

/** Stable Engineering identity for audit grouping. Not a ProjectForge project. */
export function workbenchEngineeringProjectId(workspaceId) {
  return `engineering-tgg-workbench-${workspaceId}`;
}

export class WorkbenchWorkspace {
  constructor({ storage = globalThis.localStorage, now = Date.now, role = null, actor = null } = {}) {
    this.now = now;
    this.store = new WorkbenchStore({ storage, now });
    this.audit = new EngineeringAuditLog({ storage, now });
    this.role = role || LOCAL_OWNER.role;
    this.actor = actorFrom(actor || LOCAL_OWNER);
    this.auditError = null;
    this.writeAudit = createAuditWriter({
      audit: this.audit,
      product: 'Workbench',
      onError: (message) => { this.auditError = message; },
    });
  }

  get owner() {
    return { actor: { ...this.actor }, role: this.role, authenticated: false };
  }

  async authorizedStep(action, workspaceId, step) {
    return runAuditedAction({
      role: this.role,
      actor: this.actor,
      action,
      projectId: workspaceId ? workbenchEngineeringProjectId(workspaceId) : null,
      writeAudit: this.writeAudit,
      step,
    });
  }

  /**
   * One accepted action writes exactly one domain record, named for what
   * happened, with the allow decision attached. Denials and failures are
   * written by the shared runner instead.
   */
  async recordAction(kind, workspaceId, decision, details = {}) {
    return this.writeAudit({
      action: `workbench.${kind}`,
      actor: this.actor,
      projectId: workspaceId ? workbenchEngineeringProjectId(workspaceId) : null,
      outcome: 'success',
      details: { ...details, policy: auditPolicy(decision) },
    }, 'domain');
  }

  async createWorkspace(input = {}) {
    return this.authorizedStep('workbench.manage', null, async (decision) => {
      const result = this.store.createWorkspace({
        ownerId: this.actor.id,
        actor: this.actor,
        ...input,
      });
      await this.recordAction('workspace.created', result.workspace.id, decision, {
        name: result.workspace.name,
        defaultBranch: result.workspace.defaultBranch,
      });
      return result;
    });
  }

  async archiveWorkspace({ workspaceId, archived = true } = {}) {
    return this.authorizedStep('workbench.manage', workspaceId, async (decision) => {
      const result = this.store.setWorkspaceArchived({ workspaceId, archived, actor: this.actor });
      await this.recordAction(archived ? 'workspace.archived' : 'workspace.unarchived', workspaceId, decision);
      return result;
    });
  }

  async createWorkOrder(input = {}) {
    return this.authorizedStep('workbench.manage', input.workspaceId || null, async (decision) => {
      const result = this.store.createWorkOrder({
        ownerId: this.actor.id,
        actor: this.actor,
        ...input,
      });
      await this.recordAction('workorder.created', result.workOrder.workspaceId, decision, {
        workOrderId: result.workOrder.id,
        priority: result.workOrder.priority,
      });
      return result;
    });
  }

  async moveWorkOrder(input = {}) {
    return this.authorizedStep('workbench.manage', input.workspaceId || null, async (decision) => {
      const result = this.store.moveWorkOrder({ actor: this.actor, ...input });
      await this.recordAction('workorder.moved', result.workOrder.workspaceId, decision, {
        workOrderId: result.workOrder.id,
        to: result.workOrder.status,
      });
      return result;
    });
  }

  async checkpointWorkspace({ workspaceId, label, note = '' } = {}) {
    return this.authorizedStep('workbench.manage', workspaceId, async (decision) => {
      const capture = this.store.previewCheckpoint(workspaceId);
      const digest = await checkpointDigest(capture);
      const result = this.store.createCheckpoint({
        workspaceId,
        label,
        note,
        digest,
        actor: this.actor,
      });
      await this.recordAction('checkpoint.created', workspaceId, decision, {
        checkpointId: result.checkpoint.id,
        digest,
        workOrders: capture.workOrders.length,
      });
      return { ...result, digest, capture, policy: auditPolicy(decision) };
    });
  }

  async restoreCheckpoint({ checkpointId } = {}) {
    const checkpoint = this.store.getCheckpoint(checkpointId);
    if (!checkpoint) {
      // Let the store raise the domain error; a missing id is not a permission case.
      return this.store.restoreCheckpoint({ checkpointId, actor: this.actor });
    }
    return this.authorizedStep('workbench.restore', checkpoint.workspaceId, async (decision) => {
      const result = this.store.restoreCheckpoint({ checkpointId, actor: this.actor });
      await this.recordAction('checkpoint.restored', checkpoint.workspaceId, decision, {
        checkpointId,
        restored: result.restored.length,
        skipped: result.skipped.length,
      });
      return result;
    });
  }

  async exportWorkspace({ workspaceId } = {}) {
    return this.authorizedStep('workbench.export', workspaceId, async (decision) => {
      const payload = this.store.exportWorkspace(workspaceId);
      const exportHash = await sha256Hex(stableStringify(payload));
      await this.recordAction('workspace.exported', workspaceId, decision, {
        exportHash,
        workOrders: payload.counts.workOrders,
      });
      // The hash covers the payload exactly as downloaded, so the file verifies itself.
      return {
        format: WORKBENCH_EXPORT_FORMAT,
        version: WORKBENCH_EXPORT_VERSION,
        algorithm: WORKBENCH_EXPORT_ALGORITHM,
        exportHash,
        exportedAt: payload.exportedAt,
        payload,
      };
    });
  }

  /** Discard an unreadable document, and audit that the owner chose to. */
  async resetStore() {
    return this.authorizedStep('workbench.manage', null, async (decision) => {
      const result = this.store.resetCorrupt();
      await this.recordAction('store.reset', null, decision);
      return result;
    });
  }

  async verifyAudit() {
    return this.audit.verify();
  }

  listAudit({ workspaceId = null, limit = 20 } = {}) {
    return this.audit.list({
      projectId: workspaceId ? workbenchEngineeringProjectId(workspaceId) : null,
      limit,
    });
  }

  snapshot() {
    return {
      ...this.store.snapshot(),
      owner: this.owner,
      auditCount: this.audit.list().length,
      auditError: this.auditError,
    };
  }
}
