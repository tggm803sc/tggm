/** Project-level game controls shared by Play mode and the exported game (W5-21). */
export const GAME_SETTINGS_DEFAULT = Object.freeze({
  lookSensitivity: 1,
  showHints: true,
  sound: true,
});

export function normaliseGameSettings(value = {}) {
  const raw = Number(value?.lookSensitivity);
  const lookSensitivity = Number.isFinite(raw)
    ? Math.round(Math.min(2, Math.max(0.4, raw)) * 100) / 100
    : GAME_SETTINGS_DEFAULT.lookSensitivity;
  return {
    lookSensitivity,
    showHints: value?.showHints !== false,
    sound: value?.sound !== false,
  };
}
