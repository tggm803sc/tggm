/**
 * TGG Cloud workspace service.
 *
 * The one place the customer platform is allowed to change state. It composes
 * the durable store, the provider registry, the calculators and the shared
 * Engineering event log, audit chain, permissions and project registry.
 *
 * What is actually real here:
 * - volumes, objects and their SHA-256 digests, stored and reloadable;
 * - backups as real snapshots of those objects, with retention windows;
 * - restores that verify every digest before and after writing;
 * - meter readings derived from stored bytes and allocated slices;
 * - audit accounting identical to the other Engineering products.
 *
 * What is not real: no machine, hypervisor, network, image, licence, payment or
 * customer is created. A service in this build stops at `simulated` or
 * `locally_tested`; reaching `provider_connected` or beyond requires a
 * registered provider that reports it is connected, and there is none.
 */
import { EngineeringAuditLog } from '../engineering/audit.js';
import { EngineeringEventLog, createEngineeringEvent } from '../engineering/event.js';
import { EngineeringProjectRegistry, createEngineeringProject } from '../engineering/project.js';
import { LOCAL_OWNER } from '../engineering/permissions.js';
import { auditPolicy, createAuditWriter, runAuditedAction } from '../engineering/audited-action.js';
import { makeId, sha256Hex, toIso } from '../engineering/contracts.js';
import {
  CLOUD_ENVIRONMENT,
  CLOUD_LOCAL_PROVIDER_ID,
  CLOUD_EVENT_TYPES,
  CLOUD_SOURCE,
  CLOUD_STORAGE_KEY,
  CloudContractError,
  assertTransitionAllowed,
  cloudProjectId,
  createBackupRecord,
  createServiceRecord,
  normalizeEncoding,
  normalizeObjectPath,
  normalizeRetentionDays,
} from './contracts.js';
import { CLOUD_ECOSYSTEM_LINKS, SLICE_REFERENCE, appTemplates, architectureStatus, getProduct, productCatalog } from './catalog.js';
import {
  buildStoragePlan,
  compareBenchmark,
  estimateOperatingCost,
  sliceTiers,
} from './calculator.js';
import { createDefaultProviderRegistry } from './providers.js';
import { CloudStore } from './store.js';

/** States that assert infrastructure exists, and so need a connected provider. */
const PROVIDER_REQUIRED_STATES = Object.freeze(['provider_connected', 'provisioned', 'running', 'verified']);

function actorFrom(actor) {
  return {
    kind: actor?.kind || 'human',
    id: actor?.id || LOCAL_OWNER.id,
    name: actor?.name || LOCAL_OWNER.name,
  };
}

function digestOf(content) {
  return sha256Hex(String(content));
}

export class CloudWorkspace {
  constructor({
    storage = globalThis.localStorage,
    now = Date.now,
    role = null,
    actor = null,
    providers = null,
  } = {}) {
    this.storage = storage;
    this.now = now;
    this.role = role || LOCAL_OWNER.role;
    this.actor = actorFrom(actor || LOCAL_OWNER);
    this.store = new CloudStore({ storage, now, key: CLOUD_STORAGE_KEY });
    this.providers = providers || createDefaultProviderRegistry();
    this.eventLog = new EngineeringEventLog({ storage, now });
    this.audit = new EngineeringAuditLog({ storage, now });
    this.registry = new EngineeringProjectRegistry();
    this.registryError = null;
    this.auditError = null;
    this.writeAudit = createAuditWriter({
      audit: this.audit,
      product: 'TGG Cloud',
      onError: (message) => { this.auditError = message; },
    });
    this.syncRegistry();
  }

  get owner() {
    return { actor: { ...this.actor }, role: this.role, authenticated: false };
  }

  /* --------------------------------------------------------------------- */
  /* Registry                                                              */
  /* --------------------------------------------------------------------- */

  syncRegistry() {
    this.registry = new EngineeringProjectRegistry();
    this.registryError = null;
    for (const service of this.store.listServices()) this.safeRegister(service);
  }

  safeRegister(service) {
    try {
      return this.registerService(service);
    } catch (error) {
      this.registryError = error.message;
      return null;
    }
  }

  registerService(service) {
    const volumes = this.store.listVolumes(service.id);
    const project = createEngineeringProject({
      name: service.name,
      productNamespace: 'engineering.cloud',
      native: { sourceSystem: CLOUD_SOURCE.system, sourceProjectId: service.id },
      environment: CLOUD_ENVIRONMENT,
      metadata: {
        productId: service.productId,
        plan: service.plan,
        providerId: service.providerId,
        serviceState: service.state,
        simulated: service.simulated,
        volumeCount: volumes.length,
      },
      createdAt: service.createdAt,
      updatedAt: service.updatedAt,
    });
    this.registry.register(project);
    return project;
  }

  projectIdFor(serviceId) {
    const id = cloudProjectId(serviceId);
    if (!this.registry.has(id)) {
      const service = this.store.getService(serviceId);
      if (!service) return null;
      this.safeRegister(service);
    }
    return id;
  }

  /* --------------------------------------------------------------------- */
  /* Reads: catalog, calculator, providers, architecture                   */
  /* --------------------------------------------------------------------- */

  catalog() {
    return {
      products: productCatalog(),
      templates: appTemplates(),
      reference: { ...SLICE_REFERENCE, network: { ...SLICE_REFERENCE.network }, coresAt: { ...SLICE_REFERENCE.coresAt } },
      regions: [{ id: 'local', label: 'Local demonstration', status: 'simulated' }],
      purchasable: false,
      reason: 'No infrastructure is provisioned in this build, so nothing can be ordered.',
    };
  }

  calculator({ slices } = {}) {
    const plan = buildStoragePlan(slices);
    const estimate = estimateOperatingCost({ slices: plan.slices });
    return {
      plan,
      estimate,
      comparison: compareBenchmark({ slices: plan.slices }),
      purchasable: false,
      reason: 'Capacity and cost are modelled from a competitor benchmark and unverified assumptions.',
    };
  }

  tiers() {
    return sliceTiers();
  }

  providerList() {
    return this.providers.list();
  }

  architecture() {
    return architectureStatus();
  }

  ecosystem() {
    return CLOUD_ECOSYSTEM_LINKS.map((link) => ({ ...link }));
  }

  /* --------------------------------------------------------------------- */
  /* Audit helpers                                                         */
  /* --------------------------------------------------------------------- */

  async authorizedStep(action, projectId, step) {
    return runAuditedAction({
      role: this.role,
      actor: this.actor,
      action,
      projectId,
      writeAudit: this.writeAudit,
      step,
    });
  }

  async appendDecision(type, projectId, payload, decision, { outcome = 'success', details = {}, severity = 'info' } = {}) {
    const at = new Date(this.now()).toISOString();
    const event = createEngineeringEvent({
      type,
      occurredAt: at,
      recordedAt: at,
      projectId,
      actor: this.actor,
      source: CLOUD_SOURCE,
      severity,
      correlationId: projectId,
      payload,
      provenance: { adapter: 'tgg-cloud-store', transport: 'local-storage', ingestedAt: at },
    });
    const ingested = this.eventLog.ingest(event);
    await this.writeAudit({
      action: type,
      actor: this.actor,
      projectId,
      outcome,
      eventId: event.id,
      details: { ...details, policy: auditPolicy(decision) },
    }, 'domain');
    return { event: ingested.event, duplicate: ingested.duplicate };
  }

  /* --------------------------------------------------------------------- */
  /* Provisioning                                                          */
  /* --------------------------------------------------------------------- */

  /**
   * Create a service record. With the local provider this produces a
   * *simulated* service: a recorded intent with a plan, no machine and no
   * address. It is never created in a live state.
   */
  async createService({
    name,
    productId = 'storage-compute',
    slices = 1,
    providerId = CLOUD_LOCAL_PROVIDER_ID,
    region = 'local',
    serviceId = null,
  } = {}) {
    return this.authorizedStep('cloud.provision', null, async (decision) => {
      const product = getProduct(productId);
      if (!product) {
        throw new CloudContractError('product_unknown', `Unknown TGG Cloud product: ${productId}.`);
      }
      if (product.status === 'designed' && product.planModel === 'template') {
        throw new CloudContractError(
          'product_not_orderable',
          `${product.name} is catalog metadata only and cannot be provisioned.`,
        );
      }
      const adapter = this.providers.get(providerId);
      if (!adapter) throw new CloudContractError('provider_unknown', `Unknown provider: ${providerId}.`);

      const natively = createServiceRecord({
        id: serviceId,
        name,
        productId,
        slices,
        providerId,
        region,
        state: 'simulated',
        at: this.now(),
      });
      if (this.store.getService(natively.id)) {
        throw new CloudContractError('service_exists', `Service ${natively.id} already exists.`);
      }

      const provisioned = this.providers.provision(providerId, {
        plan: natively.plan,
        productId,
        region,
        serviceId: natively.id,
      });

      const service = this.store.insertService({
        ...natively,
        state: provisioned.state === 'simulated' ? 'simulated' : 'designed',
        simulated: true,
        nodeId: provisioned.nodeId || null,
        detail: {
          provisioning: {
            providerId,
            provisioned: provisioned.provisioned === true,
            simulated: provisioned.simulated !== false,
            address: provisioned.address || null,
            reason: provisioned.reason || null,
          },
        },
      });
      this.safeRegister(service);
      const projectId = cloudProjectId(service.id);

      await this.appendDecision(CLOUD_EVENT_TYPES.serviceCreated, projectId, {
        serviceId: service.id,
        productId: service.productId,
        slices: service.plan.slices,
        providerId,
        state: service.state,
        simulated: service.simulated,
        provisioned: provisioned.provisioned === true,
        reason: provisioned.reason || null,
      }, decision, { details: { serviceId: service.id, productId: service.productId } });

      return { service, projectId, provisioning: service.detail.provisioning };
    });
  }

  /**
   * Ask the provider what it can see. A probe reports; it never promotes a
   * service by itself, because an observation and a state change are different
   * acts and only one of them is safe to automate.
   */
  probe(serviceId) {
    const service = this.store.getService(serviceId);
    if (!service) throw new CloudContractError('service_not_found', `Service ${serviceId} does not exist.`);
    const report = this.providers.probeService(service.providerId, service);
    const adapter = this.providers.get(service.providerId);
    return {
      serviceId,
      providerId: service.providerId,
      providerConnected: Boolean(adapter?.connected && adapter.kind !== 'local'),
      recordedState: service.state,
      observed: report.observed === true,
      observedState: report.observed === true ? report.state || null : null,
      reason: report.reason || null,
      checkedAt: new Date(this.now()).toISOString(),
    };
  }

  /**
   * Move one step along the capability ladder. Skipping and unobserved live
   * states are refused; a provider that is not connected cannot carry a service
   * past `locally_tested`, no matter what a page might like to display.
   */
  async transitionService(serviceId, to, { evidence = null } = {}) {
    const service = this.store.getService(serviceId);
    const projectId = service ? this.projectIdFor(serviceId) : null;
    return this.authorizedStep('cloud.manage', projectId, async (decision) => {
      const current = this.store.getService(serviceId);
      if (!current) throw new CloudContractError('service_not_found', `Service ${serviceId} does not exist.`);

      if (PROVIDER_REQUIRED_STATES.includes(to)) {
        const adapter = this.providers.get(current.providerId);
        const connected = Boolean(adapter?.connected && adapter.kind !== 'local');
        if (!connected) {
          throw new CloudContractError(
            'provider_not_connected',
            `${current.providerId} has no connected infrastructure, so a service cannot be reported ${to}.`,
          );
        }
      }

      const move = assertTransitionAllowed(current.state, to, { evidence });
      const updated = this.store.recordServiceState(serviceId, {
        to,
        evidence,
        at: this.now(),
        note: move.reason,
      });
      this.safeRegister(updated);

      await this.appendDecision(CLOUD_EVENT_TYPES.serviceTransitioned, projectId, {
        serviceId,
        from: current.state,
        to,
        kind: move.kind,
        evidence: evidence ? { providerId: evidence.providerId || null, observed: evidence.observed === true } : null,
      }, decision, { details: { serviceId, from: current.state, to } });

      return { service: updated, transition: move, projectId };
    });
  }

  /* --------------------------------------------------------------------- */
  /* Storage                                                               */
  /* --------------------------------------------------------------------- */

  async createVolume({ serviceId, name }) {
    const service = this.store.getService(serviceId);
    const projectId = service ? this.projectIdFor(serviceId) : null;
    return this.authorizedStep('cloud.storage.write', projectId, async (decision) => {
      const volume = this.store.createVolume({ serviceId, name, at: this.now() });
      await this.appendDecision(CLOUD_EVENT_TYPES.storageWritten, projectId, {
        serviceId,
        volumeId: volume.id,
        action: 'volume.created',
        name: volume.name,
      }, decision, { details: { volumeId: volume.id } });
      return { volume, projectId };
    });
  }

  async writeObject({ volumeId, path, content, encoding = 'utf8' }) {
    const volume = this.store.getVolume(volumeId);
    const service = volume ? this.store.getService(volume.serviceId) : null;
    const projectId = service ? this.projectIdFor(service.id) : null;
    return this.authorizedStep('cloud.storage.write', projectId, async (decision) => {
      if (!volume) throw new CloudContractError('volume_not_found', `Volume ${volumeId} does not exist.`);
      const normalizedPath = normalizeObjectPath(path);
      const normalizedEncoding = normalizeEncoding(encoding);
      const sha256 = await digestOf(content);
      const written = this.store.putObject({
        volumeId,
        path: normalizedPath,
        content,
        encoding: normalizedEncoding,
        sha256,
        at: this.now(),
      });
      await this.appendDecision(CLOUD_EVENT_TYPES.storageWritten, projectId, {
        serviceId: volume.serviceId,
        volumeId,
        path: normalizedPath,
        bytes: written.object.bytes,
        sha256,
        replaced: written.replaced,
      }, decision, { details: { volumeId, path: normalizedPath } });
      return { ...written, projectId };
    });
  }

  async deleteObject({ volumeId, path }) {
    const volume = this.store.getVolume(volumeId);
    const service = volume ? this.store.getService(volume.serviceId) : null;
    const projectId = service ? this.projectIdFor(service.id) : null;
    return this.authorizedStep('cloud.storage.write', projectId, async (decision) => {
      if (!volume) throw new CloudContractError('volume_not_found', `Volume ${volumeId} does not exist.`);
      const normalizedPath = normalizeObjectPath(path);
      const result = this.store.deleteObject(volumeId, normalizedPath);
      if (!result.deleted) {
        throw new CloudContractError('object_not_found', `No object at ${normalizedPath}.`);
      }
      await this.appendDecision(CLOUD_EVENT_TYPES.objectDeleted, projectId, {
        serviceId: volume.serviceId,
        volumeId,
        path: normalizedPath,
      }, decision, { details: { volumeId, path: normalizedPath } });
      return { deleted: true, volumeId, path: normalizedPath, projectId };
    });
  }

  usage(serviceId) {
    const service = this.store.getService(serviceId);
    if (!service) throw new CloudContractError('service_not_found', `Service ${serviceId} does not exist.`);
    const volumes = this.store.listVolumes(serviceId);
    const volumeUsage = volumes.map((volume) => ({
      volumeId: volume.id,
      name: volume.name,
      ...this.store.usage(volume.id),
    }));
    const meterTotals = {};
    for (const reading of this.store.listMeters({ serviceId })) {
      meterTotals[reading.metric] = (meterTotals[reading.metric] || 0) + Number(reading.value);
    }
    return {
      serviceId,
      allocatedStorageGb: service.plan.slices * SLICE_REFERENCE.storageGb,
      storedBytes: volumeUsage.reduce((total, volume) => total + volume.byteCount, 0),
      objectCount: volumeUsage.reduce((total, volume) => total + volume.objectCount, 0),
      volumes: volumeUsage,
      backups: this.store.listBackups({ serviceId }).length,
      meterTotals,
    };
  }

  /* --------------------------------------------------------------------- */
  /* Backup and restore                                                    */
  /* --------------------------------------------------------------------- */

  async createBackup({ volumeId, retentionDays = 30 }) {
    const volume = this.store.getVolume(volumeId);
    const service = volume ? this.store.getService(volume.serviceId) : null;
    const projectId = service ? this.projectIdFor(service.id) : null;
    return this.authorizedStep('cloud.backup', projectId, async (decision) => {
      if (!volume) throw new CloudContractError('volume_not_found', `Volume ${volumeId} does not exist.`);
      const retained = normalizeRetentionDays(retentionDays);
      const objects = this.store.listObjects(volumeId);
      if (!objects.length) {
        throw new CloudContractError('backup_empty', `Volume ${volume.name} has no objects to back up.`);
      }
      const entries = objects
        .map((object) => ({
          path: object.path,
          encoding: object.encoding,
          sha256: object.sha256,
          bytes: object.bytes,
          content: object.content,
        }))
        .sort((left, right) => (left.path < right.path ? -1 : 1));

      const backup = createBackupRecord({
        volumeId,
        serviceId: volume.serviceId,
        retentionDays: retained,
        entries,
        at: this.now(),
      });
      // A backup is not "verified" until its digests are recomputed. The
      // snapshot copies trusted digests; verification is a separate, audited act.
      this.store.addBackup(backup);

      await this.appendDecision(CLOUD_EVENT_TYPES.backupCreated, projectId, {
        serviceId: volume.serviceId,
        volumeId,
        backupId: backup.id,
        objectCount: backup.objectCount,
        byteCount: backup.byteCount,
        retentionDays: retained,
        expireAt: backup.expireAt,
        verified: false,
      }, decision, { details: { backupId: backup.id, volumeId } });

      return { backup, projectId, note: 'Snapshot stored. Run verifyBackup to prove the digests.' };
    });
  }

  /** Recompute every digest in a backup and record the result. */
  async verifyBackup(backupId) {
    const backup = this.store.getBackup(backupId);
    const service = backup ? this.store.getService(backup.serviceId) : null;
    const projectId = service ? this.projectIdFor(service.id) : null;
    return this.authorizedStep('cloud.backup', projectId, async (decision) => {
      const target = this.store.getBackup(backupId);
      if (!target) throw new CloudContractError('backup_not_found', `Backup ${backupId} does not exist.`);
      const mismatches = [];
      for (const entry of target.entries) {
        const digest = await digestOf(entry.content);
        if (digest !== entry.sha256) mismatches.push({ path: entry.path, expected: entry.sha256, actual: digest });
      }
      const ok = mismatches.length === 0;
      const verified = ok && target.entries.length > 0
        ? this.store.markBackupVerified(backupId, this.now())
        : target;

      await this.appendDecision(CLOUD_EVENT_TYPES.backupVerified, projectId, {
        serviceId: target.serviceId,
        volumeId: target.volumeId,
        backupId,
        checked: target.entries.length,
        mismatches: mismatches.length,
        ok,
      }, decision, { details: { backupId, ok }, outcome: ok ? 'success' : 'failure', severity: ok ? 'info' : 'warn' });

      return { backup: verified, ok, checked: target.entries.length, mismatches, projectId };
    });
  }

  /**
   * Restore a snapshot into a volume. Every entry is verified before the first
   * write, so a corrupt backup cannot half-restore a volume; then the written
   * objects are read back and re-hashed.
   */
  async restoreBackup({ backupId, targetVolumeId = null }) {
    const backup = this.store.getBackup(backupId);
    const service = backup ? this.store.getService(backup.serviceId) : null;
    const projectId = service ? this.projectIdFor(service.id) : null;
    return this.authorizedStep('cloud.backup.restore', projectId, async (decision) => {
      const source = this.store.getBackup(backupId);
      if (!source) throw new CloudContractError('backup_not_found', `Backup ${backupId} does not exist.`);
      const volumeId = targetVolumeId || source.volumeId;
      const volume = this.store.getVolume(volumeId);
      if (!volume) throw new CloudContractError('volume_not_found', `Volume ${volumeId} does not exist.`);
      if (volume.serviceId !== source.serviceId) {
        throw new CloudContractError(
          'restore_scope_denied',
          'A backup can only be restored into a volume of the same service.',
        );
      }

      const mismatches = [];
      for (const entry of source.entries) {
        const digest = await digestOf(entry.content);
        if (digest !== entry.sha256) {
          mismatches.push({ path: entry.path, stage: 'backup', expected: entry.sha256, actual: digest });
        }
      }
      if (mismatches.length) {
        throw new CloudContractError(
          'backup_corrupt',
          `Backup ${backupId} failed verification at ${mismatches[0].path}; nothing was restored.`,
          mismatches,
        );
      }

      let restored = 0;
      for (const entry of source.entries) {
        this.store.putObject({
          volumeId,
          path: entry.path,
          content: entry.content,
          encoding: entry.encoding,
          sha256: entry.sha256,
          bytes: entry.bytes,
          at: this.now(),
        });
        restored += 1;
      }

      const after = [];
      for (const entry of source.entries) {
        const written = this.store.getObject(volumeId, entry.path);
        if (!written) {
          after.push({ path: entry.path, stage: 'readback', actual: null, expected: entry.sha256 });
          continue;
        }
        const digest = await digestOf(written.content);
        if (digest !== entry.sha256) {
          after.push({ path: entry.path, stage: 'readback', expected: entry.sha256, actual: digest });
        }
      }
      const ok = after.length === 0;

      await this.appendDecision(CLOUD_EVENT_TYPES.backupRestored, projectId, {
        serviceId: source.serviceId,
        volumeId,
        backupId,
        restored,
        checked: source.entries.length,
        ok,
      }, decision, { details: { backupId, volumeId, ok }, severity: ok ? 'info' : 'warn' });

      return { ok, restored, checked: source.entries.length, mismatches: after, volumeId, projectId };
    });
  }

  /* --------------------------------------------------------------------- */
  /* Metering and estimates                                                */
  /* --------------------------------------------------------------------- */

  /** Write meter readings from what is actually stored, not from a guess. */
  async recordMeterReadings({ serviceId, transferGb = 0 } = {}) {
    const service = this.store.getService(serviceId);
    const projectId = service ? this.projectIdFor(serviceId) : null;
    return this.authorizedStep('cloud.manage', projectId, async (decision) => {
      if (!service) throw new CloudContractError('service_not_found', `Service ${serviceId} does not exist.`);
      const usage = this.usage(serviceId);
      const at = this.now();
      const readings = [
        this.store.addMeter({
          serviceId,
          metric: 'storage_gb_allocated',
          value: usage.allocatedStorageGb,
          unit: 'GB',
          at,
        }).reading,
        this.store.addMeter({
          serviceId,
          metric: 'storage_gb_stored',
          value: Math.round((usage.storedBytes / 1e9) * 1000) / 1000,
          unit: 'GB',
          at,
        }).reading,
      ];
      if (Number(transferGb) > 0) {
        readings.push(this.store.addMeter({
          serviceId,
          metric: 'transfer_gb_measured',
          value: Math.round(Number(transferGb) * 1000) / 1000,
          unit: 'GB',
          at,
        }).reading);
      }
      await this.appendDecision(CLOUD_EVENT_TYPES.estimateIssued, projectId, {
        serviceId,
        metric: 'meter.reading',
        readings: readings.length,
      }, decision, { details: { serviceId, readings: readings.length } });
      return { readings, projectId };
    });
  }

  /**
   * A billing estimate. `charged` is false and there is no payment processor,
   * so this can only ever be a projection over the same unverified assumptions
   * the calculator uses.
   */
  async estimateInvoice({ serviceId }) {
    const service = this.store.getService(serviceId);
    const projectId = service ? this.projectIdFor(serviceId) : null;
    return this.authorizedStep('cloud.export', projectId, async (decision) => {
      if (!service) throw new CloudContractError('service_not_found', `Service ${serviceId} does not exist.`);
      const estimate = estimateOperatingCost({ slices: service.plan.slices });
      const usage = this.usage(serviceId);
      const receipt = {
        format: 'tgg-cloud-estimate',
        version: 1,
        id: makeId('estimate'),
        serviceId,
        slices: service.plan.slices,
        monthlyEstimateUsd: estimate.monthlyCostUsd,
        recommendedFloorUsd: estimate.recommendedFloorUsd,
        benchmarkUsd: estimate.benchmarkUsd,
        assumptions: estimate.assumptions,
        usage: {
          allocatedStorageGb: usage.allocatedStorageGb,
          storedBytes: usage.storedBytes,
          objectCount: usage.objectCount,
        },
        charged: false,
        estimated: true,
        verified: false,
        basis: estimate.basis,
        disclaimer: estimate.disclaimer,
        createdAt: toIso(this.now(), 'estimate.at'),
      };
      this.store.addReceipt(receipt);
      await this.appendDecision(CLOUD_EVENT_TYPES.estimateIssued, projectId, {
        serviceId,
        estimateId: receipt.id,
        monthlyEstimateUsd: receipt.monthlyEstimateUsd,
        charged: false,
      }, decision, { details: { serviceId, charged: false } });
      return { receipt, projectId };
    });
  }

  /* --------------------------------------------------------------------- */
  /* Reporting                                                             */
  /* --------------------------------------------------------------------- */

  async exportWorkspace() {
    return this.authorizedStep('cloud.export', null, async (decision) => {
      const exported = this.store.exportWorkspace();
      const exportHash = await sha256Hex(
        exported.services.map((service) => `${service.id}:${service.state}:${service.plan.slices}`).sort().join('\n'),
      );
      await this.appendDecision(CLOUD_EVENT_TYPES.workspaceExported, null, {
        serviceCount: exported.services.length,
        objectCount: exported.objects.length,
        backupCount: exported.backups.length,
        exportHash,
      }, decision, { details: { exportHash } });
      return { ...exported, exportHash };
    });
  }

  snapshot() {
    const { services: countedServices, ...counts } = this.store.snapshot();
    const services = countedServices.map((service) => ({
      ...service,
      providerConnected: Boolean(this.providers.get(service.providerId)),
    }));
    return {
      source: CLOUD_SOURCE,
      services,
      volumes: this.store.listVolumes(),
      backups: this.store.listBackups(),
      receipts: this.store.listReceipts(),
      counts: { ...counts, serviceCount: countedServices.length },
      providers: this.providers.list(),
      connectedProviders: this.providers.connectedIds(),
      engineeringProjects: this.registry.list(),
      auditCount: this.audit.list().length,
      eventCount: this.eventLog.query({ typePrefix: 'cloud.' }).length,
      storageError: this.store.loadError,
      auditError: this.auditError,
      registryError: this.registryError,
      owner: this.owner,
      purchasable: false,
      liveServices: countedServices.filter((service) => service.state === 'running' || service.state === 'verified').length,
    };
  }

  async verifyAudit() {
    return this.audit.verify();
  }
}

export { CLOUD_STORAGE_KEY };
