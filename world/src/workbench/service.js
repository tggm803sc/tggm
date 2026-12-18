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
import { EngineeringContractError, sha256Hex, stableStringify } from '../engineering/contracts.js';
import {
  WORKBENCH_EXPORT_ALGORITHM,
  WORKBENCH_EXPORT_FORMAT,
  WORKBENCH_EXPORT_VERSION,
  checkpointDigest,
} from './contracts.js';
import { assertExecutionAvailable, executionBoundary } from './execution.js';
import { projectForgeCatalog, projectForgeEvidence } from './projectforge-link.js';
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
  constructor({
    storage = globalThis.localStorage,
    projectForgeStorage = storage,
    now = Date.now,
    role = null,
    actor = null,
  } = {}) {
    this.now = now;
    this.projectForgeStorage = projectForgeStorage;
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

  /* ----------------------------------------------------------------------- */
  /* ProjectForge                                                             */
  /* ----------------------------------------------------------------------- */

  /** Read-only view of the projects ProjectForge actually holds. */
  readProjectForgeCatalog() {
    return projectForgeCatalog({ storage: this.projectForgeStorage, now: this.now });
  }

  /** Read-only files, receipts and structural validation for one project. */
  readProjectForgeEvidence(projectId) {
    return projectForgeEvidence({ storage: this.projectForgeStorage, now: this.now, projectId });
  }

  /**
   * Link a work order to a project that exists right now. An unknown reference
   * is refused and leaves the order untouched, so a link that cannot be shown
   * to resolve is never recorded as if it had.
   */
  async linkWorkOrderToProjectForge({ workspaceId, workOrderId, projectForgeProjectId = null } = {}) {
    return this.authorizedStep('workbench.manage', workspaceId || null, async (decision) => {
      const wanted = projectForgeProjectId == null || projectForgeProjectId === ''
        ? null
        : String(projectForgeProjectId).trim();
      let projectName = null;
      if (wanted) {
        const catalog = this.readProjectForgeCatalog();
        if (!catalog.available) {
          throw new EngineeringContractError(
            'projectforge_unavailable',
            catalog.loadError?.message
              || 'ProjectForge storage is not readable, so a project reference cannot be verified.',
          );
        }
        const project = catalog.projects.find((item) => item.id === wanted);
        if (!project) {
          throw new EngineeringContractError(
            'projectforge_project_not_found',
            `ProjectForge has no project ${wanted}; link an existing project or leave the reference empty.`,
          );
        }
        projectName = project.name;
      }
      const result = this.store.setWorkOrderProjectForge({
        workspaceId,
        workOrderId,
        projectForgeProjectId: wanted,
        projectName,
        actor: this.actor,
      });
      if (result.changed) {
        await this.recordAction('workorder.projectforge-linked', workspaceId, decision, {
          workOrderId,
          projectForgeProjectId: wanted,
          verified: Boolean(projectName),
        });
      }
      return result;
    });
  }

  async registerAgent(input = {}) {
    return this.authorizedStep('workbench.manage', input.workspaceId || null, async (decision) => {
      const result = this.store.registerAgent({ actor: this.actor, ...input });
      await this.recordAction('agent.registered', result.agent.workspaceId, decision, {
        agentId: result.agent.id,
        adapterId: result.agent.adapterId,
      });
      return result;
    });
  }

  async setAgentStatus({ workspaceId, agentId, status } = {}) {
    return this.authorizedStep('workbench.manage', workspaceId || null, async (decision) => {
      const result = this.store.setAgentStatus({ workspaceId, agentId, status, actor: this.actor });
      await this.recordAction('agent.status-changed', workspaceId, decision, {
        agentId,
        status: result.agent.status,
      });
      return result;
    });
  }

  async createTask(input = {}) {
    return this.authorizedStep('workbench.manage', input.workspaceId || null, async (decision) => {
      const result = this.store.createTask({ actor: this.actor, ...input });
      await this.recordAction('task.created', result.task.workspaceId, decision, {
        taskId: result.task.id,
        agentId: result.task.agentId,
        workOrderId: result.task.workOrderId,
      });
      return result;
    });
  }

  async assignTask({ workspaceId, taskId, agentId } = {}) {
    return this.authorizedStep('workbench.manage', workspaceId || null, async (decision) => {
      const result = this.store.assignTask({ workspaceId, taskId, agentId, actor: this.actor });
      await this.recordAction('task.assigned', workspaceId, decision, { taskId, agentId });
      return result;
    });
  }

  async moveTask({ workspaceId, taskId, status } = {}) {
    return this.authorizedStep('workbench.manage', workspaceId || null, async (decision) => {
      const result = this.store.moveTask({ workspaceId, taskId, status, actor: this.actor });
      await this.recordAction('task.moved', workspaceId, decision, { taskId, to: result.task.status });
      return result;
    });
  }

  /** Approval is its own action: an operator may plan and move work but not sign it off. */
  async approveTask({ taskId } = {}) {
    const task = this.store.getTask(taskId);
    if (!task) {
      throw new EngineeringContractError('task_not_found', `Task ${taskId} does not exist.`);
    }
    return this.authorizedStep('workbench.approve', task.workspaceId, async (decision) => {
      const result = this.store.approveTask({ workspaceId: task.workspaceId, taskId, actor: this.actor });
      await this.recordAction('task.approved', task.workspaceId, decision, { taskId });
      return result;
    });
  }

  async cancelTask({ taskId, reason } = {}) {
    const task = this.store.getTask(taskId);
    if (!task) {
      throw new EngineeringContractError('task_not_found', `Task ${taskId} does not exist.`);
    }
    return this.authorizedStep('workbench.manage', task.workspaceId, async (decision) => {
      const result = this.store.cancelTask({
        workspaceId: task.workspaceId,
        taskId,
        reason,
        actor: this.actor,
      });
      await this.recordAction('task.cancelled', task.workspaceId, decision, { taskId });
      return result;
    });
  }

  /* ----------------------------------------------------------------------- */
  /* Skills                                                                  */
  /* ----------------------------------------------------------------------- */

  async createSkill(input = {}) {
    return this.authorizedStep('workbench.skills.manage', input.workspaceId || null, async (decision) => {
      const result = this.store.createSkill({ actor: this.actor, ...input });
      await this.recordAction('skill.created', result.skill.workspaceId, decision, {
        skillId: result.skill.id,
        version: result.skill.currentVersion,
        capabilities: result.skill.versions[0].capabilities,
      });
      return result;
    });
  }

  async versionSkill(input = {}) {
    return this.authorizedStep('workbench.skills.manage', input.workspaceId || null, async (decision) => {
      const result = this.store.versionSkill({ actor: this.actor, ...input });
      await this.recordAction('skill.versioned', result.skill.workspaceId, decision, {
        skillId: result.skill.id,
        version: result.skill.currentVersion,
      });
      return result;
    });
  }

  async rollbackSkill(input = {}) {
    return this.authorizedStep('workbench.skills.manage', input.workspaceId || null, async (decision) => {
      const result = this.store.rollbackSkill({ actor: this.actor, ...input });
      await this.recordAction('skill.rolled-back', result.skill.workspaceId, decision, {
        skillId: result.skill.id,
        version: result.skill.currentVersion,
        restoredFrom: input.version,
      });
      return result;
    });
  }

  /** Validation and activation are review acts: an operator may author a skill, not publish it. */
  async validateSkill({ workspaceId, skillId } = {}) {
    return this.authorizedStep('workbench.skills.publish', workspaceId || null, async (decision) => {
      const result = this.store.validateSkill({ workspaceId, skillId, actor: this.actor });
      await this.recordAction('skill.validated', workspaceId, decision, {
        skillId,
        version: result.skill.currentVersion,
      });
      return result;
    });
  }

  async setSkillStatus({ workspaceId, skillId, status } = {}) {
    return this.authorizedStep('workbench.skills.publish', workspaceId || null, async (decision) => {
      const result = this.store.setSkillStatus({ workspaceId, skillId, status, actor: this.actor });
      const kind = status === 'active' ? 'skill.activated' : status === 'deprecated' ? 'skill.deprecated' : 'skill.archived';
      await this.recordAction(kind, workspaceId, decision, {
        skillId,
        to: status,
        version: result.skill.currentVersion,
      });
      return result;
    });
  }

  async pinSkill({ workspaceId, agentId, skillId, version = null } = {}) {
    return this.authorizedStep('workbench.skills.manage', workspaceId || null, async (decision) => {
      const result = this.store.pinSkill({ workspaceId, agentId, skillId, version, actor: this.actor });
      const pin = result.agent.skills.find((item) => item.skillId === skillId);
      await this.recordAction('agent.skill-pinned', workspaceId, decision, {
        agentId,
        skillId,
        version: pin ? pin.version : null,
      });
      return result;
    });
  }

  async unpinSkill({ workspaceId, agentId, skillId } = {}) {
    return this.authorizedStep('workbench.skills.manage', workspaceId || null, async (decision) => {
      const result = this.store.unpinSkill({ workspaceId, agentId, skillId, actor: this.actor });
      await this.recordAction('agent.skill-unpinned', workspaceId, decision, { agentId, skillId });
      return result;
    });
  }

  async setAgentAdapterAllowList({ workspaceId, agentId, adapterIds = [] } = {}) {
    return this.authorizedStep('workbench.manage', workspaceId || null, async (decision) => {
      const result = this.store.setAgentAdapterAllowList({
        workspaceId,
        agentId,
        adapterIds,
        actor: this.actor,
      });
      await this.recordAction('agent.adapters-set', workspaceId, decision, {
        agentId,
        adapterIds: result.agent.allowedAdapterIds,
      });
      return result;
    });
  }

  /* ----------------------------------------------------------------------- */
  /* Tool adapters                                                           */
  /* ----------------------------------------------------------------------- */

  async registerAdapter({ workspaceId, catalogId, credentialReference = null } = {}) {
    return this.authorizedStep('workbench.adapters.manage', workspaceId || null, async (decision) => {
      const result = this.store.registerAdapter({
        workspaceId,
        catalogId,
        credentialReference,
        actor: this.actor,
      });
      await this.recordAction('adapter.registered', workspaceId, decision, {
        adapterId: result.adapter.id,
        catalogId: result.adapter.catalogId,
        connectionState: result.adapter.connectionState,
      });
      return result;
    });
  }

  async configureAdapter({ workspaceId, adapterId, credentialReference } = {}) {
    return this.authorizedStep('workbench.adapters.manage', workspaceId || null, async (decision) => {
      const result = this.store.configureAdapter({
        workspaceId,
        adapterId,
        credentialReference,
        actor: this.actor,
      });
      await this.recordAction('adapter.configured', workspaceId, decision, {
        adapterId,
        connectionState: result.adapter.connectionState,
      });
      return result;
    });
  }

  /**
   * The health check is the real probe. A negative result is recorded honestly and
   * returned; it is a completed test that answered "unavailable", not a failure
   * of the request.
   */
  async testAdapter({ workspaceId, adapterId } = {}) {
    return this.authorizedStep('workbench.adapters.manage', workspaceId || null, async (decision) => {
      const result = await this.store.testAdapter({ workspaceId, adapterId, actor: this.actor });
      await this.recordAction('adapter.tested', workspaceId, decision, {
        adapterId,
        healthy: result.result.ok,
        code: result.result.code,
        connectionState: result.adapter.connectionState,
      });
      return result;
    });
  }

  async setAdapterStatus({ workspaceId, adapterId, status } = {}) {
    return this.authorizedStep('workbench.adapters.manage', workspaceId || null, async (decision) => {
      const result = this.store.setAdapterStatus({ workspaceId, adapterId, status, actor: this.actor });
      await this.recordAction('adapter.status-changed', workspaceId, decision, { adapterId, to: status });
      return result;
    });
  }

  /**
   * The execution boundary. There is no runtime adapter in this build, so this
   * refuses, the store is untouched, and the refusal lands on the audit chain as
   * a failure. When a tested runtime exists this is the one call site to replace.
   */
  async requestExecution({ taskId } = {}) {
    const task = this.store.getTask(taskId);
    if (!task) {
      throw new EngineeringContractError('task_not_found', `Task ${taskId} does not exist.`);
    }
    return this.authorizedStep('workbench.manage', task.workspaceId, async () => {
      assertExecutionAvailable({ taskId });
      return { started: false };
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
        agents: payload.counts.agents,
        tasks: payload.counts.tasks,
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
      execution: executionBoundary(),
      auditCount: this.audit.list().length,
      auditError: this.auditError,
    };
  }
}
