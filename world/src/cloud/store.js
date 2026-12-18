/**
 * Durable local TGG Cloud workspace.
 *
 * One JSON document holds services, volumes, objects, backups, meter readings
 * and billing estimates. Every mutation runs inside `transaction`, which
 * restores the previous state in memory if the storage write fails, so a reload
 * never sees a half-applied change.
 *
 * This is a single-writer browser workspace, not a database. There is no lock,
 * no replica and no concurrency guarantee; the store says so rather than
 * pretending otherwise.
 */
import {
  CLOUD_BACKUP_FORMAT,
  CLOUD_OBJECT_FORMAT,
  CLOUD_RECORD_VERSION,
  CLOUD_SERVICE_FORMAT,
  CLOUD_STORAGE_KEY,
  CLOUD_VOLUME_FORMAT,
  CLOUD_WORKSPACE_FORMAT,
  CLOUD_WORKSPACE_VERSION,
  CloudContractError,
  assertObjectContent,
  assertService,
  createObjectRecord,
  createVolumeRecord,
  normalizeObjectPath,
  objectKey,
} from './contracts.js';
import { clonePlain, isPlainObject, toIso } from '../engineering/contracts.js';

function emptyState() {
  return {
    format: CLOUD_WORKSPACE_FORMAT,
    version: CLOUD_WORKSPACE_VERSION,
    revision: 0,
    updatedAt: null,
    services: [],
    volumes: [],
    objects: [],
    backups: [],
    meters: [],
    receipts: [],
  };
}

const ARRAY_FIELDS = ['services', 'volumes', 'objects', 'backups', 'meters', 'receipts'];

/** Byte size of the stored representation, so a base64 payload is not counted as text. */
export function storedBytes(content, encoding = 'utf8') {
  const text = String(content ?? '');
  if (encoding !== 'base64') return new TextEncoder().encode(text).length;
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((text.length * 3) / 4) - padding);
}

export class CloudStore {
  constructor({ storage = null, key = CLOUD_STORAGE_KEY, now = Date.now } = {}) {
    this.storage = storage;
    this.key = key;
    this.now = now;
    this.state = emptyState();
    this.loadError = null;
    this.load();
  }

  load() {
    this.state = emptyState();
    this.loadError = null;
    if (!this.storage) {
      this.loadError = { code: 'cloud_storage_unavailable', message: 'TGG Cloud storage is unavailable.' };
      return this.state;
    }
    let raw;
    try {
      raw = this.storage.getItem(this.key);
    } catch (error) {
      this.loadError = { code: 'cloud_storage_unavailable', message: error.message };
      return this.state;
    }
    if (!raw) return this.state;

    try {
      const document = JSON.parse(raw);
      if (document?.format !== CLOUD_WORKSPACE_FORMAT) {
        throw new CloudContractError('invalid_cloud_workspace', 'Stored TGG Cloud workspace has an unknown format.');
      }
      if (Number(document.version) > CLOUD_WORKSPACE_VERSION) {
        throw new CloudContractError(
          'unsupported_cloud_workspace',
          `Stored TGG Cloud version ${document.version} is newer than ${CLOUD_WORKSPACE_VERSION}.`,
        );
      }
      for (const field of ARRAY_FIELDS) {
        if (!Array.isArray(document[field])) {
          throw new CloudContractError('invalid_cloud_workspace', `Stored TGG Cloud workspace has no ${field} array.`);
        }
      }
      document.services.forEach((service) => assertService(service));
      document.volumes.forEach((volume) => {
        if (!isPlainObject(volume) || volume.format !== CLOUD_VOLUME_FORMAT) {
          throw new CloudContractError('invalid_cloud_workspace', 'A stored volume record is malformed.');
        }
      });
      document.objects.forEach((object) => {
        if (!isPlainObject(object) || object.format !== CLOUD_OBJECT_FORMAT) {
          throw new CloudContractError('invalid_cloud_workspace', 'A stored object record is malformed.');
        }
      });
      document.backups.forEach((backup) => {
        if (!isPlainObject(backup) || backup.format !== CLOUD_BACKUP_FORMAT || !Array.isArray(backup.entries)) {
          throw new CloudContractError('invalid_cloud_workspace', 'A stored backup record is malformed.');
        }
      });

      this.state = {
        format: CLOUD_WORKSPACE_FORMAT,
        version: CLOUD_WORKSPACE_VERSION,
        revision: Number.isInteger(document.revision) ? document.revision : 0,
        updatedAt: document.updatedAt ?? null,
        services: clonePlain(document.services),
        volumes: clonePlain(document.volumes),
        objects: clonePlain(document.objects),
        backups: clonePlain(document.backups),
        meters: clonePlain(document.meters),
        receipts: clonePlain(document.receipts),
      };
    } catch (error) {
      this.loadError = {
        code: error.code || 'invalid_cloud_workspace',
        message: error.message,
      };
      this.state = emptyState();
    }
    return this.state;
  }

  assertUsable() {
    if (this.loadError) throw new CloudContractError(this.loadError.code, this.loadError.message);
  }

  persist() {
    if (!this.storage) {
      throw new CloudContractError('cloud_storage_unavailable', 'TGG Cloud storage is unavailable.');
    }
    if (this.loadError) throw new CloudContractError(this.loadError.code, this.loadError.message);
    const document = {
      format: CLOUD_WORKSPACE_FORMAT,
      version: CLOUD_WORKSPACE_VERSION,
      revision: this.state.revision,
      updatedAt: new Date(this.now()).toISOString(),
      services: this.state.services,
      volumes: this.state.volumes,
      objects: this.state.objects,
      backups: this.state.backups,
      meters: this.state.meters,
      receipts: this.state.receipts,
    };
    try {
      this.storage.setItem(this.key, JSON.stringify(document));
      this.state.updatedAt = document.updatedAt;
    } catch (error) {
      // Quota exhaustion is the common local failure; name it rather than
      // letting a generic storage error imply the write worked.
      const code = /quota|exceeded/i.test(error.message) ? 'cloud_storage_full' : 'cloud_storage_failed';
      throw new CloudContractError(code, error.message);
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

  /* --------------------------------------------------------------------- */
  /* Services                                                              */
  /* --------------------------------------------------------------------- */

  listServices() {
    return clonePlain(this.state.services);
  }

  getService(serviceId) {
    const service = this.state.services.find((item) => item.id === serviceId);
    return service ? clonePlain(service) : null;
  }

  insertService(service) {
    assertService(service);
    if (this.getService(service.id)) {
      throw new CloudContractError('service_exists', `Service ${service.id} already exists.`);
    }
    this.transaction(() => {
      this.state.services.push(clonePlain(service));
    });
    return this.getService(service.id);
  }

  recordServiceState(serviceId, { to, evidence = null, at = null, note = null }) {
    const timestamp = toIso(at || this.now(), 'service.at');
    const service = this.state.services.find((item) => item.id === serviceId);
    if (!service) throw new CloudContractError('service_not_found', `Service ${serviceId} does not exist.`);
    this.transaction(() => {
      const index = this.state.services.findIndex((item) => item.id === serviceId);
      const current = this.state.services[index];
      this.state.services[index] = {
        ...current,
        state: to,
        simulated: current.providerId === 'local-demo' && to !== 'provisioned' && to !== 'running' && to !== 'verified',
        nodeId: evidence?.nodeId ?? current.nodeId,
        history: [
          ...current.history,
          { state: to, at: timestamp, evidence: evidence ? clonePlain(evidence) : null, note: note || null },
        ],
        updatedAt: timestamp,
      };
    });
    return this.getService(serviceId);
  }

  /* --------------------------------------------------------------------- */
  /* Volumes and objects                                                   */
  /* --------------------------------------------------------------------- */

  createVolume({ serviceId, name, at = null }) {
    if (!this.getService(serviceId)) {
      throw new CloudContractError('service_not_found', `Service ${serviceId} does not exist.`);
    }
    const volume = createVolumeRecord({ serviceId, name, at: at || this.now() });
    this.transaction(() => {
      this.state.volumes.push(volume);
    });
    return clonePlain(volume);
  }

  listVolumes(serviceId = null) {
    const volumes = serviceId
      ? this.state.volumes.filter((volume) => volume.serviceId === serviceId)
      : this.state.volumes;
    return clonePlain(volumes);
  }

  getVolume(volumeId) {
    const volume = this.state.volumes.find((item) => item.id === volumeId);
    return volume ? clonePlain(volume) : null;
  }

  listObjects(volumeId = null) {
    const objects = volumeId
      ? this.state.objects.filter((object) => object.volumeId === volumeId)
      : this.state.objects;
    return clonePlain(objects);
  }

  getObject(volumeId, path) {
    const normalized = normalizeObjectPath(path);
    const object = this.state.objects.find((item) => objectKey(item.volumeId, item.path) === objectKey(volumeId, normalized));
    return object ? clonePlain(object) : null;
  }

  putObject({ volumeId, path, content, encoding = 'utf8', sha256, bytes = null, at = null }) {
    if (!this.getVolume(volumeId)) {
      throw new CloudContractError('volume_not_found', `Volume ${volumeId} does not exist.`);
    }
    const body = assertObjectContent(content);
    const record = createObjectRecord({
      volumeId,
      path,
      encoding,
      sha256,
      content: body,
      bytes: bytes == null ? storedBytes(body, encoding) : bytes,
      at: at || this.now(),
    });
    const existing = this.state.objects.find(
      (item) => objectKey(item.volumeId, item.path) === objectKey(volumeId, record.path),
    );
    this.transaction(() => {
      if (existing) {
        const index = this.state.objects.findIndex(
          (item) => objectKey(item.volumeId, item.path) === objectKey(volumeId, record.path),
        );
        this.state.objects[index] = { ...record, id: existing.id, createdAt: existing.createdAt, updatedAt: record.updatedAt };
      } else {
        this.state.objects.push(record);
      }
    });
    return { object: this.getObject(volumeId, record.path), replaced: Boolean(existing) };
  }

  deleteObject(volumeId, path) {
    const normalized = normalizeObjectPath(path);
    const index = this.state.objects.findIndex(
      (item) => objectKey(item.volumeId, item.path) === objectKey(volumeId, normalized),
    );
    if (index === -1) return { deleted: false };
    this.transaction(() => {
      this.state.objects.splice(index, 1);
    });
    return { deleted: true };
  }

  usage(volumeId = null) {
    const objects = volumeId
      ? this.state.objects.filter((object) => object.volumeId === volumeId)
      : this.state.objects;
    return {
      objectCount: objects.length,
      byteCount: objects.reduce((total, object) => total + Number(object.bytes || 0), 0),
    };
  }

  /* --------------------------------------------------------------------- */
  /* Backups                                                               */
  /* --------------------------------------------------------------------- */

  addBackup(backup) {
    if (this.state.backups.some((item) => item.id === backup.id)) {
      throw new CloudContractError('backup_exists', `Backup ${backup.id} already exists.`);
    }
    this.transaction(() => {
      this.state.backups.push(clonePlain(backup));
    });
    return clonePlain(backup);
  }

  listBackups({ volumeId = null, serviceId = null } = {}) {
    return clonePlain(this.state.backups.filter((backup) => (
      (!volumeId || backup.volumeId === volumeId) && (!serviceId || backup.serviceId === serviceId)
    )));
  }

  getBackup(backupId) {
    const backup = this.state.backups.find((item) => item.id === backupId);
    return backup ? clonePlain(backup) : null;
  }

  markBackupVerified(backupId, at = null) {
    const timestamp = toIso(at || this.now(), 'backup.verifiedAt');
    const backup = this.state.backups.find((item) => item.id === backupId);
    if (!backup) throw new CloudContractError('backup_not_found', `Backup ${backupId} does not exist.`);
    this.transaction(() => {
      const index = this.state.backups.findIndex((item) => item.id === backupId);
      this.state.backups[index] = { ...this.state.backups[index], verifiedAt: timestamp };
    });
    return this.getBackup(backupId);
  }

  /** Remove backups whose retention window ended. Returns the removed ids. */
  pruneBackups(at = null) {
    const now = Date.parse(toIso(at || this.now(), 'prune.at'));
    const expired = this.state.backups
      .filter((backup) => Date.parse(backup.expireAt) <= now)
      .map((backup) => backup.id);
    if (!expired.length) return [];
    this.transaction(() => {
      this.state.backups = this.state.backups.filter((backup) => !expired.includes(backup.id));
    });
    return expired;
  }

  /* --------------------------------------------------------------------- */
  /* Metering and estimates                                                */
  /* --------------------------------------------------------------------- */

  addMeter({ serviceId, metric, value, unit = null, at = null }) {
    if (!this.getService(serviceId)) {
      throw new CloudContractError('service_not_found', `Service ${serviceId} does not exist.`);
    }
    const reading = {
      id: `${serviceId}:${metric}:${Date.parse(toIso(at || this.now(), 'meter.at'))}`,
      serviceId,
      metric: String(metric),
      value: Number(value),
      unit: unit ? String(unit) : null,
      at: toIso(at || this.now(), 'meter.at'),
    };
    if (!Number.isFinite(reading.value)) {
      throw new CloudContractError('invalid_meter', 'meter.value must be a finite number.');
    }
    const existing = this.state.meters.find((item) => item.id === reading.id);
    if (existing) return { reading: clonePlain(existing), duplicate: true };
    this.transaction(() => {
      this.state.meters.push(reading);
    });
    return { reading: clonePlain(reading), duplicate: false };
  }

  listMeters({ serviceId = null, metric = null } = {}) {
    return clonePlain(this.state.meters.filter((reading) => (
      (!serviceId || reading.serviceId === serviceId) && (!metric || reading.metric === metric)
    )));
  }

  addReceipt(receipt) {
    this.transaction(() => {
      this.state.receipts.push(clonePlain(receipt));
    });
    return clonePlain(receipt);
  }

  listReceipts(serviceId = null) {
    return clonePlain(this.state.receipts.filter((receipt) => !serviceId || receipt.serviceId === serviceId));
  }

  /* --------------------------------------------------------------------- */
  /* Reporting                                                             */
  /* --------------------------------------------------------------------- */

  exportWorkspace() {
    return {
      format: 'tgg-cloud-export',
      version: CLOUD_RECORD_VERSION,
      exportedAt: new Date(this.now()).toISOString(),
      revision: this.state.revision,
      services: clonePlain(this.state.services),
      volumes: clonePlain(this.state.volumes),
      objects: clonePlain(this.state.objects),
      backups: clonePlain(this.state.backups),
      meters: clonePlain(this.state.meters),
      receipts: clonePlain(this.state.receipts),
    };
  }

  snapshot() {
    return {
      format: CLOUD_WORKSPACE_FORMAT,
      version: CLOUD_WORKSPACE_VERSION,
      revision: this.state.revision,
      updatedAt: this.state.updatedAt,
      serviceCount: this.state.services.length,
      volumeCount: this.state.volumes.length,
      objectCount: this.state.objects.length,
      backupCount: this.state.backups.length,
      meterCount: this.state.meters.length,
      receiptCount: this.state.receipts.length,
      loadError: this.loadError,
      services: clonePlain(
        this.state.services.map((service) => ({
          id: service.id,
          name: service.name,
          productId: service.productId,
          state: service.state,
          slices: service.plan.slices,
          providerId: service.providerId,
        })),
      ),
    };
  }
}

export { CLOUD_SERVICE_FORMAT };
