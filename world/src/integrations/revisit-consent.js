/**
 * TGG Revisit Consent.
 *
 * A small, provider-independent consent record shared by TGG surfaces. It does
 * not require an AI provider, network access or an account. Strictly necessary
 * storage is always on; every optional purpose starts off and stays off until a
 * person saves a choice. Policy versions are explicit, so a new purpose cannot
 * inherit an old yes.
 */
import { storage as defaultStorage } from '../core/storage.js';
import { setAnalyticsConsent } from './analytics.js';

export const CONSENT_POLICY_VERSION = '2026-11-26.1';
export const CONSENT_POLICY_EFFECTIVE = '2026-11-26';
export const CONSENT_STORAGE_KEY = 'tggcu:revisit-consent:v1';
export const CONSENT_RECORDS_KEY = 'tggcu:revisit-consent-records:v1';
export const CONSENT_LEGACY_ANALYTICS_KEY = 'tggcu:analytics-consent:v1';
export const CONSENT_MAX_RECORDS = 100;

export const CONSENT_CATEGORIES = Object.freeze([
  {
    id: 'necessary',
    label: 'Strictly necessary',
    required: true,
    default: true,
    summary: 'Required for the studio to open, save your project and keep your session secure.',
    details: 'Always active where the service needs it. This category does not include analytics, advertising or optional personalisation.',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    required: false,
    default: false,
    summary: 'Optional measurement of feature use and reliability.',
    details: 'This build does not send analytics. If analytics is added later, it remains off until this choice is enabled.',
  },
  {
    id: 'personalization',
    label: 'Personalisation',
    required: false,
    default: false,
    summary: 'Optional preferences and personalised studio suggestions.',
    details: 'May remember creative preferences on this device. It is never required to use the studio.',
  },
  {
    id: 'functional',
    label: 'Functional features',
    required: false,
    default: false,
    summary: 'Optional features that are useful but not essential.',
    details: 'For example, enhanced previews or convenience integrations. The core editor works without them.',
  },
  {
    id: 'aiProcessing',
    label: 'AI processing',
    required: false,
    default: false,
    summary: 'Allow content you choose to be sent to an external AI provider.',
    details: 'Local models and the TGG Local Director never need this. Enabling it does not authorise charges, purchases or a paid provider; those remain separately disabled unless an administrator enables them.',
  },
  {
    id: 'marketing',
    label: 'Marketing',
    required: false,
    default: false,
    summary: 'Optional marketing cookies or communications, where offered.',
    details: 'Never required to use the studio. This build does not send marketing.',
  },
]);

export const CONSENT_CATEGORY_IDS = Object.freeze(CONSENT_CATEGORIES.map((category) => category.id));
const OPTIONAL_IDS = Object.freeze(CONSENT_CATEGORIES.filter((category) => !category.required).map((category) => category.id));
const ACTIONS = new Set(['save', 'accept-all', 'reject-optional', 'customize', 'withdraw', 'withdraw-all', 'policy-review']);

function categoryById(id) {
  return CONSENT_CATEGORIES.find((category) => category.id === id) || null;
}

function newAnonymousId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `anon_${crypto.randomUUID()}`;
  }
  return `anon_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function defaultConsent(policyVersion = CONSENT_POLICY_VERSION) {
  const categories = {};
  CONSENT_CATEGORIES.forEach((category) => {
    categories[category.id] = category.required ? true : false;
  });
  return {
    policyVersion,
    categories,
    decided: false,
    anonymousId: null,
    updatedAt: null,
    source: null,
    action: 'default',
    requiresReview: false,
    previousPolicyVersion: null,
  };
}

function normalizeCategories(value = {}) {
  const categories = {};
  CONSENT_CATEGORIES.forEach((category) => {
    categories[category.id] = category.required ? true : value?.[category.id] === true;
  });
  return categories;
}

/** Read the current record, migrating an older policy to a fresh review. */
export function loadConsent(store = defaultStorage) {
  const saved = store?.readJSON?.(CONSENT_STORAGE_KEY, null);
  if (!saved || typeof saved !== 'object') return defaultConsent();
  if (saved.policyVersion !== CONSENT_POLICY_VERSION) {
    return {
      ...defaultConsent(),
      anonymousId: typeof saved.anonymousId === 'string' ? saved.anonymousId : null,
      previousPolicyVersion: saved.policyVersion || null,
      updatedAt: Number.isFinite(saved.updatedAt) ? saved.updatedAt : null,
      requiresReview: true,
    };
  }
  return {
    policyVersion: CONSENT_POLICY_VERSION,
    categories: normalizeCategories(saved.categories),
    decided: saved.decided === true,
    anonymousId: typeof saved.anonymousId === 'string' ? saved.anonymousId : null,
    updatedAt: Number.isFinite(saved.updatedAt) ? saved.updatedAt : null,
    source: typeof saved.source === 'string' ? saved.source.slice(0, 120) : null,
    action: ACTIONS.has(saved.action) ? saved.action : 'save',
    requiresReview: false,
    previousPolicyVersion: saved.previousPolicyVersion || null,
  };
}

export function consentFor(category, store = defaultStorage) {
  if (!categoryById(category)) return false;
  return loadConsent(store).categories[category] === true;
}

export function externalAiAllowed(store = defaultStorage) {
  const record = loadConsent(store);
  return record.decided === true && record.categories.aiProcessing === true;
}

function selectionFor(selection = {}, action = 'save') {
  const categories = normalizeCategories(selection);
  if (action === 'accept-all') OPTIONAL_IDS.forEach((id) => { categories[id] = true; });
  if (action === 'reject-optional' || action === 'withdraw-all') OPTIONAL_IDS.forEach((id) => { categories[id] = false; });
  if (action === 'withdraw' && selection?.category && categoryById(selection.category) && !categoryById(selection.category).required) {
    categories[selection.category] = false;
  }
  return categories;
}

function appendRecord(record, store) {
  const existing = store?.readJSON?.(CONSENT_RECORDS_KEY, []);
  const list = Array.isArray(existing) ? existing : [];
  const entry = {
    at: record.updatedAt,
    policyVersion: record.policyVersion,
    categories: { ...record.categories },
    source: record.source,
    action: record.action,
  };
  list.push(entry);
  store?.writeJSON?.(CONSENT_RECORDS_KEY, list.slice(-CONSENT_MAX_RECORDS));
}

/**
 * Save a choice. The anonymous id is local to this device and contains no
 * account, email or name. The record and its history are written before the
 * legacy analytics flag is synchronised.
 */
export function saveConsent(selection = {}, {
  store = defaultStorage,
  source = 'TGG Creative Universe',
  now = Date.now(),
  action = 'save',
  anonymousId = null,
} = {}) {
  if (typeof action !== 'string' || !ACTIONS.has(action)) {
    return { ok: false, message: `Unknown consent action “${action}”.` };
  }
  const previous = loadConsent(store);
  const id = anonymousId || previous.anonymousId || newAnonymousId();
  const record = {
    policyVersion: CONSENT_POLICY_VERSION,
    categories: selectionFor(selection, action),
    decided: true,
    anonymousId: id,
    updatedAt: now,
    source: String(source || 'TGG Creative Universe').slice(0, 120),
    action,
    requiresReview: false,
    previousPolicyVersion: previous.previousPolicyVersion || null,
  };
  if (!store?.writeJSON?.(CONSENT_STORAGE_KEY, record)) {
    return { ok: false, message: 'Your consent choice could not be saved on this device.' };
  }
  appendRecord(record, store);
  setAnalyticsConsent(record.categories.analytics, store);
  return { ok: true, record };
}

export function acceptAllConsent(options = {}) {
  return saveConsent({}, { ...options, action: 'accept-all' });
}

export function rejectOptionalConsent(options = {}) {
  return saveConsent({}, { ...options, action: 'reject-optional' });
}

export function withdrawConsent(category, options = {}) {
  if (!categoryById(category) || categoryById(category).required) {
    return { ok: false, message: 'Strictly necessary consent cannot be withdrawn while the service is in use.' };
  }
  const current = loadConsent(options.store).categories;
  return saveConsent({ ...current, [category]: false, category }, { ...options, action: 'withdraw' });
}

export function withdrawAllOptionalConsent(options = {}) {
  return saveConsent({}, { ...options, action: 'withdraw-all' });
}

export function consentStatus(store = defaultStorage) {
  const record = loadConsent(store);
  return {
    policyVersion: record.policyVersion,
    effectiveDate: CONSENT_POLICY_EFFECTIVE,
    decided: record.decided,
    requiresReview: record.requiresReview,
    updatedAt: record.updatedAt,
    categories: { ...record.categories },
    labels: Object.fromEntries(CONSENT_CATEGORIES.map((category) => [category.id, category.label])),
    externalAiAllowed: record.decided && record.categories.aiProcessing === true,
    source: record.source,
  };
}

/** Aggregate, local-only audit. No account identifier, email or prompt is stored. */
export function consentAudit(store = defaultStorage) {
  const current = loadConsent(store);
  const raw = store?.readJSON?.(CONSENT_RECORDS_KEY, []);
  const records = (Array.isArray(raw) ? raw : [])
    .filter((entry) => entry && Number.isFinite(entry.at) && entry.categories && typeof entry.categories === 'object')
    .slice(-CONSENT_MAX_RECORDS)
    .map((entry) => ({
      at: entry.at,
      policyVersion: String(entry.policyVersion || ''),
      action: String(entry.action || 'save'),
      source: String(entry.source || ''),
      categories: normalizeCategories(entry.categories),
    }));
  const totals = { records: records.length, accepted: 0, rejected: 0, withdrawn: 0, saved: 0 };
  records.forEach((entry) => {
    if (entry.action === 'accept-all') totals.accepted += 1;
    else if (entry.action === 'reject-optional') totals.rejected += 1;
    else if (entry.action.startsWith('withdraw')) totals.withdrawn += 1;
    else totals.saved += 1;
  });
  const byCategory = {};
  OPTIONAL_IDS.forEach((id) => {
    byCategory[id] = records.filter((entry) => entry.categories[id] === true).length;
  });
  return {
    policyVersion: CONSENT_POLICY_VERSION,
    effectiveDate: CONSENT_POLICY_EFFECTIVE,
    current: consentStatus(store),
    totals,
    byCategory,
    records,
    anonymousId: current.anonymousId,
    storage: 'this device only',
  };
}

/**
 * A pre-existing analytics opt-in has no consent record. It cannot be treated
 * as valid consent for the new policy, so it is switched off once and the
 * person can opt in again through Revisit Consent.
 */
export function withdrawUnrecordedLegacyAnalytics(store = defaultStorage) {
  const record = store?.readJSON?.(CONSENT_STORAGE_KEY, null);
  const legacy = store?.readJSON?.(CONSENT_LEGACY_ANALYTICS_KEY, false);
  if (!record && legacy === true) {
    store?.writeJSON?.(CONSENT_LEGACY_ANALYTICS_KEY, false);
    return { ok: true, withdrawn: true };
  }
  return { ok: true, withdrawn: false };
}

export function consentPolicySummary() {
  return {
    version: CONSENT_POLICY_VERSION,
    effectiveDate: CONSENT_POLICY_EFFECTIVE,
    categories: CONSENT_CATEGORIES.map((category) => ({
      id: category.id,
      label: category.label,
      required: category.required,
      default: category.default,
      summary: category.summary,
    })),
  };
}
