/** Privacy-safe model usage accounting. Prompts and responses are never stored. */
import { storage as defaultStorage } from '../core/storage.js';

export const MODEL_USAGE_KEY = 'tggcu:model-usage:v1';
export const MODEL_USAGE_LIMIT = 50;

function finite(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function normalize(entry = {}, now = Date.now()) {
  const inputTokens = finite(entry.inputTokens ?? entry.promptTokens);
  const outputTokens = finite(entry.outputTokens ?? entry.completionTokens);
  const totalTokens = finite(entry.totalTokens) ?? (
    Number.isFinite(inputTokens) && Number.isFinite(outputTokens) ? inputTokens + outputTokens : null
  );
  return {
    at: Number.isFinite(entry.at) ? entry.at : now,
    modelId: String(entry.modelId || 'unknown').slice(0, 120),
    task: String(entry.task || 'unspecified').slice(0, 80),
    source: ['local', 'local-endpoint', 'external'].includes(entry.source) ? entry.source : 'local',
    status: entry.status === 'error' ? 'error' : 'ok',
    inputTokens,
    outputTokens,
    totalTokens,
    costUsd: finite(entry.costUsd),
    latencyMs: finite(entry.latencyMs),
  };
}

export function recordModelUsage(entry = {}, store = defaultStorage) {
  const records = store?.readJSON?.(MODEL_USAGE_KEY, []);
  const list = Array.isArray(records) ? records : [];
  const record = normalize(entry);
  list.push(record);
  if (!store?.writeJSON?.(MODEL_USAGE_KEY, list.slice(-MODEL_USAGE_LIMIT))) {
    return { ok: false, record, message: 'Usage could not be saved on this device.' };
  }
  return { ok: true, record };
}

export function modelUsageSummary(store = defaultStorage) {
  const raw = store?.readJSON?.(MODEL_USAGE_KEY, []);
  const records = (Array.isArray(raw) ? raw : []).map((entry) => normalize(entry)).slice(-MODEL_USAGE_LIMIT);
  const totals = {
    calls: records.length,
    ok: records.filter((entry) => entry.status === 'ok').length,
    errors: records.filter((entry) => entry.status === 'error').length,
    inputTokens: records.reduce((sum, entry) => sum + (entry.inputTokens || 0), 0),
    outputTokens: records.reduce((sum, entry) => sum + (entry.outputTokens || 0), 0),
    costUsd: records.reduce((sum, entry) => sum + (entry.costUsd || 0), 0),
    localCalls: records.filter((entry) => entry.source !== 'external').length,
    externalCalls: records.filter((entry) => entry.source === 'external').length,
  };
  return { totals, records: records.slice().reverse() };
}

export function clearModelUsage(store = defaultStorage) {
  return store?.writeJSON?.(MODEL_USAGE_KEY, []) === true;
}
