/**
 * TGG AI Production Agency — persistence.
 *
 * The agency owns its own storage key and never reads or writes TGG World
 * saves, the studio project or any other product's data. Loading validates the
 * shape; a corrupt or foreign blob is refused instead of half-loaded.
 */

import { AGENCY_STORAGE_KEY, AGENCY_VERSION, createAgency } from './workflow.js';
import { AGENT_BY_ID } from './roster.js';

export function validateAgency(state) {
  const errors = [];
  if (!state || typeof state !== 'object') return { ok: false, errors: ['No agency state.'] };
  if (state.version !== AGENCY_VERSION) errors.push(`Unsupported agency version ${state.version}.`);
  ['projects', 'tasks', 'agentStates', 'history', 'checkpoints'].forEach((field) => {
    if (!Array.isArray(state[field]) && typeof state[field] !== 'object') errors.push(`Missing ${field}.`);
  });
  if (!Array.isArray(state.projects) || !Array.isArray(state.tasks)) errors.push('Projects and tasks must be arrays.');
  if (!state.usage?.budget) errors.push('Missing usage budget.');
  if (!Array.isArray(state.providers)) errors.push('Missing provider list.');
  return { ok: errors.length === 0, errors };
}

/**
 * Bring an older saved agency up to the current shape. This never overwrites
 * project data; it only adds the accounting and execution fields the provider
 * layer needs.
 */
export function normaliseAgency(state) {
  const template = createAgency();
  if (!state.execution) state.execution = { ...template.execution, pricing: { ...template.execution.pricing } };
  if (!state.execution.models) state.execution.models = {};
  if (!state.execution.pricing) state.execution.pricing = { ...template.execution.pricing };
  state.usage = state.usage || {};
  ['localRuns', 'modelCalls', 'promptTokens', 'completionTokens', 'costUsd', 'costKnownCalls', 'costUnknownCalls', 'failures'].forEach((field) => {
    if (typeof state.usage[field] !== 'number') state.usage[field] = 0;
  });
  if (!state.usage.budget) state.usage.budget = { ...template.usage.budget };
  if (!state.usage.byProvider) state.usage.byProvider = { local: state.usage.localRuns || 0 };
  if (!state.usage.byModel) state.usage.byModel = {};
  if (!state.usage.run) state.usage.run = { ...template.usage.run };
  if (!Array.isArray(state.providers) || !state.providers.some((entry) => entry.id === 'google')) {
    state.providers = template.providers;
  }
  (state.tasks || []).forEach((task) => {
    if (task.provider === undefined) task.provider = null;
    if (task.model === undefined) task.model = null;
    if (!Array.isArray(task.executionEvidence)) task.executionEvidence = [];
    if (!Array.isArray(task.testResults)) task.testResults = [];
  });
  return state;
}

/** Drop agent state for ids that no longer exist, so the registry stays truthful. */
export function reconcileAgents(state) {
  const removed = [];
  Object.keys(state.agentStates || {}).forEach((id) => {
    if (!AGENT_BY_ID[id]) {
      removed.push(id);
      delete state.agentStates[id];
    }
  });
  return removed;
}

export function loadAgency(storage) {
  const store = storage || defaultStorage();
  try {
    const raw = store.getItem(AGENCY_STORAGE_KEY);
    if (!raw) return { ok: true, state: createAgency(), fresh: true };
    const parsed = JSON.parse(raw);
    const check = validateAgency(parsed);
    if (!check.ok) return { ok: false, state: createAgency(), message: check.errors.join(' '), corrupt: true };
    reconcileAgents(parsed);
    normaliseAgency(parsed);
    return { ok: true, state: parsed, fresh: false };
  } catch (error) {
    return { ok: false, state: createAgency(), message: `Could not read the agency: ${error.message}`, corrupt: true };
  }
}

export function saveAgency(state, storage) {
  const store = storage || defaultStorage();
  const check = validateAgency(state);
  if (!check.ok) return { ok: false, message: check.errors.join(' ') };
  try {
    state.updatedAt = Date.now();
    store.setItem(AGENCY_STORAGE_KEY, JSON.stringify(state));
    return { ok: true, message: 'Agency saved.' };
  } catch (error) {
    return { ok: false, message: `Could not save the agency: ${error.message}` };
  }
}

export function resetAgency(storage) {
  const store = storage || defaultStorage();
  try {
    store.removeItem(AGENCY_STORAGE_KEY);
  } catch {
    // storage blocked: a fresh in-memory agency is still returned
  }
  return createAgency();
}

function defaultStorage() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch {
    // blocked
  }
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
