/** Render quality chosen by the standalone game from its actual device. */
export function gameQuality({ touch = false, width = 1280 } = {}) {
  return touch || Number(width) < 760 ? 'mobile' : 'desktop';
}

export function gameQualitySettings(profile = 'desktop') {
  return profile === 'mobile'
    ? { profile: 'mobile', pixelRatio: 1.25, antialias: false, shadows: false }
    : { profile: 'desktop', pixelRatio: 2, antialias: true, shadows: true };
}
