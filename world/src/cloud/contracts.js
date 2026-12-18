/**
 * TGG Cloud contracts.
 *
 * TGG Cloud is its own Engineering product with its own storage key and
 * namespace. It imports no TGG World, Graphics Studio, Forge, VenueOS or
 * ProjectForge state, and it reuses the shared Engineering audit, event,
 * permission and project layers rather than growing a second copy.
 *
 * Capability honesty is a contract here, not a comment:
 *
 *   designed → simulated → locally tested → provider connected → provisioned
 *            → running → verified
 *
 * A transition may not skip a step. The last two states require evidence a real
 * provider produced — an observed probe with a provider identity — so a
 * simulated service can never be reported as running. That is the whole point
 * of the ladder: "we designed it" and "it is running" must never collapse into
 * the same word.
 */
import {
  EngineeringContractError,
  clonePlain,
  isPlainObject,
  makeId,
  optionalString,
  requiredString,
  toIso,
} from '../engineering/contracts.js';

export const CLOUD_WORKSPACE_FORMAT = 'tgg-cloud-workspace';
export const CLOUD_WORKSPACE_VERSION = 1;
export const CLOUD_STORAGE_KEY = 'tgg-cloud:v1';

export const CLOUD_SERVICE_FORMAT = 'tgg-cloud-service';
export const CLOUD_VOLUME_FORMAT = 'tgg-cloud-volume';
export const CLOUD_OBJECT_FORMAT = 'tgg-cloud-object';
export const CLOUD_BACKUP_FORMAT = 'tgg-cloud-backup';
export const CLOUD_RECEIPT_FORMAT = 'tgg-cloud-estimate';
export const CLOUD_RECORD_VERSION = 1;

export const CLOUD_SOURCE = Object.freeze({
  system: 'tgg-cloud',
  product: 'engineering.cloud',
  version: '0.1.0',
});

export const CLOUD_ENVIRONMENT = Object.freeze({
  id: 'tgg-cloud-local',
  name: 'TGG Cloud local demonstration',
});

/** The provider that exists in this build: a local demonstration node. */
export const CLOUD_LOCAL_PROVIDER_ID = 'local-demo';

export const CLOUD_STATES = Object.freeze([
  'designed',
  'simulated',
  'locally_tested',
  'provider_connected',
  'provisioned',
  'running',
  'verified',
]);

export const CLOUD_STATE_ORDER = Object.freeze(
  Object.fromEntries(CLOUD_STATES.map((state, index) => [state, index])),
);

/** States that assert a real machine, and therefore require provider evidence. */
export const CLOUD_LIVE_STATES = Object.freeze(['running', 'verified']);

/** One promotion step at a time; nothing else is reachable. */
const PROMOTIONS = Object.freeze({
  designed: 'simulated',
  simulated: 'locally_tested',
  locally_tested: 'provider_connected',
  provider_connected: 'provisioned',
  provisioned: 'running',
  running: 'verified',
  verified: null,
});

export const CLOUD_EVENT_TYPES = Object.freeze({
  providerRegistered: 'cloud.provider.registered',
  serviceCreated: 'cloud.service.created',
  serviceTransitioned: 'cloud.service.transitioned',
  storageWritten: 'cloud.storage.written',
  objectDeleted: 'cloud.storage.deleted',
  backupCreated: 'cloud.backup.created',
  backupVerified: 'cloud.backup.verified',
  backupRestored: 'cloud.backup.restored',
  estimateIssued: 'cloud.billing.estimated',
  workspaceExported: 'cloud.workspace.exported',
});

export const CLOUD_SLICE_MIN = 1;
export const CLOUD_SLICE_MAX = 32;

export const CLOUD_OBJECT_ENCODINGS = Object.freeze(['utf8', 'base64']);
export const CLOUD_OBJECT_PATH_MAX = 400;
/** localStorage is the durable store in this build; stay well inside its budget. */
export const CLOUD_MAX_OBJECT_CHARS = 2000000;
export const CLOUD_MAX_RETENTION = 365;

export class CloudContractError extends EngineeringContractError {
  constructor(code, message, detail = null) {
    super(code, message, detail);
    this.name = 'CloudContractError';
  }
}

function slug(value) {
  const normalized = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return normalized || 'service';
}

/** Stable Engineering project identity for one TGG Cloud service. */
export function cloudProjectId(serviceId) {
  return `engineering-tgg-cloud-${slug(serviceId)}`;
}

export function isCloudState(value) {
  return CLOUD_STATES.includes(value);
}

export function stateIndex(value) {
  return isCloudState(value) ? CLOUD_STATE_ORDER[value] : -1;
}

/**
 * Decide one state move.
 *
 * `evidence` is what a provider actually reported. Promotion to `running` or
 * `verified` without an observed probe from a real provider is refused with
 * `capability_not_observed`, and a skipped step is refused with
 * `state_transition_skipped`.
 */
export function decideTransition(from, to, { evidence = null } = {}) {
  if (!isCloudState(from)) {
    throw new CloudContractError('invalid_state', `Unknown Cloud state: ${from}.`);
  }
  if (!isCloudState(to)) {
    throw new CloudContractError('invalid_state', `Unknown Cloud state: ${to}.`);
  }
  if (from === to) {
    return { ok: false, code: 'state_unchanged', from, to, kind: 'none', reason: `Service is already ${to}.` };
  }

  const direction = stateIndex(to) > stateIndex(from) ? 'promotion' : 'demotion';

  if (direction === 'promotion') {
    if (PROMOTIONS[from] !== to) {
      return {
        ok: false,
        code: 'state_transition_skipped',
        from,
        to,
        kind: direction,
        reason: `A service may only move one step at a time; ${from} can become ${PROMOTIONS[from] || 'nothing'}, not ${to}.`,
      };
    }
    if (CLOUD_LIVE_STATES.includes(to)) {
      const providerId = evidence?.providerId ? String(evidence.providerId) : null;
      if (!evidence || evidence.observed !== true) {
        return {
          ok: false,
          code: 'capability_not_observed',
          from,
          to,
          kind: direction,
          reason: `Moving to ${to} requires an observed provider check; no probe has reported this service ${to}.`,
        };
      }
      if (!providerId || providerId === CLOUD_LOCAL_PROVIDER_ID) {
        return {
          ok: false,
          code: 'capability_not_observed',
          from,
          to,
          kind: direction,
          reason: `The local demonstration provider has no compute node, so it cannot report a service ${to}.`,
        };
      }
    }
    return { ok: true, code: null, from, to, kind: direction, reason: `Promoted ${from} → ${to}.` };
  }

  // Demotion is how reality walks backwards (a stopped machine, a lost node).
  // It needs the same observed evidence, otherwise it is just relabelling.
  if (evidence?.observed !== true) {
    return {
      ok: false,
      code: 'capability_not_observed',
      from,
      to,
      kind: direction,
      reason: `Moving down to ${to} requires an observed check that the service is no longer ${from}.`,
    };
  }
  return { ok: true, code: null, from, to, kind: direction, reason: `Demoted ${from} → ${to}.` };
}

export function assertTransitionAllowed(from, to, options = {}) {
  const decision = decideTransition(from, to, options);
  if (!decision.ok) throw new CloudContractError(decision.code, decision.reason);
  return decision;
}

export function normalizePlan(slices) {
  // Strict on purpose: a caller that passes "4" has not decided what a slice
  // is, and silently coercing hides that. Callers coerce before they get here.
  if (typeof slices !== 'number' || !Number.isInteger(slices)) {
    throw new CloudContractError('invalid_slices', 'A storage plan needs a whole number of slices.');
  }
  const value = slices;
  if (value < CLOUD_SLICE_MIN || value > CLOUD_SLICE_MAX) {
    throw new CloudContractError(
      'invalid_slices',
      `Slices must be between ${CLOUD_SLICE_MIN} and ${CLOUD_SLICE_MAX}.`,
    );
  }
  return value;
}

/**
 * Object keys are relative, portable and cannot escape their volume. A key that
 * tries to climb out is refused rather than normalised.
 */
export function normalizeObjectPath(value) {
  const path = requiredString(value, 'object.path');
  if (path.length > CLOUD_OBJECT_PATH_MAX) {
    throw new CloudContractError('invalid_path', `object.path must be at most ${CLOUD_OBJECT_PATH_MAX} characters.`);
  }
  if (path.startsWith('/') || path.includes('\\')) {
    throw new CloudContractError('invalid_path', 'object.path must be a relative POSIX path.');
  }
  if (path.includes('\0')) {
    throw new CloudContractError('invalid_path', 'object.path cannot contain a null byte.');
  }
  const segments = path.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new CloudContractError('invalid_path', 'object.path cannot contain empty, "." or ".." segments.');
  }
  if (segments.some((segment) => !/^[A-Za-z0-9._@ -]+$/.test(segment))) {
    throw new CloudContractError(
      'invalid_path',
      'object.path segments may only use letters, digits, dot, dash, underscore, @ and spaces.',
    );
  }
  return path;
}

export function normalizeEncoding(value) {
  const encoding = value == null ? 'utf8' : String(value);
  if (!CLOUD_OBJECT_ENCODINGS.includes(encoding)) {
    throw new CloudContractError('invalid_encoding', `object.encoding must be one of ${CLOUD_OBJECT_ENCODINGS.join(', ')}.`);
  }
  return encoding;
}

export function assertObjectContent(value) {
  if (typeof value !== 'string') {
    throw new CloudContractError('invalid_content', 'object.content must be a string.');
  }
  if (value.length > CLOUD_MAX_OBJECT_CHARS) {
    throw new CloudContractError(
      'content_too_large',
      `object.content must be at most ${CLOUD_MAX_OBJECT_CHARS} characters in this local build.`,
    );
  }
  return value;
}

export function normalizeRetentionDays(value) {
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1 || days > CLOUD_MAX_RETENTION) {
    throw new CloudContractError(
      'invalid_retention',
      `retentionDays must be a whole number between 1 and ${CLOUD_MAX_RETENTION}.`,
    );
  }
  return days;
}

export function createServiceRecord({
  id = null,
  name,
  productId,
  slices,
  providerId = CLOUD_LOCAL_PROVIDER_ID,
  region = 'local',
  state = 'simulated',
  nodeId = null,
  detail = {},
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'service.at');
  if (!isCloudState(state)) throw new CloudContractError('invalid_state', `Unknown Cloud state: ${state}.`);
  if (state === 'running' || state === 'verified') {
    throw new CloudContractError(
      'capability_not_observed',
      'A service record cannot be created in a live state; a provider must report it there.',
    );
  }
  return {
    format: CLOUD_SERVICE_FORMAT,
    version: CLOUD_RECORD_VERSION,
    id: id ? requiredString(id, 'service.id') : makeId('service'),
    name: requiredString(name, 'service.name').slice(0, 120),
    productId: requiredString(productId, 'service.productId'),
    plan: { slices: normalizePlan(slices) },
    providerId: requiredString(providerId, 'service.providerId'),
    nodeId: optionalString(nodeId),
    region: optionalString(region) || 'local',
    state,
    simulated: providerId === CLOUD_LOCAL_PROVIDER_ID,
    detail: isPlainObject(detail) ? clonePlain(detail) : {},
    history: [{ state, at: timestamp, evidence: null }],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createVolumeRecord({ id = null, serviceId, name, at = null } = {}) {
  const timestamp = toIso(at || Date.now(), 'volume.at');
  return {
    format: CLOUD_VOLUME_FORMAT,
    version: CLOUD_RECORD_VERSION,
    id: id ? requiredString(id, 'volume.id') : makeId('volume'),
    serviceId: requiredString(serviceId, 'volume.serviceId'),
    name: requiredString(name, 'volume.name').slice(0, 120),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createObjectRecord({
  id = null,
  volumeId,
  path,
  encoding = 'utf8',
  sha256,
  bytes,
  content,
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'object.at');
  return {
    format: CLOUD_OBJECT_FORMAT,
    version: CLOUD_RECORD_VERSION,
    id: id ? requiredString(id, 'object.id') : makeId('object'),
    volumeId: requiredString(volumeId, 'object.volumeId'),
    path: normalizeObjectPath(path),
    encoding: normalizeEncoding(encoding),
    sha256: requiredString(sha256, 'object.sha256'),
    bytes: Number(bytes),
    content,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createBackupRecord({
  id = null,
  volumeId,
  serviceId,
  retentionDays = 30,
  entries = [],
  at = null,
} = {}) {
  const timestamp = toIso(at || Date.now(), 'backup.at');
  if (!Array.isArray(entries)) throw new CloudContractError('invalid_backup', 'backup.entries must be an array.');
  return {
    format: CLOUD_BACKUP_FORMAT,
    version: CLOUD_RECORD_VERSION,
    id: id ? requiredString(id, 'backup.id') : makeId('backup'),
    volumeId: requiredString(volumeId, 'backup.volumeId'),
    serviceId: requiredString(serviceId, 'backup.serviceId'),
    retentionDays: normalizeRetentionDays(retentionDays),
    entries: clonePlain(entries),
    objectCount: entries.length,
    byteCount: entries.reduce((total, entry) => total + Number(entry.bytes || 0), 0),
    createdAt: timestamp,
    /** Set only after every entry's digest is recomputed and matched. */
    verifiedAt: null,
    expireAt: new Date(Date.parse(timestamp) + normalizeRetentionDays(retentionDays) * 86400000).toISOString(),
  };
}

export function objectKey(volumeId, path) {
  return `${volumeId}:${path}`;
}

export function validateService(service) {
  const issues = [];
  if (!isPlainObject(service)) return { ok: false, issues: ['Service must be an object.'] };
  if (service.format !== CLOUD_SERVICE_FORMAT) issues.push('format is unknown.');
  if (Number(service.version) !== CLOUD_RECORD_VERSION) issues.push('version is unsupported.');
  if (typeof service.id !== 'string' || !service.id.trim()) issues.push('id is required.');
  if (typeof service.name !== 'string' || !service.name.trim()) issues.push('name is required.');
  if (!isCloudState(service.state)) issues.push('state is unknown.');
  if (service.plan && !Number.isInteger(service.plan.slices)) issues.push('plan.slices must be an integer.');
  if (!Array.isArray(service.history) || service.history.length === 0) issues.push('history is required.');
  return { ok: issues.length === 0, issues };
}

export function assertService(service) {
  const result = validateService(service);
  if (!result.ok) throw new CloudContractError('invalid_service', result.issues.join(' '), result.issues);
  return service;
}
