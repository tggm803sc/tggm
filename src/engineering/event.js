/**
 * Durable Engineering event contract and local event log.
 *
 * The log is append-only at the public API. Storage is injectable so the same
 * contract can run in a browser (localStorage) or in a Node contract test.
 */
import {
  ENGINEERING_ACTOR_KINDS,
  ENGINEERING_EVENT_FORMAT,
  ENGINEERING_EVENT_LOG_FORMAT,
  ENGINEERING_EVENT_LOG_KEY,
  ENGINEERING_EVENT_LOG_VERSION,
  ENGINEERING_EVENT_VERSION,
  ENGINEERING_SEVERITIES,
  EngineeringContractError,
  clonePlain,
  isNamespace,
  isPlainObject,
  makeId,
  optionalString,
  requiredString,
  toIso,
} from './contracts.js';

const TYPE_PATTERN = /^(engineering|pulse|quality|sentinel|automerge)\.[a-z0-9]+(?:[.-][a-z0-9-]+)*$/;

function normalizeActor(input) {
  const actor = input == null ? { kind: 'system', id: 'local-owner', name: 'Local owner' } : input;
  if (!isPlainObject(actor)) throw new EngineeringContractError('invalid_actor', 'actor must be an object.');
  const kind = requiredString(actor.kind || 'system', 'actor.kind');
  if (!ENGINEERING_ACTOR_KINDS.includes(kind)) {
    throw new EngineeringContractError('invalid_actor', `Unknown actor kind: ${kind}.`);
  }
  return {
    kind,
    id: requiredString(actor.id, 'actor.id'),
    name: optionalString(actor.name) || actor.id,
  };
}

function normalizeSource(input) {
  if (!isPlainObject(input)) throw new EngineeringContractError('invalid_source', 'source must be an object.');
  const product = requiredString(input.product, 'source.product');
  if (!isNamespace(product)) throw new EngineeringContractError('invalid_source', 'source.product must be an Engineering namespace.');
  return {
    system: requiredString(input.system, 'source.system'),
    product,
    version: optionalString(input.version) || '0.1.0',
  };
}

function normalizeProvenance(input, source, recordedAt) {
  const provenance = input == null ? {} : input;
  if (!isPlainObject(provenance)) throw new EngineeringContractError('invalid_provenance', 'provenance must be an object.');
  return {
    adapter: optionalString(provenance.adapter) || source.system,
    sourceEventId: optionalString(provenance.sourceEventId),
    ingestedAt: toIso(provenance.ingestedAt || recordedAt, 'provenance.ingestedAt'),
    transport: optionalString(provenance.transport) || 'local',
  };
}

export function createEngineeringEvent({
  id = null,
  type,
  occurredAt = null,
  recordedAt = null,
  projectId,
  actor = null,
  source,
  severity = 'info',
  correlationId = null,
  causationId = null,
  payload = {},
  provenance = null,
} = {}) {
  const eventType = requiredString(type, 'type');
  if (!TYPE_PATTERN.test(eventType)) {
    throw new EngineeringContractError('invalid_type', `Event type is not namespaced correctly: ${eventType}.`);
  }
  if (!isPlainObject(payload)) throw new EngineeringContractError('invalid_payload', 'payload must be an object.');
  if (!ENGINEERING_SEVERITIES.includes(severity)) {
    throw new EngineeringContractError('invalid_severity', `Unknown Engineering severity: ${severity}.`);
  }

  const normalizedSource = normalizeSource(source);
  const eventId = id ? requiredString(id, 'id') : makeId('event');
  const occurred = toIso(occurredAt || Date.now(), 'occurredAt');
  const recorded = toIso(recordedAt || Date.now(), 'recordedAt');

  return {
    format: ENGINEERING_EVENT_FORMAT,
    version: ENGINEERING_EVENT_VERSION,
    id: eventId,
    type: eventType,
    occurredAt: occurred,
    recordedAt: recorded,
    projectId: requiredString(projectId, 'projectId'),
    actor: normalizeActor(actor),
    source: normalizedSource,
    severity,
    correlationId: optionalString(correlationId) || eventId,
    causationId: optionalString(causationId),
    payload: clonePlain(payload),
    provenance: normalizeProvenance(provenance, normalizedSource, recorded),
  };
}

export function validateEngineeringEvent(event, { supportedVersion = ENGINEERING_EVENT_VERSION } = {}) {
  const issues = [];
  const add = (message) => issues.push(message);
  if (!isPlainObject(event)) return { ok: false, code: 'invalid_event', issues: ['Event must be an object.'] };

  if (event.format !== ENGINEERING_EVENT_FORMAT) add(`format must be ${ENGINEERING_EVENT_FORMAT}.`);
  if (Number(event.version) > supportedVersion) {
    add(`Unsupported event version ${event.version}; this build supports ${supportedVersion}.`);
    return { ok: false, code: 'unsupported_version', issues };
  }
  if (Number(event.version) !== ENGINEERING_EVENT_VERSION) add(`version must be ${ENGINEERING_EVENT_VERSION}.`);
  if (typeof event.id !== 'string' || !event.id.trim()) add('id is required.');
  if (typeof event.type !== 'string' || !TYPE_PATTERN.test(event.type)) add('type must be namespaced and non-empty.');
  if (!isPlainObject(event.actor)) {
    add('actor is required.');
  } else {
    if (!ENGINEERING_ACTOR_KINDS.includes(event.actor.kind)) add('actor.kind is unknown.');
    if (typeof event.actor.id !== 'string' || !event.actor.id.trim()) add('actor.id is required.');
  }
  if (!isPlainObject(event.source)) {
    add('source is required.');
  } else {
    if (typeof event.source.system !== 'string' || !event.source.system.trim()) add('source.system is required.');
    if (!isNamespace(event.source.product)) add('source.product is unknown.');
    if (typeof event.source.version !== 'string' || !event.source.version.trim()) add('source.version is required.');
  }
  if (!ENGINEERING_SEVERITIES.includes(event.severity)) add('severity is unknown.');
  if (!isPlainObject(event.payload)) add('payload must be an object.');
  if (!isPlainObject(event.provenance)) {
    add('provenance is required.');
  } else {
    if (typeof event.provenance.adapter !== 'string' || !event.provenance.adapter.trim()) add('provenance.adapter is required.');
    if (typeof event.provenance.transport !== 'string' || !event.provenance.transport.trim()) add('provenance.transport is required.');
    if (!isIsoDate(event.provenance.ingestedAt)) add('provenance.ingestedAt must be an ISO date.');
  }
  if (typeof event.projectId !== 'string' || !event.projectId.trim()) add('projectId is required.');
  if (!isIsoDate(event.occurredAt)) add('occurredAt must be an ISO date.');
  if (!isIsoDate(event.recordedAt)) add('recordedAt must be an ISO date.');
  if (event.correlationId != null && typeof event.correlationId !== 'string') add('correlationId must be a string or null.');
  if (event.causationId != null && typeof event.causationId !== 'string') add('causationId must be a string or null.');

  return {
    ok: issues.length === 0,
    code: issues.length === 0 ? null : 'invalid_event',
    issues,
  };
}

export function assertEngineeringEvent(event) {
  const result = validateEngineeringEvent(event);
  if (!result.ok) {
    throw new EngineeringContractError(result.code || 'invalid_event', result.issues.join(' '), result.issues);
  }
  return event;
}

export function isSupportedEventVersion(version) {
  return Number(version) === ENGINEERING_EVENT_VERSION;
}

export function engineeringEventIdempotencyKey(event) {
  return requiredString(event?.id, 'event.id');
}

function dateMs(value) {
  return Date.parse(value);
}

export class EngineeringEventLog {
  constructor({
    storage = null,
    key = ENGINEERING_EVENT_LOG_KEY,
    now = Date.now,
    maxEvents = 10000,
  } = {}) {
    this.storage = storage;
    this.key = key;
    this.now = now;
    this.maxEvents = maxEvents;
    this.events = [];
    this.loadError = null;
    this.load();
  }

  load() {
    this.events = [];
    this.loadError = null;
    if (!this.storage) return this.events;
    let raw;
    try {
      raw = this.storage.getItem(this.key);
    } catch (error) {
      this.loadError = { code: 'storage_unavailable', message: error.message };
      return this.events;
    }
    if (!raw) return this.events;
    try {
      const document = JSON.parse(raw);
      if (document?.format !== ENGINEERING_EVENT_LOG_FORMAT) {
        throw new EngineeringContractError('invalid_event_log', 'Stored event log has an unknown format.');
      }
      if (Number(document.version) > ENGINEERING_EVENT_LOG_VERSION) {
        throw new EngineeringContractError(
          'unsupported_event_log_version',
          `Stored event log version ${document.version} is newer than ${ENGINEERING_EVENT_LOG_VERSION}.`,
        );
      }
      if (!Array.isArray(document.events)) throw new EngineeringContractError('invalid_event_log', 'Stored event log has no events array.');
      this.events = document.events.map((event) => assertEngineeringEvent(event));
    } catch (error) {
      this.loadError = {
        code: error.code || 'invalid_event_log',
        message: error.message,
      };
      this.events = [];
    }
    return this.events;
  }

  persist() {
    if (!this.storage) return;
    if (this.loadError) {
      throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    }
    const document = {
      format: ENGINEERING_EVENT_LOG_FORMAT,
      version: ENGINEERING_EVENT_LOG_VERSION,
      updatedAt: new Date(this.now()).toISOString(),
      events: this.events,
    };
    try {
      this.storage.setItem(this.key, JSON.stringify(document));
    } catch (error) {
      throw new EngineeringContractError('event_storage_failed', error.message);
    }
  }

  ingest(event) {
    assertEngineeringEvent(event);
    if (this.loadError) throw new EngineeringContractError(this.loadError.code, this.loadError.message);
    const existing = this.events.find((item) => item.id === event.id);
    if (existing) return { ok: true, duplicate: true, event: clonePlain(existing) };
    if (this.events.length >= this.maxEvents) {
      throw new EngineeringContractError('event_capacity', `The event log is capped at ${this.maxEvents} records.`);
    }
    const stored = clonePlain(event);
    this.events.push(stored);
    try {
      this.persist();
    } catch (error) {
      this.events.pop();
      throw error;
    }
    return { ok: true, duplicate: false, event: clonePlain(stored) };
  }

  get(id) {
    const event = this.events.find((item) => item.id === id);
    return event ? clonePlain(event) : null;
  }

  query({
    projectId = null,
    source = null,
    type = null,
    typePrefix = null,
    severity = null,
    since = null,
    until = null,
    limit = null,
    order = 'desc',
  } = {}) {
    const sinceMs = since == null ? null : dateMs(since);
    const untilMs = until == null ? null : dateMs(until);
    if (since != null && Number.isNaN(sinceMs)) throw new EngineeringContractError('invalid_time_filter', 'since must be an ISO date.');
    if (until != null && Number.isNaN(untilMs)) throw new EngineeringContractError('invalid_time_filter', 'until must be an ISO date.');
    const sourceValue = typeof source === 'string' ? source : source?.system || source?.product || null;
    const matches = this.events.filter((event) => {
      if (projectId && event.projectId !== projectId) return false;
      if (sourceValue && event.source.system !== sourceValue && event.source.product !== sourceValue) return false;
      if (type && event.type !== type) return false;
      if (typePrefix && !event.type.startsWith(typePrefix)) return false;
      if (severity && event.severity !== severity) return false;
      const occurred = dateMs(event.occurredAt);
      if (sinceMs != null && occurred < sinceMs) return false;
      if (untilMs != null && occurred > untilMs) return false;
      return true;
    });
    matches.sort((a, b) => {
      const delta = dateMs(a.occurredAt) - dateMs(b.occurredAt)
        || dateMs(a.recordedAt) - dateMs(b.recordedAt)
        || a.id.localeCompare(b.id);
      return order === 'asc' ? delta : -delta;
    });
    const capped = limit == null ? matches : matches.slice(0, Math.max(0, Number(limit)));
    return capped.map((event) => clonePlain(event));
  }

  replay(filters = {}) {
    return this.query({ ...filters, order: 'asc' });
  }

  export(filters = {}) {
    const events = this.query({ ...filters, order: 'asc' });
    return JSON.stringify({
      format: ENGINEERING_EVENT_FORMAT,
      version: ENGINEERING_EVENT_VERSION,
      exportedAt: new Date(this.now()).toISOString(),
      count: events.length,
      events,
    }, null, 2);
  }

  size() {
    return this.events.length;
  }
}

function isIsoDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}
