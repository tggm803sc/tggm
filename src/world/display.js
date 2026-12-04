/**
 * Display profiles for TV, desktop, mobile and low-power screens.
 *
 * A display profile chooses the renderer ceiling and the UI scale. It is kept
 * separate from the older render-profile setting so a television can get TV
 * draw distance without changing the saved mobile/desktop render preference.
 */

export const DISPLAY_PROFILES = {
  auto: { id: 'auto', label: 'Auto (this device)', engine: null, uiScale: 1 },
  tv: { id: 'tv', label: 'TV / Big Screen', engine: 'tv', uiScale: 1.12 },
  desktop: { id: 'desktop', label: 'Desktop', engine: 'pc', uiScale: 1 },
  mobile: { id: 'mobile', label: 'Mobile', engine: 'mobile', uiScale: 1 },
  performance: { id: 'performance', label: 'Performance', engine: 'performance', uiScale: 0.94 },
};

export function normalizeDisplayProfile(value) {
  return DISPLAY_PROFILES[value] ? value : 'auto';
}

/**
 * Auto resolves to the screen in front of the player: phones stay mobile, a
 * 1600 px-or-wider panel becomes a TV / big-screen layout, everything else is
 * desktop. Explicit choices always win.
 */
export function effectiveDisplayProfile(value, viewportWidth) {
  const profile = normalizeDisplayProfile(value);
  if (profile !== 'auto') return profile;
  if (typeof window !== 'undefined') {
    const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
    if (coarse || Math.min(window.innerWidth, window.innerHeight) < 720) return 'mobile';
  }
  const width = Number.isFinite(viewportWidth)
    ? viewportWidth
    : typeof window !== 'undefined'
      ? window.innerWidth
      : 1280;
  return width >= 1600 ? 'tv' : 'desktop';
}

const QUALITY_PROFILE_IDS = new Set([
  'mobile-low',
  'mobile-balanced',
  'pc-high',
  'pc-ultra',
]);

/** Engine profile for a display choice; an explicit quality preset wins. */
export function engineProfileFor(display, fallback = 'auto') {
  if (QUALITY_PROFILE_IDS.has(fallback)) return fallback;
  const profile = DISPLAY_PROFILES[normalizeDisplayProfile(display)];
  if (profile.engine) return profile.engine;
  const effective = effectiveDisplayProfile(display);
  if (fallback === 'mobile') return 'mobile';
  if (fallback === 'pc') return 'pc';
  if (effective === 'tv') return 'tv';
  if (effective === 'mobile') return 'mobile';
  return 'auto';
}

/** Persisted override wins; otherwise the display profile supplies the scale. */
export function uiScaleFor(display, override = 0) {
  const value = Number(override);
  if (Number.isFinite(value) && value >= 0.8 && value <= 1.5) return Math.round(value * 100) / 100;
  return DISPLAY_PROFILES[effectiveDisplayProfile(display)].uiScale;
}

export function displayLabel(value) {
  return DISPLAY_PROFILES[normalizeDisplayProfile(value)].label;
}
