/**
 * TGG ProjectForge workspace service.
 *
 * Composes the durable store with the shared Engineering event log, audit
 * chain and permission policy. Generation is deterministic template rendering
 * or a caller-supplied edit; no language model is claimed and no token or cost
 * figure is invented. The Flow runtime is not imported here.
 */
import { EngineeringAuditLog } from '../engineering/audit.js';
import { EngineeringEventLog, createEngineeringEvent } from '../engineering/event.js';
import { EngineeringProjectRegistry, createEngineeringProject } from '../engineering/project.js';
import { LOCAL_OWNER, PermissionError, authorize } from '../engineering/permissions.js';
import { makeId, sha256Hex } from '../engineering/contracts.js';
import {
  PROJECTFORGE_ENVIRONMENT,
  PROJECTFORGE_EVENT_TYPES,
  PROJECTFORGE_SOURCE,
  PROJECTFORGE_STORAGE_KEY,
  createReceipt,
  languageOf,
  projectForgeProjectId,
} from './contracts.js';
import { listModels, resolveModel } from './router.js';
import { ProjectForgeStore } from './store.js';
import { renderTemplate, renderTemplateFile, templateCatalog } from './templates.js';
import { relativeImports, validateSource } from './validate.js';

function actorFrom(actor) {
  return {
    kind: actor?.kind || 'human',
    id: actor?.id || LOCAL_OWNER.id,
    name: actor?.name || LOCAL_OWNER.name,
  };
}

function policyOf(decision) {
  return { role: decision.role, action: decision.action, reason: decision.reason };
}

function failureDetail(error) {
  return {
    code: error?.code || 'projectforge_action_failed',
    message: String(error?.message || error).slice(0, 240),
  };
}

export class ProjectForgeWorkspace {
  constructor({
    storage = globalThis.localStorage,
    now = Date.now,
    role = null,
    actor = null,
  } = {}) {
    this.storage = storage;
    this.now = now;
    this.role = role || LOCAL_OWNER.role;
    this.actor = actorFrom(actor || LOCAL_OWNER);
    this.store = new ProjectForgeStore({ storage, now, key: PROJECTFORGE_STORAGE_KEY });
    this.eventLog = new EngineeringEventLog({ storage, now });
    this.audit = new EngineeringAuditLog({ storage, now });
    this.registry = new EngineeringProjectRegistry();
    this.registryError = null;
    this.auditError = null;
    this.syncRegistry();
  }

  get owner() {
    return { actor: { ...this.actor }, role: this.role, authenticated: false };
  }

  syncRegistry() {
    this.registry = new EngineeringProjectRegistry();
    this.registryError = null;
    for (const project of this.store.listProjects()) this.safeRegister(project);
  }

  safeRegister(project) {
    try {
      return this.registerProject(project);
    } catch (error) {
      this.registryError = error.message;
      return null;
    }
  }

  registerProject(project) {
    const files = this.store.listFiles(project.id);
    const mapped = createEngineeringProject({
      name: project.name,
      productNamespace: 'engineering.projectforge',
      native: { sourceSystem: PROJECTFORGE_SOURCE.system, sourceProjectId: project.id },
      environment: PROJECTFORGE_ENVIRONMENT,
      metadata: {
        template: project.template,
        fileCount: files.length,
        summary: project.summary,
      },
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    });
    this.registry.register(mapped);
    return mapped;
  }

  projectIdFor(projectId) {
    const id = projectForgeProjectId(projectId);
    if (!this.registry.has(id)) {
      const project = this.store.getProject(projectId);
      if (!project) return null;
      this.safeRegister(project);
    }
    return id;
  }

  async writeAudit(record, label) {
    try {
      await this.audit.append(record);
      this.auditError = null;
    } catch (error) {
      this.auditError = `ProjectForge ${label} audit write failed: ${error.message}`;
    }
  }

  async authorizedStep(action, projectId, step) {
    const decision = await authorize({
      role: this.role,
      action,
      actor: this.actor,
      projectId,
    });
    if (!decision.allowed) {
      await this.writeAudit({
        action: 'permission.denied',
        outcome: 'denied',
        actor: this.actor,
        projectId,
        details: { requestedAction: action, role: this.role, reason: decision.reason },
      }, 'denial');
      throw new PermissionError({ role: this.role, action, reason: decision.reason });
    }
    try {
      return await step(decision);
    } catch (error) {
      await this.writeAudit({
        action,
        outcome: 'failure',
        actor: this.actor,
        projectId,
        details: { policy: policyOf(decision), ...failureDetail(error) },
      }, 'failure');
      throw error;
    }
  }

  async appendDecision(type, projectId, payload, decision, { outcome = 'success', details = {} } = {}) {
    const at = new Date(this.now()).toISOString();
    const event = createEngineeringEvent({
      type,
      occurredAt: at,
      recordedAt: at,
      projectId,
      actor: this.actor,
      source: PROJECTFORGE_SOURCE,
      severity: outcome === 'failure' ? 'warn' : 'info',
      correlationId: projectId,
      payload,
      provenance: { adapter: 'projectforge-store', transport: 'local-storage', ingestedAt: at },
    });
    const ingested = this.eventLog.ingest(event);
    await this.writeAudit({
      action: type,
      actor: this.actor,
      projectId,
      outcome,
      eventId: event.id,
      details: { ...details, policy: policyOf(decision) },
    }, 'domain');
    return { event: ingested.event, duplicate: ingested.duplicate };
  }

  templates() {
    return templateCatalog();
  }

  models() {
    return listModels();
  }

  /** Create a project and every file of its template in one audited action. */
  async generateProject({
    name,
    summary = '',
    template = 'static-site',
    generationId = null,
  } = {}) {
    const generation = generationId || makeId('generation');
    return this.authorizedStep('projectforge.edit', null, async (decision) => {
      const existing = this.store.findProjectByGeneration(generation);
      if (existing) {
        const files = this.store.listFiles(existing.id);
        return {
          project: existing,
          files,
          generationId: generation,
          duplicate: true,
          projectId: this.projectIdFor(existing.id),
        };
      }

      resolveModel(null);
      const rendered = renderTemplate(template, { name, summary });
      const created = this.store.createProject({ name, summary, template, generationId: generation, at: this.now() });
      const project = created.project;
      const engineeringProjectId = projectForgeProjectId(project.id);
      const receipts = [];

      for (const file of rendered) {
        const validation = validateSource(file.path, file.content);
        const receipt = createReceipt({
          projectId: project.id,
          path: file.path,
          fileVersion: 1,
          generationId: generation,
          generationMode: 'template',
          model: null,
          provider: null,
          usage: null,
          previousVersion: null,
          contentHash: await sha256Hex(file.content),
          contentLength: file.content.length,
          validation: { ok: validation.ok, issues: validation.issues },
          dependencies: relativeImports(file.path, file.content),
          at: this.now(),
        });
        const written = this.store.writeFile({
          projectId: project.id,
          path: file.path,
          content: file.content,
          receipt,
          at: this.now(),
        });
        receipts.push(written.receipt);
      }
      this.safeRegister(project);

      await this.appendDecision(PROJECTFORGE_EVENT_TYPES.projectGenerated, engineeringProjectId, {
        nativeProjectId: project.id,
        template: project.template,
        fileCount: receipts.length,
        generationId: generation,
        paths: rendered.map((file) => file.path),
      }, decision);

      return {
        project,
        files: this.store.listFiles(project.id),
        receipts,
        generationId: generation,
        duplicate: false,
        projectId: engineeringProjectId,
      };
    });
  }

  /**
   * Rebuild exactly one file. A caller-supplied `content` is a manual edit; a
   * path that exists in the project's template can be re-rendered
   * deterministically. Nothing else in the project is written.
   */
  async rebuildFile({
    projectId,
    path,
    content = null,
    instructions = '',
    requestedModel = null,
    generationId = null,
  } = {}) {
    const project = this.store.getProject(projectId);
    const engineeringProjectId = project ? this.projectIdFor(projectId) : null;
    const generation = generationId || makeId('generation');
    return this.authorizedStep('projectforge.edit', engineeringProjectId, async (decision) => {
      const store = this.store;
      const target = store.getFile(projectId, path);
      if (!target) throw Object.assign(new Error(`File ${path} does not exist in ${projectId}.`), { code: 'file_not_found' });
      const current = target.versions[target.versions.length - 1];
      const impact = store.dependentsOf(projectId, path);
      resolveModel(requestedModel || null);

      let mode = 'manual';
      let nextContent = content;
      if (nextContent == null) {
        mode = 'template';
        const rendered = renderTemplateFile(project.template, path, { name: project.name, summary: project.summary });
        if (!rendered) {
          throw Object.assign(
            new Error(`No template generator exists for ${path}; supply content or connect a model.`),
            { code: 'no_generator_for_path' },
          );
        }
        nextContent = rendered.content;
      }

      const validation = validateSource(path, nextContent);
      const receipt = createReceipt({
        projectId,
        path,
        fileVersion: current.version + 1,
        generationId: generation,
        generationMode: mode,
        model: null,
        provider: null,
        usage: null,
        instructions,
        previousVersion: current.version,
        contentHash: await sha256Hex(nextContent),
        contentLength: nextContent.length,
        validation: { ok: validation.ok, issues: validation.issues },
        dependencies: relativeImports(path, nextContent),
        at: this.now(),
      });
      const written = store.writeFile({ projectId, path, content: nextContent, receipt, at: this.now() });
      if (written.duplicate) {
        return {
          file: written.file,
          receipt: written.receipt,
          duplicate: true,
          version: written.receipt.fileVersion,
          validation,
          impacted: impact,
          projectId: engineeringProjectId,
        };
      }

      await this.appendDecision(PROJECTFORGE_EVENT_TYPES.fileRebuilt, engineeringProjectId, {
        nativeProjectId: projectId,
        path,
        version: receipt.fileVersion,
        previousVersion: current.version,
        mode,
        validation: { ok: validation.ok, issueCount: validation.issues.length },
        impacted: impact,
        generationId: generation,
      }, decision);

      return {
        file: written.file,
        receipt: written.receipt,
        duplicate: written.duplicate,
        version: receipt.fileVersion,
        validation,
        impacted: impact,
        projectId: engineeringProjectId,
      };
    });
  }

  async revertFile({ projectId, path, toVersion } = {}) {
    const project = this.store.getProject(projectId);
    const engineeringProjectId = project ? this.projectIdFor(projectId) : null;
    const generation = makeId('generation');
    return this.authorizedStep('projectforge.edit', engineeringProjectId, async (decision) => {
      const target = this.store.getFile(projectId, path);
      if (!target) throw Object.assign(new Error(`File ${path} does not exist in ${projectId}.`), { code: 'file_not_found' });
      const wanted = target.versions.find((version) => version.version === Number(toVersion));
      if (!wanted) {
        throw Object.assign(new Error(`File ${path} has no version ${toVersion}.`), { code: 'version_not_found' });
      }
      const current = target.versions[target.versions.length - 1];
      const validation = validateSource(path, wanted.content);
      const receipt = createReceipt({
        projectId,
        path,
        fileVersion: current.version + 1,
        generationId: generation,
        generationMode: 'revert',
        model: null,
        provider: null,
        usage: null,
        instructions: `Restore version ${wanted.version}.`,
        previousVersion: current.version,
        contentHash: await sha256Hex(wanted.content),
        contentLength: wanted.content.length,
        validation: { ok: validation.ok, issues: validation.issues },
        dependencies: relativeImports(path, wanted.content),
        at: this.now(),
      });
      const written = this.store.revertFile({
        projectId,
        path,
        toVersion: wanted.version,
        receipt,
        at: this.now(),
      });
      if (written.duplicate) {
        return {
          file: written.file,
          receipt: written.receipt,
          duplicate: true,
          version: written.receipt.fileVersion,
          restoredVersion: wanted.version,
          projectId: engineeringProjectId,
        };
      }
      await this.appendDecision(PROJECTFORGE_EVENT_TYPES.fileReverted, engineeringProjectId, {
        nativeProjectId: projectId,
        path,
        version: receipt.fileVersion,
        restoredVersion: wanted.version,
        previousVersion: current.version,
        generationId: generation,
      }, decision);
      return {
        file: written.file,
        receipt: written.receipt,
        version: receipt.fileVersion,
        restoredVersion: wanted.version,
        projectId: engineeringProjectId,
      };
    });
  }

  validateProject(projectId) {
    return this.store.validateProject(projectId);
  }

  async exportProject(projectId) {
    const engineeringProjectId = this.projectIdFor(projectId);
    return this.authorizedStep('projectforge.export', engineeringProjectId, async (decision) => {
      const exported = this.store.exportProject(projectId);
      const exportHash = await sha256Hex(
        exported.files.map((file) => `${file.path}:${file.version}`).sort().join('\n'),
      );
      await this.appendDecision(PROJECTFORGE_EVENT_TYPES.projectExported, engineeringProjectId, {
        nativeProjectId: projectId,
        fileCount: exported.fileCount,
        excluded: exported.excluded,
        exportHash,
      }, decision, { details: { fileCount: exported.fileCount, exportHash } });
      return { ...exported, exportHash, projectId: engineeringProjectId };
    });
  }

  getFile(projectId, path) {
    const file = this.store.getFile(projectId, path);
    if (!file) return null;
    return {
      ...file,
      language: languageOf(file.path),
      current: file.versions[file.versions.length - 1],
    };
  }

  getReceipt(receiptId) {
    return this.store.getReceipt(receiptId);
  }

  snapshot({ projectId = null } = {}) {
    const projects = this.store.listProjects().filter((project) => !projectId || project.id === projectId);
    const files = this.store.listFiles(projectId || null).map((file) => {
      const current = file.versions[file.versions.length - 1];
      return {
        projectId: file.projectId,
        path: file.path,
        version: current.version,
        versions: file.versions.length,
        receiptId: current.receiptId,
        language: languageOf(file.path),
      };
    });
    return {
      source: PROJECTFORGE_SOURCE,
      projects,
      files,
      engineeringProjects: this.registry.list().filter((project) => (
        !projectId || project.native.sourceProjectId === projectId
      )),
      counts: this.store.snapshot(),
      generationCount: this.store.state.receipts.length,
      auditCount: this.audit.list().length,
      eventCount: this.eventLog.query({ typePrefix: 'projectforge.' }).length,
      storageError: this.store.loadError,
      auditError: this.auditError,
      registryError: this.registryError,
      owner: this.owner,
    };
  }

  async verifyAudit() {
    return this.audit.verify();
  }

  async reconcileAudit() {
    const recorded = new Set(this.audit.list().map((record) => record.eventId).filter(Boolean));
    const missing = this.eventLog.query({ typePrefix: 'projectforge.', order: 'asc' })
      .filter((event) => !recorded.has(event.id));
    let appended = 0;
    const failures = [];
    for (const event of missing) {
      try {
        await this.audit.append({
          action: event.type,
          actor: this.actor,
          projectId: event.projectId,
          outcome: event.severity === 'warn' ? 'failure' : 'success',
          eventId: event.id,
          details: { ...event.payload, reconciled: true },
        });
        appended += 1;
      } catch (error) {
        failures.push({ eventId: event.id, message: error.message });
      }
    }
    if (!failures.length) this.auditError = null;
    else this.auditError = `ProjectForge audit reconciliation failed: ${failures[0].message}`;
    return { appended, pending: failures.length, failures };
  }
}

export { PROJECTFORGE_STORAGE_KEY };
