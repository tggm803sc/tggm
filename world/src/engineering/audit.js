/**
 * Append-only Engineering audit log.
 *
 * Hash chaining detects changes to this local log. It does not authenticate
 * the actor, prove who wrote a record, or protect against an attacker who can
 * rewrite the storage and all hashes. Those are explicitly out of scope.
 */
import {
  ENGINEERING_AUDIT_FORMAT,
  ENGINEERING_AUDIT_KEY,
  ENGINEERING_AUDIT_VERSION,
  ENGINEERING_GENESIS_HASH,
  EngineeringContractError,
  clonePlain,
  isPlainObject,
  optionalString,
  requiredString,
  sha256Hex,
  stableStringify,
  toIso,
} from './contracts.js';

function normalizeActor(input) {
  const actor = input == null ? { kind: 'system', id: 'local-owner', name: 'Local owner' } : input;
  if (!isPlainObject(actor)) throw new EngineeringContractError('invalid_actor', 'actor must be an object.');
  return {
    kind: requiredString(actor.kind || 'system', 'actor.kind'),
    id: requiredString(actor.id, 'actor.id'),
    name: optionalString(actor.name) || actor.id,
  };
}

export async function createAuditRecord({
  sequence,
  at = null,
  actor = null,
  projectId = null,
  action,
  outcome = 'success',
  eventId = null,
  details = {},
  previousHash = ENGINEERING_GENESIS_HASH,
}) {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new EngineeringContractError('invalid_sequence', 'Audit sequence must be a positive integer.');
  }
  if (!isPlainObject(details)) throw new EngineeringContractError('invalid_details', 'Audit details must be an object.');
  const record = {
    format: ENGINEERING_AUDIT_FORMAT,
    version: ENGINEERING_AUDIT_VERSION,
    sequence,
    at: toIso(at || Date.now(), 'at'),
    actor: normalizeActor(actor),
    projectId: optionalString(projectId),
    action: requiredString(action, 'action'),
    outcome: requiredString(outcome, 'outcome'),
    eventId: optionalString(eventId),
    details: clonePlain(details),
    previousHash: requiredString(previousHash, 'previousHash'),
  };
  record.hash = await sha256Hex(stableStringify(record));
  return record;
}

export class EngineeringAuditLog {
  constructor({
    storage = null,
    key = ENGINEERING_AUDIT_KEY,
    now = Date.now,
  } = {}) {
    this.storage = storage;
    this.key = key;
    this.now = now;
    this.records = [];
    this.loadError = null;
    this.load();
  }

  load() {
    this.records = [];
    this.loadError = null;
    if (!this.storage) return this.records;
    let raw;
    try {
      raw = this.storage.getItem(this.key);
    } catch (error) {
      this.loadError = { code: 'storage_unavailable', message: error.message };
      return this.records;
    }
    if (!raw) return this.records;
    try {
      const document = JSON.parse(raw);
      if (document?.format !== ENGINEERING_AUDIT_FORMAT) {
        throw new EngineeringContractError('invalid_audit_log', 'Stored audit log has an unknown format.');
      }
      if (Number(document.version) > ENGINEERING_AUDIT_VERSION) {
        throw new EngineeringContractError(
          'unsupported_audit_version',
          `Stored audit version ${document.version} is newer than ${ENGINEERING_AUDIT_VERSION}.`,
        );
      }
      if (!Array.isArray(document.records)) throw new EngineeringContractError('invalid_audit_log', 'Stored audit log has no records.');
      this.records = document.records.map((record) => {
        if (!isPlainObject(record)) throw new EngineeringContractError('invalid_audit_record', 'Audit record must be an object.');
        if (record.format !== ENGINEERING_AUDIT_FORMAT) throw new EngineeringContractError('invalid_audit_record', 'Audit record has an unknown format.');
        if (Number(record.version) > ENGINEERING_AUDIT_VERSION) throw new EngineeringContractError('unsupported_audit_version', 'Audit record version is unsupported.');
        return record;
      });
    } catch (error) {
      this.loadError = { code: error.code || 'invalid_audit_log', message: error.message };
      this.records = [];
    }
    return this.records;
  }

  async persist() {
    if (!this.storage) return;
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    const document = {
      format: ENGINEERING_AUDIT_FORMAT,
      version: ENGINEERING_AUDIT_VERSION,
      updatedAt: new Date(this.now()).toISOString(),
      records: this.records,
    };
    try {
      this.storage.setItem(this.key, JSON.stringify(document));
    } catch (error) {
      throw new EngineeringContractError('audit_storage_failed', error.message);
    }
  }

  last() {
    return this.records.length ? this.records[this.records.length - 1] : null;
  }

  async append({
    action,
    actor = null,
    projectId = null,
    outcome = 'success',
    eventId = null,
    details = {},
    at = null,
  } = {}) {
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    const last = this.last();
    const record = await createAuditRecord({
      sequence: (last?.sequence || 0) + 1,
      at: at || this.now(),
      actor,
      projectId,
      action,
      outcome,
      eventId,
      details,
      previousHash: last?.hash || ENGINEERING_GENESIS_HASH,
    });
    this.records.push(record);
    try {
      await this.persist();
    } catch (error) {
      this.records.pop();
      throw error;
    }
    return clonePlain(record);
  }

  list({ projectId = null, limit = null } = {}) {
    let records = this.records;
    if (projectId) records = records.filter((record) => record.projectId === projectId);
    if (limit != null) records = records.slice(-Math.max(0, Number(limit)));
    return records.map((record) => clonePlain(record));
  }

  async verify() {
    const errors = [];
    if (this.loadError) {
      return {
        ok: false,
        errors: [this.loadError.message],
        records: this.records.length,
        headHash: this.last()?.hash || ENGINEERING_GENESIS_HASH,
      };
    }
    let previousHash = ENGINEERING_GENESIS_HASH;
    let expectedSequence = 1;
    for (const record of this.records) {
      if (record.sequence !== expectedSequence) {
        errors.push(`Record ${record.sequence}: expected sequence ${expectedSequence}.`);
      }
      if (record.previousHash !== previousHash) {
        errors.push(`Record ${record.sequence}: previousHash does not match the preceding record.`);
      }
      const unsigned = { ...record };
      delete unsigned.hash;
      const expectedHash = await sha256Hex(stableStringify(unsigned));
      if (record.hash !== expectedHash) {
        errors.push(`Record ${record.sequence}: hash does not match its content.`);
      }
      previousHash = record.hash;
      expectedSequence += 1;
    }
    return {
      ok: errors.length === 0,
      errors,
      records: this.records.length,
      headHash: previousHash,
    };
  }

  export() {
    return JSON.stringify({
      format: ENGINEERING_AUDIT_FORMAT,
      version: ENGINEERING_AUDIT_VERSION,
      exportedAt: new Date(this.now()).toISOString(),
      records: this.list(),
    }, null, 2);
  }
}
