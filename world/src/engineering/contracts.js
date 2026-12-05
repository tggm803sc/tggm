/**
 * TGG Engineering shared contracts.
 *
 * This module is additive and independent of the Creative Universe and Forge
 * runtimes. It defines the versioned identities that future Engineering
 * products share; it does not import or modify existing application state.
 */

export const ENGINEERING_PROJECT_FORMAT = 'tgg-engineering-project';
export const ENGINEERING_PROJECT_VERSION = 1;

export const ENGINEERING_EVENT_FORMAT = 'tgg-engineering-event';
export const ENGINEERING_EVENT_VERSION = 1;

export const ENGINEERING_EVENT_LOG_FORMAT = 'tgg-engineering-event-log';
export const ENGINEERING_EVENT_LOG_VERSION = 1;

export const ENGINEERING_AUDIT_FORMAT = 'tgg-engineering-audit';
export const ENGINEERING_AUDIT_VERSION = 1;

export const ENGINEERING_STORAGE_KEY = 'tgg-engineering:v1';
export const ENGINEERING_EVENT_LOG_KEY = 'tgg-engineering-events:v1';
export const ENGINEERING_AUDIT_KEY = 'tgg-engineering-audit:v1';

export const ENGINEERING_NAMESPACES = Object.freeze([
  'engineering.pulse',
  'engineering.quality',
  'engineering.sentinel',
  'engineering.automerge',
  'engineering.venueos',
  'engineering.projectforge',
  'engineering.cloud',
]);

export const ENGINEERING_SEVERITIES = Object.freeze([
  'debug',
  'info',
  'warn',
  'error',
  'critical',
]);

export const ENGINEERING_LIFECYCLE_STATES = Object.freeze([
  'active',
  'archived',
]);

export const ENGINEERING_ACTOR_KINDS = Object.freeze([
  'human',
  'service',
  'system',
  'agent',
]);

export const ENGINEERING_EVENT_TYPE_PREFIXES = Object.freeze([
  'engineering',
  'pulse',
  'quality',
  'sentinel',
  'automerge',
  'venueos',
  'projectforge',
  'cloud',
]);

export const ENGINEERING_GENESIS_HASH = '0'.repeat(64);

export class EngineeringContractError extends Error {
  constructor(code, message, detail = null) {
    super(message);
    this.name = 'EngineeringContractError';
    this.code = code;
    this.detail = detail;
  }
}

export function isPlainObject(value) {
  return Boolean(value)
    && typeof value === 'object'
    && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

export function requiredString(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new EngineeringContractError('invalid_field', `${field} must be a non-empty string.`);
  }
  return value.trim();
}

export function optionalString(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function isoNow(clock = Date.now) {
  return new Date(clock()).toISOString();
}

export function toIso(value, field = 'timestamp') {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new EngineeringContractError('invalid_timestamp', `${field} must be a valid ISO date.`);
  }
  return date.toISOString();
}

export function clonePlain(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

let idCounter = 0;

export function makeId(prefix = 'engineering') {
  const random = globalThis.crypto?.randomUUID?.();
  if (random) return `${prefix}-${random}`;
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function isNamespace(value) {
  return ENGINEERING_NAMESPACES.includes(value);
}

export function isSeverity(value) {
  return ENGINEERING_SEVERITIES.includes(value);
}

export function isIsoDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

/**
 * Canonical JSON makes audit hashes independent of object insertion order.
 * It deliberately rejects values that cannot be represented unambiguously.
 */
export function stableStringify(value) {
  const seen = new Set();

  function walk(item) {
    if (item === null) return 'null';
    if (typeof item === 'string' || typeof item === 'boolean') return JSON.stringify(item);
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) throw new EngineeringContractError('invalid_json', 'Non-finite numbers cannot be hashed.');
      return JSON.stringify(item);
    }
    if (Array.isArray(item)) return `[${item.map(walk).join(',')}]`;
    if (isPlainObject(item)) {
      if (seen.has(item)) throw new EngineeringContractError('circular_json', 'Circular values cannot be hashed.');
      seen.add(item);
      try {
        return `{${Object.keys(item)
          .sort()
          .filter((key) => item[key] !== undefined)
          .map((key) => `${JSON.stringify(key)}:${walk(item[key])}`)
          .join(',')}}`;
      } finally {
        seen.delete(item);
      }
    }
    throw new EngineeringContractError('invalid_json', 'Only plain JSON values can be hashed.');
  }

  return walk(value);
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text));
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new EngineeringContractError(
      'crypto_unavailable',
      'SHA-256 requires Web Crypto (globalThis.crypto.subtle).',
    );
  }
  const digest = await subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
