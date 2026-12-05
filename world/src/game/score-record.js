/** Per-project best Play score, stored beside the other device preferences. */
import { storage } from '../core/storage.js';

export const BEST_SCORE_KEY = 'tggcu:game:best:v1';

function cleanScores(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).map(([key, score]) => {
      const numeric = Number(score);
      return [key, Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : 0];
    }),
  );
}

function projectKey(projectId) {
  return String(projectId || 'project');
}

export function readBestScores(store = storage) {
  return cleanScores(store.readJSON(BEST_SCORE_KEY, {}));
}

export function bestScore(projectId, store = storage) {
  return readBestScores(store)[projectKey(projectId)] || 0;
}

/** Record only an improvement; a failed preference write leaves the old score. */
export function recordBestScore(projectId, score, store = storage) {
  const key = projectKey(projectId);
  const scores = readBestScores(store);
  const current = scores[key] || 0;
  const numeric = Number(score);
  const next = Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : 0;
  if (next <= current) return { best: current, improved: false, saved: false };
  scores[key] = next;
  const saved = store.writeJSON(BEST_SCORE_KEY, scores);
  return { best: saved ? next : current, improved: Boolean(saved), saved: Boolean(saved) };
}
