/**
 * City-clock lighting for TGG World.
 *
 * The in-game clock is the single source of truth: sky, fog, sun direction and
 * exposure blend continuously through night, dawn, day and dusk, so a citizen
 * walking to work at 06:30 is lit like a person walking to work at 06:30.
 *
 * Pure numeric module (no Three.js) so the blend can be regression-tested.
 */

/** Authored lighting states. Night is the default for the opening scene. */
export const TIME_OF_DAY = {
  night: {
    label: 'Night',
    sky: '#0b131f',
    fog: '#101a27',
    hemiSky: '#94a9c6',
    hemiGround: '#2c241d',
    // Night lit interiors from below with a 1.5 hemi plus 0.52 ambient: every
    // ceiling and plaster wall clipped to white. The practical lamps now carry
    // the indoors, so the sky fill is a fill, not the main light.
    hemiIntensity: 1.2,
    ambient: '#586a80',
    ambientIntensity: 0.38,
    moon: '#c3d1f2',
    moonIntensity: 1.45,
    moonPosition: [-40, 60, 30],
    exposure: 1.24,
    fogScale: 1.1,
  },
  dusk: {
    label: 'Dusk',
    sky: '#2a2436',
    fog: '#3a3242',
    hemiSky: '#c79a86',
    hemiGround: '#3a2b2a',
    hemiIntensity: 1.25,
    ambient: '#6b5566',
    ambientIntensity: 0.32,
    moon: '#ffb589',
    moonIntensity: 2.2,
    moonPosition: [-80, 26, 12],
    exposure: 1.05,
    fogScale: 1.1,
  },
  day: {
    label: 'Day',
    sky: '#8fb4d6',
    fog: '#a8bfd4',
    hemiSky: '#d6e6f7',
    hemiGround: '#8a7c66',
    // Daylight is the sun's job. A 2.75 hemi on a warm ground colour lit every
    // downward-facing surface — ceilings, soffits, under-cabinets — to a cream
    // haze, which is the washed-out room look. The sun stays strong; the fills
    // drop back to support it.
    hemiIntensity: 1.6,
    ambient: '#b9cde0',
    ambientIntensity: 0.42,
    moon: '#fff6e2',
    moonIntensity: 3.6,
    moonPosition: [-60, 110, 40],
    exposure: 0.98,
    fogScale: 1.45,
  },
};

/**
 * Where each authored state sits on the 24-hour clock. Between two anchors the
 * lighting is interpolated, so dawn and dusk are transitions rather than cuts.
 */
export const LIGHTING_KEYFRAMES = [
  { hour: 0, mode: 'night' },
  { hour: 5.5, mode: 'night' },
  { hour: 7, mode: 'dusk' },
  { hour: 8.5, mode: 'day' },
  { hour: 16.5, mode: 'day' },
  { hour: 18.5, mode: 'dusk' },
  { hour: 20.5, mode: 'night' },
  { hour: 24, mode: 'night' },
];

export function wrapHour(hour) {
  const value = Number(hour);
  if (!Number.isFinite(value)) return 0;
  return ((value % 24) + 24) % 24;
}

/** Nearest authored state, used for HUD labels and save compatibility. */
export function hourToTimeOfDay(hour) {
  const h = wrapHour(hour);
  let best = LIGHTING_KEYFRAMES[0];
  let bestGap = Infinity;
  for (const key of LIGHTING_KEYFRAMES) {
    const raw = Math.abs(key.hour - h);
    const gap = Math.min(raw, 24 - raw);
    if (gap < bestGap - 1e-9) {
      bestGap = gap;
      best = key;
    }
  }
  return best.mode;
}

/**
 * How dark the sky is at a given hour: 1 at night, 0 in full day, continuous
 * through dawn and dusk. District lighting (shop practicals, window emissive,
 * lamp pools) follows this single number, so the street turns its lights on
 * with the clock instead of snapping between two presets.
 */
const NIGHT_WEIGHT = [
  { hour: 0, weight: 1 },
  { hour: 5.5, weight: 1 },
  { hour: 7, weight: 0.6 },
  { hour: 8.5, weight: 0 },
  { hour: 16.5, weight: 0 },
  { hour: 18.5, weight: 0.5 },
  { hour: 20.5, weight: 1 },
  { hour: 24, weight: 1 },
];

export function nightFactor(hour) {
  const h = wrapHour(hour);
  for (let i = 0; i < NIGHT_WEIGHT.length - 1; i += 1) {
    const from = NIGHT_WEIGHT[i];
    const to = NIGHT_WEIGHT[i + 1];
    if (h >= from.hour && h <= to.hour) {
      const span = to.hour - from.hour || 1;
      const t = (h - from.hour) / span;
      return Math.max(0, Math.min(1, from.weight + (to.weight - from.weight) * t));
    }
  }
  return 1;
}

function parseHex(hex) {
  const text = String(hex).replace('#', '');
  const full = text.length === 3 ? text.split('').map((c) => c + c).join('') : text;
  const value = Number.parseInt(full, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex([r, g, b]) {
  const channel = (value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

function mixHex(from, to, t) {
  const a = parseHex(from);
  const b = parseHex(to);
  return toHex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
}

function mixNumber(from, to, t) {
  return from + (to - from) * t;
}

/** Blended lighting state for any clock hour. Always returns finite values. */
export function lightingAtHour(hour) {
  const h = wrapHour(hour);
  let from = LIGHTING_KEYFRAMES[0];
  let to = LIGHTING_KEYFRAMES[1];
  for (let i = 0; i < LIGHTING_KEYFRAMES.length - 1; i += 1) {
    if (h >= LIGHTING_KEYFRAMES[i].hour && h <= LIGHTING_KEYFRAMES[i + 1].hour) {
      from = LIGHTING_KEYFRAMES[i];
      to = LIGHTING_KEYFRAMES[i + 1];
      break;
    }
  }
  const span = to.hour - from.hour || 1;
  const t = Math.max(0, Math.min(1, (h - from.hour) / span));
  const a = TIME_OF_DAY[from.mode];
  const b = TIME_OF_DAY[to.mode];
  const mode = hourToTimeOfDay(h);
  return {
    hour: h,
    mode,
    label: TIME_OF_DAY[mode].label,
    sky: mixHex(a.sky, b.sky, t),
    fog: mixHex(a.fog, b.fog, t),
    hemiSky: mixHex(a.hemiSky, b.hemiSky, t),
    hemiGround: mixHex(a.hemiGround, b.hemiGround, t),
    hemiIntensity: mixNumber(a.hemiIntensity, b.hemiIntensity, t),
    ambient: mixHex(a.ambient, b.ambient, t),
    ambientIntensity: mixNumber(a.ambientIntensity, b.ambientIntensity, t),
    moon: mixHex(a.moon, b.moon, t),
    moonIntensity: mixNumber(a.moonIntensity, b.moonIntensity, t),
    moonPosition: a.moonPosition.map((value, index) => mixNumber(value, b.moonPosition[index], t)),
    exposure: mixNumber(a.exposure, b.exposure, t),
    fogScale: mixNumber(a.fogScale, b.fogScale, t),
  };
}
