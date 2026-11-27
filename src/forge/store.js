/**
 * Shared Forge state: projects, assets metadata, jobs, credits, subscriptions
 * and audit history. Asset bytes live in IndexedDB (or the injected blob
 * store); this module keeps only metadata so localStorage stays small.
 *
 * This is a local-first store. There is no authentication, no hosted API and
 * no real payment capture. Sandbox subscription/purchase methods are explicit
 * test instruments, not checkout.
 */
import {
  FORGE_STORAGE_KEY,
  JOB_TYPES,
  PLANS,
  creditPackById,
  defaultBillingSettings,
  defaultPlanPrices,
  planById,
} from './catalog.js';
import { ledgerBalance, verifyLedger } from './ledger.js';

export class ForgeError extends Error {
  constructor(code, message, detail = null) {
    super(message);
    this.name = 'ForgeError';
    this.code = code;
    this.detail = detail;
  }
}

export class MemoryStorage {
  constructor(seed = {}) {
    this.map = new Map(Object.entries(seed));
  }

  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }

  setItem(key, value) {
    this.map.set(key, String(value));
  }

  removeItem(key) {
    this.map.delete(key);
  }
}

export class MemoryBlobStore {
  constructor() {
    this.map = new Map();
  }

  async put(id, bytes) {
    this.map.set(id, bytes);
    return id;
  }

  async get(id) {
    return this.map.get(id) || null;
  }

  async remove(id) {
    this.map.delete(id);
  }

  async usage() {
    let total = 0;
    for (const value of this.map.values()) total += value?.byteLength || 0;
    return total;
  }
}

let counter = 0;

function fallbackId(prefix = 'forge') {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

function defaultId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return fallbackId(prefix);
}

function isoNow(ms) {
  return new Date(ms).toISOString();
}

function byteLength(bytes) {
  if (!bytes) return 0;
  return bytes.byteLength ?? bytes.length ?? 0;
}

function safeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

export class ForgeStore {
  constructor({
    storage = globalThis.localStorage,
    blobStore = new MemoryBlobStore(),
    now = () => Date.now(),
    idFactory = defaultId,
  } = {}) {
    this.storage = storage || new MemoryStorage();
    this.blobStore = blobStore || new MemoryBlobStore();
    this.now = now;
    this.idFactory = idFactory;
    const loaded = this.load();
    if (loaded) {
      this.state = loaded;
    } else {
      this.state = this.createInitialState();
      this.appendLedgerEntry({
        kind: 'grant',
        amount: this.plan.credits,
        description: 'Initial Free plan monthly allocation',
        idempotencyKey: 'grant:free:initial',
        meta: { planId: 'free', period: this.state.account.periodStart },
      });
      this.logAudit('account.created', 'Local owner workspace created on the Free plan.', { planId: 'free' });
      this.persist();
    }
  }

  createInitialState() {
    const at = this.now();
    const start = isoNow(at);
    const end = isoNow(at + THIRTY_DAYS);
    return {
      version: 1,
      user: {
        id: 'local-owner',
        name: 'Local Owner',
        email: 'local@tgg.invalid',
        role: 'owner',
        createdAt: start,
        auth: 'local-only',
      },
      settings: {
        planPrices: defaultPlanPrices(),
        billing: defaultBillingSettings(),
        failureInjection: false,
        activeProjectId: null,
        activeView: 'home',
      },
      account: {
        planId: 'free',
        status: 'active',
        periodStart: start,
        periodEnd: end,
        cancelAtPeriodEnd: false,
        subscriptionId: null,
      },
      subscriptions: [],
      projects: [],
      assets: [],
      jobs: [],
      playtests: [],
      ledger: [],
      webhookEvents: [],
      audit: [],
    };
  }

  load() {
    try {
      const raw = this.storage.getItem(FORGE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.ledger)) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  persist() {
    this.storage.setItem(FORGE_STORAGE_KEY, JSON.stringify(this.state));
    return this.state;
  }

  get plan() {
    return planById(this.state.account.planId);
  }

  get entitlements() {
    const plan = this.plan;
    return {
      planId: plan.id,
      planName: plan.name,
      credits: plan.credits,
      assets: plan.assets ?? Infinity,
      concurrency: plan.concurrency,
      storageMb: plan.storageMb ?? Infinity,
      priceUsd: this.state.settings.planPrices[plan.id] ?? plan.priceUsd,
      custom: plan.id === 'enterprise',
    };
  }

  get balance() {
    return ledgerBalance(this.state.ledger);
  }

  get usage() {
    const storedBytes = this.state.assets.reduce((sum, asset) => sum + safeNumber(asset.sizeBytes), 0);
    return {
      assets: this.state.assets.length,
      assetLimit: this.entitlements.assets,
      storedBytes,
      storageMb: storedBytes / (1024 * 1024),
      storageLimitMb: this.entitlements.storageMb,
      runningJobs: this.state.jobs.filter((job) => job.status === 'running').length,
      queuedJobs: this.state.jobs.filter((job) => job.status === 'queued').length,
      balance: this.balance,
      planId: this.plan.id,
    };
  }

  get activeProject() {
    return this.state.projects.find((project) => project.id === this.state.settings.activeProjectId) || null;
  }

  getProject(projectId) {
    return this.state.projects.find((project) => project.id === projectId) || null;
  }

  getAsset(assetId) {
    return this.state.assets.find((asset) => asset.id === assetId) || null;
  }

  getJob(jobId) {
    return this.state.jobs.find((job) => job.id === jobId) || null;
  }

  requireProject(projectId) {
    const project = this.getProject(projectId);
    if (!project) throw new ForgeError('missing_project', 'That project does not exist.');
    return project;
  }

  requireAsset(assetId) {
    const asset = this.getAsset(assetId);
    if (!asset) throw new ForgeError('missing_asset', 'That asset does not exist.');
    return asset;
  }

  requireJob(jobId) {
    const job = this.getJob(jobId);
    if (!job) throw new ForgeError('missing_job', 'That job does not exist.');
    return job;
  }

  ensureProject({ name = 'Untitled Forge Production', brief = '' } = {}) {
    if (this.activeProject) return this.activeProject;
    return this.createProject({ name, brief });
  }

  createProject({ name = 'Untitled Forge Production', brief = '', engine = 'tgg-browser' } = {}) {
    const at = isoNow(this.now());
    const project = {
      id: this.idFactory('project'),
      name: String(name || 'Untitled Forge Production').slice(0, 120),
      brief: String(brief || '').slice(0, 2000),
      engine,
      status: 'active',
      assetIds: [],
      scenario: null,
      stagedScenario: null,
      versions: [],
      activeVersion: null,
      lastPlaytest: null,
      memory: { brief: String(brief || ''), notes: '', agent: 'local-rules' },
      permissions: {
        owner: this.state.user.id,
        editors: [],
        viewers: [],
        visibility: 'local-only',
      },
      createdAt: at,
      updatedAt: at,
    };
    this.state.projects.push(project);
    this.state.settings.activeProjectId = project.id;
    this.logAudit('project.created', `Project “${project.name}” created.`, { projectId: project.id });
    this.persist();
    return project;
  }

  setActiveProject(projectId) {
    this.requireProject(projectId);
    this.state.settings.activeProjectId = projectId;
    this.persist();
    return this.activeProject;
  }

  updateProject(projectId, patch = {}) {
    const project = this.requireProject(projectId);
    if (patch.name !== undefined) project.name = String(patch.name).slice(0, 120);
    if (patch.brief !== undefined) project.brief = String(patch.brief).slice(0, 2000);
    if (patch.memory !== undefined) project.memory = { ...project.memory, ...patch.memory };
    project.updatedAt = isoNow(this.now());
    this.logAudit('project.updated', `Project “${project.name}” updated.`, { projectId });
    this.persist();
    return project;
  }

  canEditProject(projectId) {
    const project = this.getProject(projectId);
    if (!project) return false;
    return project.permissions.owner === this.state.user.id
      || project.permissions.editors.includes(this.state.user.id);
  }

  stageScenario(projectId, scenario, note = 'Staged gameplay scenario') {
    const project = this.requireProject(projectId);
    if (!this.canEditProject(projectId)) throw new ForgeError('forbidden', 'This local role cannot edit that project.');
    project.stagedScenario = { ...scenario, updatedAt: isoNow(this.now()) };
    project.memory.notes = note;
    project.updatedAt = isoNow(this.now());
    this.logAudit('gameplay.staged', `Staged “${scenario?.name || 'scenario'}” in ${project.name}.`, { projectId });
    this.persist();
    return project;
  }

  commitScenario(projectId, scenario = null, note = 'Gameplay scenario committed') {
    const project = this.requireProject(projectId);
    const next = scenario || project.stagedScenario || project.scenario;
    if (!next) throw new ForgeError('missing_scenario', 'There is no staged scenario to commit.');
    const version = {
      id: this.idFactory('version'),
      number: project.versions.length + 1,
      at: isoNow(this.now()),
      note,
      scenario: clone(next),
      assetIds: [...project.assetIds],
    };
    project.scenario = clone(next);
    project.stagedScenario = clone(next);
    project.versions.push(version);
    project.activeVersion = version.id;
    project.updatedAt = isoNow(this.now());
    this.logAudit('gameplay.committed', `Committed version ${version.number} of ${project.name}.`, {
      projectId,
      versionId: version.id,
    });
    this.persist();
    return version;
  }

  rollbackScenario(projectId, versionId) {
    const project = this.requireProject(projectId);
    const version = project.versions.find((item) => item.id === versionId);
    if (!version) throw new ForgeError('missing_version', 'That version does not exist.');
    project.scenario = clone(version.scenario);
    project.stagedScenario = clone(version.scenario);
    project.activeVersion = version.id;
    project.updatedAt = isoNow(this.now());
    this.logAudit('gameplay.rolled_back', `Rolled ${project.name} back to version ${version.number}.`, {
      projectId,
      versionId,
    });
    this.persist();
    return project;
  }

  recordPlaytest(projectId, scenario, result, assetId = null) {
    const project = this.requireProject(projectId);
    const playtest = {
      id: this.idFactory('playtest'),
      projectId,
      assetId,
      scenario: clone(scenario),
      result,
      at: isoNow(this.now()),
    };
    this.state.playtests.unshift(playtest);
    project.lastPlaytest = playtest.id;
    project.updatedAt = isoNow(this.now());
    this.logAudit('gameplay.playtest', `Playtest ${playtest.id} ${result?.status || 'recorded'}.`, {
      projectId,
      playtestId: playtest.id,
    });
    this.persist();
    return playtest;
  }

  getPlaytest(playtestId) {
    return this.state.playtests.find((playtest) => playtest.id === playtestId) || null;
  }

  assertAssetCapacity() {
    const usage = this.usage;
    if (usage.assets + 1 > usage.assetLimit) {
      throw new ForgeError(
        'asset_limit',
        `The ${this.plan.name} plan allows ${usage.assetLimit} saved assets. Delete one or change plan.`,
      );
    }
  }

  assertStorageCapacity(incomingBytes = 0) {
    const usage = this.usage;
    const nextBytes = usage.storedBytes + incomingBytes;
    if (Number.isFinite(this.entitlements.storageMb) && nextBytes > this.entitlements.storageMb * 1024 * 1024) {
      throw new ForgeError(
        'storage_limit',
        `This asset would exceed the ${this.entitlements.storageMb} MB local storage allowance for ${this.plan.name}.`,
      );
    }
  }

  async addAsset(record, bytes) {
    if (!record?.id) throw new ForgeError('missing_asset', 'An asset id is required.');
    if (!bytes || byteLength(bytes) === 0) throw new ForgeError('missing_asset_bytes', 'No asset bytes were provided.');
    if (this.getAsset(record.id)) throw new ForgeError('duplicate_asset', 'That asset already exists.');
    this.assertAssetCapacity();
    this.assertStorageCapacity(byteLength(bytes));
    await this.blobStore.put(record.id, bytes);
    const at = isoNow(this.now());
    const asset = {
      id: record.id,
      name: String(record.name || 'Untitled asset').slice(0, 160),
      kind: record.kind || 'prop',
      format: record.format || 'glb',
      source: record.source || { type: 'local', name: 'TGG Local Procedural' },
      template: record.template || '',
      provider: record.provider || 'tgg-local-procedural',
      sizeBytes: byteLength(bytes),
      hash: record.hash || '',
      stats: record.stats || {},
      validation: record.validation || null,
      license: record.license || {
        name: 'Unknown — verify before use',
        commercialUse: 'unknown',
        restrictions: 'User-supplied or unspecified. Do not assume commercial rights.',
      },
      provenance: record.provenance || {
        creator: this.state.user.id,
        source: 'local-forge',
        model: record.provider || 'tgg-local-procedural',
        generatedAt: at,
        owner: this.state.user.id,
      },
      thumb: record.thumb || '',
      projectId: record.projectId || this.state.settings.activeProjectId || null,
      revision: 1,
      history: [
        {
          revision: 1,
          at,
          action: 'created',
          note: record.historyNote || 'Created in TGG 3D Forge.',
        },
      ],
      createdAt: at,
      updatedAt: at,
      bytesKey: record.id,
    };
    this.state.assets.unshift(asset);
    const project = this.getProject(asset.projectId);
    if (project && !project.assetIds.includes(asset.id)) project.assetIds.push(asset.id);
    this.logAudit('asset.saved', `Asset “${asset.name}” saved (${asset.format.toUpperCase()}).`, {
      assetId: asset.id,
      sizeBytes: asset.sizeBytes,
    });
    this.persist();
    return asset;
  }

  async updateAsset(assetId, patch = {}, { bytes = null, note = 'Asset updated' } = {}) {
    const asset = this.requireAsset(assetId);
    if (bytes) {
      this.assertStorageCapacity(byteLength(bytes) - safeNumber(asset.sizeBytes));
      await this.blobStore.put(asset.id, bytes);
    }
    Object.assign(asset, patch);
    if (bytes) {
      asset.sizeBytes = byteLength(bytes);
      asset.revision = safeNumber(asset.revision) + 1;
      asset.updatedAt = isoNow(this.now());
      asset.history = [
        ...(asset.history || []),
        { revision: asset.revision, at: asset.updatedAt, action: 'processed', note },
      ];
    } else {
      asset.updatedAt = isoNow(this.now());
    }
    this.logAudit('asset.updated', `Asset “${asset.name}” updated.`, { assetId, revision: asset.revision });
    this.persist();
    return asset;
  }

  async deleteAsset(assetId) {
    const asset = this.requireAsset(assetId);
    await this.blobStore.remove(asset.id);
    this.state.assets = this.state.assets.filter((item) => item.id !== assetId);
    for (const project of this.state.projects) {
      project.assetIds = project.assetIds.filter((id) => id !== assetId);
    }
    this.logAudit('asset.deleted', `Asset “${asset.name}” deleted.`, { assetId });
    this.persist();
    return true;
  }

  async readAssetBytes(assetId) {
    const asset = this.requireAsset(assetId);
    return this.blobStore.get(asset.bytesKey || asset.id);
  }

  async markAssetMissing(assetId, note = '') {
    const asset = this.requireAsset(assetId);
    if (asset.bytesMissing) return asset;
    const at = isoNow(this.now());
    asset.bytesMissing = true;
    asset.missingSince = at;
    asset.history = [
      ...(asset.history || []),
      {
        revision: asset.revision,
        at,
        action: 'missing-bytes',
        note: note || 'The IndexedDB bytes were missing; metadata was kept so the asset can be recovered or removed individually.',
      },
    ];
    this.logAudit('asset.missing_bytes', `Asset “${asset.name}” has no IndexedDB bytes.`, { assetId: asset.id });
    this.persist();
    return asset;
  }

  async reconcileAssets({ recover = null } = {}) {
    const at = isoNow(this.now());
    const report = { checked: 0, repaired: [], missing: [], errors: [] };
    let changed = false;
    for (const asset of this.state.assets.slice()) {
      report.checked += 1;
      const key = asset.bytesKey || asset.id;
      let bytes = null;
      try {
        bytes = await this.blobStore.get(key);
      } catch (error) {
        report.errors.push({ assetId: asset.id, message: `Could not read IndexedDB: ${error.message}` });
        continue;
      }
      if (bytes && byteLength(bytes) > 0) {
        if (asset.bytesMissing) {
          delete asset.bytesMissing;
          delete asset.missingSince;
          asset.updatedAt = at;
          changed = true;
        }
        continue;
      }
      let replacement = null;
      if (typeof recover === 'function') {
        try {
          replacement = await recover(asset);
        } catch (error) {
          report.errors.push({ assetId: asset.id, message: error.message });
        }
      }
      if (replacement?.bytes && byteLength(replacement.bytes) > 0) {
        try {
          await this.blobStore.put(key, replacement.bytes);
        } catch (error) {
          report.errors.push({ assetId: asset.id, message: `Could not restore bytes: ${error.message}` });
          replacement = null;
        }
      }
      if (replacement?.bytes && byteLength(replacement.bytes) > 0) {
        const replacesDifferentBytes = Boolean(replacement.hash && asset.hash && replacement.hash !== asset.hash);
        if (replacesDifferentBytes) asset.revision = safeNumber(asset.revision) + 1;
        asset.sizeBytes = byteLength(replacement.bytes);
        if (replacement.hash !== undefined) asset.hash = replacement.hash;
        if (replacement.stats !== undefined) asset.stats = replacement.stats;
        if (replacement.validation !== undefined) asset.validation = replacement.validation;
        if (replacement.format) asset.format = replacement.format;
        delete asset.bytesMissing;
        delete asset.missingSince;
        asset.recoveredAt = at;
        asset.updatedAt = at;
        asset.history = [
          ...(asset.history || []),
          {
            revision: asset.revision,
            at,
            action: 'recovered',
            note: replacement.note || 'Missing IndexedDB bytes were rebuilt from the asset recipe.',
          },
        ];
        this.logAudit('asset.recovered', `Asset “${asset.name}” was rebuilt after its IndexedDB bytes were missing.`, {
          assetId: asset.id,
          sizeBytes: asset.sizeBytes,
        });
        report.repaired.push(asset.id);
        changed = true;
        continue;
      }
      if (!asset.bytesMissing) {
        asset.bytesMissing = true;
        asset.missingSince = at;
        asset.history = [
          ...(asset.history || []),
          {
            revision: asset.revision,
            at,
            action: 'missing-bytes',
            note: 'The IndexedDB bytes were missing and no recovery recipe was available. Metadata was kept; re-import or remove only this asset.',
          },
        ];
        this.logAudit('asset.missing_bytes', `Asset “${asset.name}” has no IndexedDB bytes.`, { assetId: asset.id });
        changed = true;
      }
      report.missing.push(asset.id);
    }
    if (changed) this.persist();
    return report;
  }

  appendLedgerEntry({ kind, amount, description = '', jobId = null, idempotencyKey = '', meta = null }) {
    if (idempotencyKey) {
      const duplicate = this.state.ledger.find((entry) => entry.idempotencyKey === idempotencyKey);
      if (duplicate) {
        throw new ForgeError('duplicate_ledger_entry', 'That ledger operation already exists.', {
          idempotencyKey,
          entryId: duplicate.id,
        });
      }
    }
    const numericAmount = safeNumber(amount);
    const balanceAfter = this.balance + numericAmount;
    if (balanceAfter < 0) {
      throw new ForgeError('insufficient_credits', 'Not enough credits for this operation.', {
        balance: this.balance,
        required: Math.abs(numericAmount),
      });
    }
    const entry = {
      id: this.idFactory('ledger'),
      at: isoNow(this.now()),
      kind,
      amount: numericAmount,
      balanceAfter,
      description: String(description).slice(0, 240),
      jobId,
      idempotencyKey,
      meta,
    };
    this.state.ledger.push(entry);
    return entry;
  }

  getLedger() {
    return this.state.ledger.slice();
  }

  verifyLedger() {
    return verifyLedger(this.state.ledger);
  }

  logAudit(action, detail = '', meta = null) {
    this.state.audit.unshift({
      id: this.idFactory('audit'),
      at: isoNow(this.now()),
      actor: this.state.user.id,
      action,
      detail: String(detail).slice(0, 300),
      meta,
    });
    this.state.audit = this.state.audit.slice(0, 400);
  }

  getAudit() {
    return this.state.audit.slice();
  }

  createJob({
    type = 'generate',
    provider = null,
    prompt = '',
    templateId = 'courier',
    seed = 1,
    cost = null,
    projectId = null,
    meta = null,
  } = {}) {
    const config = JOB_TYPES[type];
    if (!config) throw new ForgeError('unknown_job', 'Unknown job type.');
    const jobCost = cost === null ? config.costCredits : Math.max(0, safeNumber(cost));
    const at = isoNow(this.now());
    const job = {
      id: this.idFactory('job'),
      type,
      label: config.label,
      provider: provider || config.provider,
      status: 'queued',
      prompt: String(prompt || '').slice(0, 500),
      templateId,
      seed: safeNumber(seed),
      cost: jobCost,
      chargeId: null,
      chargeAttempt: jobCost > 0 ? 1 : 0,
      holdEntryId: null,
      releaseEntryId: null,
      released: false,
      refunded: false,
      attempts: 1,
      progress: 0,
      note: config.description,
      assetId: null,
      result: null,
      error: null,
      projectId: projectId || this.state.settings.activeProjectId || null,
      meta,
      createdAt: at,
      startedAt: null,
      completedAt: null,
    };
    if (jobCost > 0) {
      const entry = this.appendLedgerEntry({
        kind: 'hold',
        amount: -jobCost,
        description: `Credit hold for ${config.label}`,
        jobId: job.id,
        idempotencyKey: `job:${job.id}:hold:1`,
        meta: { jobId: job.id, attempt: 1, type },
      });
      job.chargeId = entry.id;
      job.holdEntryId = entry.id;
    }
    this.state.jobs.unshift(job);
    this.logAudit('job.queued', `${job.label} queued${jobCost ? ` for ${jobCost} credits` : ''}.`, {
      jobId: job.id,
      projectId: job.projectId,
    });
    this.persist();
    return job;
  }

  startJob(jobId) {
    const job = this.requireJob(jobId);
    if (job.status !== 'queued') throw new ForgeError('job_state', `Job is ${job.status}, not queued.`);
    const running = this.state.jobs.filter((item) => item.status === 'running').length;
    if (running >= this.entitlements.concurrency) {
      throw new ForgeError(
        'concurrency_limit',
        `${this.plan.name} allows ${this.entitlements.concurrency} concurrent job${this.entitlements.concurrency === 1 ? '' : 's'}.`,
      );
    }
    job.status = 'running';
    job.startedAt = isoNow(this.now());
    job.progress = 0.05;
    this.logAudit('job.started', `${job.label} started.`, { jobId: job.id });
    this.persist();
    return job;
  }

  updateJobProgress(jobId, progress, note = '') {
    const job = this.getJob(jobId);
    if (!job || job.status !== 'running') return job;
    job.progress = Math.max(0, Math.min(0.98, safeNumber(progress)));
    if (note) job.note = String(note).slice(0, 240);
    this.persist();
    return job;
  }

  succeedJob(jobId, { assetId = null, result = null } = {}) {
    const job = this.requireJob(jobId);
    if (!['running', 'queued'].includes(job.status)) {
      throw new ForgeError('job_state', `Job is ${job.status}; it cannot succeed.`);
    }
    if (job.holdEntryId) {
      this.appendLedgerEntry({
        kind: 'capture',
        amount: 0,
        description: `Capture credit hold for ${job.label}`,
        jobId: job.id,
        idempotencyKey: `job:${job.id}:capture`,
        meta: { jobId: job.id, holdEntryId: job.holdEntryId },
      });
    }
    job.status = 'succeeded';
    job.progress = 1;
    job.assetId = assetId;
    job.result = result;
    job.error = null;
    job.completedAt = isoNow(this.now());
    this.logAudit('job.succeeded', `${job.label} succeeded.`, { jobId: job.id, assetId });
    this.persist();
    return job;
  }

  releaseJobCredits(job, reason) {
    if (!job || job.cost <= 0 || job.released || job.refunded) return null;
    const entry = this.appendLedgerEntry({
      kind: 'release',
      amount: job.cost,
      description: `Release credit hold: ${reason}`,
      jobId: job.id,
      idempotencyKey: `job:${job.id}:release:${job.chargeAttempt}`,
      meta: { jobId: job.id, attempt: job.chargeAttempt, reason },
    });
    job.released = true;
    job.releaseEntryId = entry.id;
    return entry;
  }

  failJob(jobId, error = 'Job failed') {
    const job = this.requireJob(jobId);
    if (['succeeded', 'cancelled', 'failed'].includes(job.status)) {
      throw new ForgeError('job_state', `Job is already ${job.status}.`);
    }
    this.releaseJobCredits(job, 'Job failed');
    job.status = 'failed';
    job.error = String(error?.message || error || 'Job failed').slice(0, 500);
    job.progress = 0;
    job.completedAt = isoNow(this.now());
    this.logAudit('job.failed', `${job.label} failed: ${job.error}`, { jobId: job.id });
    this.persist();
    return job;
  }

  cancelJob(jobId, reason = 'Cancelled by user') {
    const job = this.requireJob(jobId);
    if (['succeeded', 'cancelled', 'failed'].includes(job.status)) {
      throw new ForgeError('job_state', `Job is already ${job.status}.`);
    }
    this.releaseJobCredits(job, reason);
    job.status = 'cancelled';
    job.error = null;
    job.note = String(reason).slice(0, 240);
    job.completedAt = isoNow(this.now());
    this.logAudit('job.cancelled', `${job.label} cancelled.`, { jobId: job.id });
    this.persist();
    return job;
  }

  retryJob(jobId) {
    const job = this.requireJob(jobId);
    if (!['failed', 'cancelled'].includes(job.status)) {
      throw new ForgeError(
        'job_state',
        'Only a failed or cancelled job can be retried; an active or successful job is never charged twice.',
      );
    }
    const attempt = safeNumber(job.attempts) + 1;
    if (job.cost > 0) {
      const entry = this.appendLedgerEntry({
        kind: 'hold',
        amount: -job.cost,
        description: `Retry credit hold for ${job.label}`,
        jobId: job.id,
        idempotencyKey: `job:${job.id}:hold:${attempt}`,
        meta: { jobId: job.id, attempt, type: job.type, retry: true },
      });
      job.chargeAttempt = attempt;
      job.chargeId = entry.id;
      job.holdEntryId = entry.id;
      job.releaseEntryId = null;
      job.released = false;
    }
    job.attempts = attempt;
    job.status = 'queued';
    job.progress = 0;
    job.error = null;
    job.completedAt = null;
    job.startedAt = null;
    this.logAudit('job.retried', `${job.label} queued for attempt ${attempt}.`, { jobId: job.id, attempt });
    this.persist();
    return job;
  }

  refundJob(jobId, reason = 'Support refund') {
    const job = this.requireJob(jobId);
    if (job.status !== 'succeeded') {
      throw new ForgeError('job_state', 'Only a succeeded job can be refunded.');
    }
    if (job.refunded) throw new ForgeError('already_refunded', 'That job was already refunded.');
    if (job.cost <= 0) throw new ForgeError('zero_cost', 'That job has no credit cost to refund.');
    const entry = this.appendLedgerEntry({
      kind: 'refund',
      amount: job.cost,
      description: `Refund: ${reason}`,
      jobId: job.id,
      idempotencyKey: `job:${job.id}:refund`,
      meta: { jobId: job.id, reason },
    });
    job.refunded = true;
    this.logAudit('job.refunded', `${job.label} refunded: ${reason}`, { jobId: job.id });
    this.persist();
    return { job, entry };
  }

  recordWebhookEvent(eventId, type, payload = null) {
    if (!eventId) throw new ForgeError('missing_event', 'A webhook event id is required for idempotency.');
    const existing = this.state.webhookEvents.find((event) => event.id === eventId);
    if (existing) return { duplicate: true, event: existing };
    const event = {
      id: String(eventId).slice(0, 160),
      type: String(type || 'unknown'),
      at: isoNow(this.now()),
      payload,
      provider: 'sandbox',
    };
    this.state.webhookEvents.unshift(event);
    this.state.webhookEvents = this.state.webhookEvents.slice(0, 200);
    return { duplicate: false, event };
  }

  purchaseCredits({ packId, eventId, provider = 'sandbox' } = {}) {
    const billing = this.state.settings.billing;
    if (!billing.sandboxEnabled) {
      throw new ForgeError('billing_disabled', 'Sandbox billing is disabled. No real payment provider is configured.');
    }
    if (provider !== 'sandbox') {
      throw new ForgeError('provider_unavailable', `${provider} is not configured in this build.`);
    }
    const pack = creditPackById(packId);
    if (!pack) throw new ForgeError('unknown_pack', 'Unknown credit pack.');
    const duplicate = this.state.webhookEvents.find((event) => event.id === eventId);
    if (duplicate) return { duplicate: true, event: duplicate, entry: null, pack };
    const event = this.recordWebhookEvent(eventId, 'sandbox.credits.purchased', {
      packId,
      credits: pack.credits,
      priceUsd: pack.priceUsd,
    });
    const entry = this.appendLedgerEntry({
      kind: 'purchase',
      amount: pack.credits,
      description: `Sandbox credit pack ${pack.id} — $${pack.priceUsd} simulated, not charged`,
      idempotencyKey: `webhook:${eventId}:credits`,
      meta: { packId, priceUsd: pack.priceUsd, provider: 'sandbox', simulation: true },
    });
    this.logAudit('billing.sandbox_purchase', `Sandbox credit pack ${pack.id} confirmed; no real money moved.`, {
      packId,
      credits: pack.credits,
      eventId,
    });
    this.persist();
    return { duplicate: false, event: event.event, entry, pack };
  }

  startSandboxSubscription({ planId, eventId, provider = 'sandbox' } = {}) {
    const billing = this.state.settings.billing;
    if (!billing.sandboxEnabled) {
      throw new ForgeError('billing_disabled', 'Sandbox billing is disabled.');
    }
    if (provider !== 'sandbox') {
      throw new ForgeError('provider_unavailable', `${provider} is not configured in this build.`);
    }
    const plan = planById(planId);
    if (!['creator', 'studio', 'enterprise'].includes(plan.id)) {
      throw new ForgeError('invalid_plan', 'Choose a proposed paid plan for the sandbox test.');
    }
    const existing = this.state.webhookEvents.find((event) => event.id === eventId);
    if (existing) return { duplicate: true, event: existing, plan, subscription: null };
    const event = this.recordWebhookEvent(eventId, 'sandbox.subscription.started', {
      planId: plan.id,
      priceUsd: this.state.settings.planPrices[plan.id] ?? plan.priceUsd,
    });
    const at = this.now();
    const previous = this.state.account.planId;
    const subscription = {
      id: this.idFactory('subscription'),
      planId: plan.id,
      status: 'active',
      provider: 'sandbox',
      sandbox: true,
      startedAt: isoNow(at),
      cancelAt: null,
      eventId,
    };
    this.state.subscriptions.unshift(subscription);
    this.state.account.planId = plan.id;
    this.state.account.status = 'active';
    this.state.account.subscriptionId = subscription.id;
    this.state.account.cancelAtPeriodEnd = false;
    this.state.account.periodStart = isoNow(at);
    this.state.account.periodEnd = isoNow(at + THIRTY_DAYS);
    const grant = safeNumber(plan.credits);
    let entry = null;
    if (grant > 0) {
      entry = this.appendLedgerEntry({
        kind: 'grant',
        amount: grant,
        description: `Sandbox ${plan.name} allocation — no real payment`,
        idempotencyKey: `webhook:${eventId}:plan-grant`,
        meta: { planId: plan.id, eventId, simulation: true },
      });
    }
    this.logAudit(
      'billing.sandbox_subscription',
      `Sandbox plan ${previous} → ${plan.id}; no real money moved.`,
      { planId: plan.id, eventId, subscriptionId: subscription.id },
    );
    this.persist();
    return { duplicate: false, event: event.event, plan, subscription, entry };
  }

  cancelSubscription({ eventId } = {}) {
    if (!this.state.account.subscriptionId) {
      throw new ForgeError('no_subscription', 'There is no active subscription to cancel.');
    }
    if (eventId) {
      const duplicate = this.state.webhookEvents.find((event) => event.id === eventId);
      if (duplicate) return { duplicate: true, event: duplicate };
      this.recordWebhookEvent(eventId, 'sandbox.subscription.cancelled', {
        subscriptionId: this.state.account.subscriptionId,
      });
    }
    const subscription = this.state.subscriptions.find(
      (item) => item.id === this.state.account.subscriptionId,
    );
    if (subscription) {
      subscription.status = 'cancel_at_period_end';
      subscription.cancelAt = this.state.account.periodEnd;
    }
    this.state.account.cancelAtPeriodEnd = true;
    this.logAudit('billing.sandbox_cancelled', 'Sandbox subscription set to cancel at period end.', {
      subscriptionId: this.state.account.subscriptionId,
    });
    this.persist();
    return { duplicate: false, subscription };
  }

  allocateMonthlyCredits() {
    const at = this.now();
    if (new Date(this.state.account.periodEnd).getTime() > at) {
      return { allocated: false, reason: 'Current period is still open.', balance: this.balance };
    }
    const credits = safeNumber(this.plan.credits);
    const entry = credits > 0
      ? this.appendLedgerEntry({
        kind: 'grant',
        amount: credits,
        description: `${this.plan.name} monthly allocation`,
        idempotencyKey: `grant:${this.plan.id}:${this.state.account.periodEnd}`,
        meta: { planId: this.plan.id, monthly: true },
      })
      : null;
    this.state.account.periodStart = this.state.account.periodEnd;
    this.state.account.periodEnd = isoNow(at + THIRTY_DAYS);
    this.state.account.cancelAtPeriodEnd = false;
    this.logAudit('billing.monthly_allocation', `${this.plan.name} monthly allocation processed.`, {
      credits,
    });
    this.persist();
    return { allocated: true, entry, credits, balance: this.balance };
  }

  updatePlanPrice(planId, priceUsd) {
    if (!PLANS.some((plan) => plan.id === planId)) throw new ForgeError('unknown_plan', 'Unknown plan.');
    const number = Number(priceUsd);
    if (!Number.isFinite(number) || number < 0) throw new ForgeError('invalid_price', 'Enter a valid non-negative price.');
    this.state.settings.planPrices[planId] = number;
    this.logAudit('admin.plan_price', `${planId} draft price set to $${number}.`, { planId, priceUsd: number });
    this.persist();
    return this.state.settings.planPrices[planId];
  }

  setFailureInjection(enabled) {
    this.state.settings.failureInjection = Boolean(enabled);
    this.logAudit('admin.failure_injection', `Generation failure injection ${enabled ? 'enabled' : 'disabled'}.`);
    this.persist();
    return this.state.settings.failureInjection;
  }

  setSandboxBilling(enabled) {
    this.state.settings.billing.sandboxEnabled = Boolean(enabled);
    this.logAudit('admin.sandbox_billing', `Sandbox billing ${enabled ? 'enabled' : 'disabled'}.`);
    this.persist();
    return this.state.settings.billing.sandboxEnabled;
  }

  resetLocalWorkspace() {
    const at = this.now();
    this.state = this.createInitialState();
    this.state.settings.planPrices = defaultPlanPrices();
    this.appendLedgerEntry({
      kind: 'grant',
      amount: this.plan.credits,
      description: 'Initial Free plan monthly allocation (reset)',
      idempotencyKey: `grant:free:reset:${at}`,
      meta: { planId: 'free' },
    });
    this.logAudit('admin.reset', 'Local Forge workspace reset. Asset bytes must be deleted separately.');
    this.persist();
    return this.state;
  }

  summary() {
    const usage = this.usage;
    const assetBytes = usage.storedBytes;
    return {
      version: this.state.version,
      user: this.state.user,
      plan: this.plan,
      entitlements: this.entitlements,
      account: this.state.account,
      usage,
      balance: this.balance,
      assets: this.state.assets.length,
      projects: this.state.projects.length,
      jobs: this.state.jobs.length,
      playtests: this.state.playtests.length,
      storedBytes: assetBytes,
      ledger: this.verifyLedger(),
      billing: this.state.settings.billing,
    };
  }

  toJSON() {
    return clone(this.state);
  }
}
