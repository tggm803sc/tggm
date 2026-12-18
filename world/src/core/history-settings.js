/** Undo history depth preference (W1-12). */

export const HISTORY_LIMIT_DEFAULT = 24;
export const HISTORY_LIMIT_MIN = 5;
export const HISTORY_LIMIT_MAX = 100;
export const HISTORY_LIMIT_OPTIONS = Object.freeze([10, 24, 50, 100]);

export function historyLimit(value, fallback = HISTORY_LIMIT_DEFAULT) {
  const number = Number(value);
  const base = Number.isFinite(number) ? number : Number(fallback);
  if (!Number.isFinite(base)) return HISTORY_LIMIT_DEFAULT;
  return Math.round(Math.min(HISTORY_LIMIT_MAX, Math.max(HISTORY_LIMIT_MIN, base)));
}
