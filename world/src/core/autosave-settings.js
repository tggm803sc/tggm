/** Autosave interval preference (W1-42), in seconds with a safe bound. */
export const AUTOSAVE_INTERVAL_DEFAULT = 1;
export const AUTOSAVE_INTERVAL_MIN = 0.5;
export const AUTOSAVE_INTERVAL_MAX = 60;

export function autosaveIntervalSeconds(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return AUTOSAVE_INTERVAL_DEFAULT;
  return Math.min(AUTOSAVE_INTERVAL_MAX, Math.max(AUTOSAVE_INTERVAL_MIN, Math.round(seconds * 10) / 10));
}

export function autosaveDelayMs(value) {
  return Math.round(autosaveIntervalSeconds(value) * 1000);
}
