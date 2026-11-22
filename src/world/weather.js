/**
 * Deterministic Midtown weather.
 *
 * The city clock already drives daylight and NPC schedules; weather is the next
 * layer of the same clock. Each six-hour block is chosen from the day and a
 * stable seed, then blended in over the first 45 minutes so rain arrives as a
 * transition instead of a switch. Wet roads remember recent rain after the sky
 * clears.
 *
 * Pure numeric module (no Three.js) so the climate, wet roads and rain budgets
 * can be regression-tested without a renderer.
 */

export const WEATHER_BLOCK_HOURS = 6;
export const WEATHER_TRANSITION_HOURS = 0.75;

export const WEATHER_TYPES = {
  clear: {
    id: 'clear',
    label: 'Clear',
    rain: 0,
    cloud: 0.12,
    fog: 0.9,
    wind: 0.25,
    exposure: 1.03,
    skyMix: 0,
    skyTint: '#7d8ea1',
  },
  overcast: {
    id: 'overcast',
    label: 'Overcast',
    rain: 0,
    cloud: 0.78,
    fog: 1.12,
    wind: 0.45,
    exposure: 0.96,
    skyMix: 0.16,
    skyTint: '#707c8a',
  },
  rain: {
    id: 'rain',
    label: 'Rain',
    rain: 0.62,
    cloud: 0.94,
    fog: 1.32,
    wind: 0.7,
    exposure: 0.89,
    skyMix: 0.3,
    skyTint: '#5d6a78',
  },
  storm: {
    id: 'storm',
    label: 'Storm',
    rain: 0.94,
    cloud: 1,
    fog: 1.55,
    wind: 1,
    exposure: 0.82,
    skyMix: 0.42,
    skyTint: '#4c5766',
  },
};

const BLOCK_ORDER = ['clear', 'overcast', 'rain', 'storm'];
const BLOCK_CUTOFFS = [0.38, 0.68, 0.92, 1];
const RAIN_THRESHOLD = 0.08;

/** The condition a player would name from the blended sky, not the block
 * that is blending in. A dying shower stays "Rain" until the blended amount
 * really is negligible. */
function conditionFor(rain, cloud) {
  if (rain > 0.8) return WEATHER_TYPES.storm;
  if (rain > RAIN_THRESHOLD) return WEATHER_TYPES.rain;
  if (cloud >= 0.55) return WEATHER_TYPES.overcast;
  return WEATHER_TYPES.clear;
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export function wrapHour(hour) {
  const value = Number(hour);
  if (!Number.isFinite(value)) return 0;
  return ((value % 24) + 24) % 24;
}

export function weatherSeed(value = 0) {
  const text = String(value);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * The authored weather for one six-hour block. Stable for a day, block and
 * seed, so reloading the same save produces the same forecast.
 */
export function weatherBlock(day = 1, index = 0, seed = 0) {
  const raw = weatherSeed(`${seed}:${Math.trunc(day)}:${Math.trunc(index)}`);
  const roll = (raw % 1000) / 1000;
  const picked = BLOCK_CUTOFFS.findIndex((cutoff) => roll < cutoff);
  const id = BLOCK_ORDER[picked === -1 ? 0 : picked];
  const type = WEATHER_TYPES[id];
  return { ...type, day: Math.trunc(day), index: Math.trunc(index), roll: Math.round(roll * 1000) / 1000 };
}

function blockAt(day, index, seed = 0) {
  const wrapped = ((index % 4) + 4) % 4;
  const dayOffset = Math.floor(index / 4);
  return weatherBlock(day + dayOffset, wrapped, seed);
}

function blendWeather(from, to, t) {
  const amount = clamp(t, 0, 1);
  const mix = (key) => from[key] + (to[key] - from[key]) * amount;
  return {
    rain: mix('rain'),
    cloud: mix('cloud'),
    fog: mix('fog'),
    wind: mix('wind'),
    exposure: mix('exposure'),
    skyMix: mix('skyMix'),
  };
}

/**
 * Weather for any city day/hour. `wetness` is separate from `rain`: it lags the
 * current block and carries the previous three blocks' rain, so roads stay
 * glossy after a shower and dry slowly.
 */
export function weatherAt({ day = 1, hour = 0, seed = 0 } = {}) {
  const h = wrapHour(hour);
  const index = Math.floor(h / WEATHER_BLOCK_HOURS) % 4;
  const since = h - Math.floor(h / WEATHER_BLOCK_HOURS) * WEATHER_BLOCK_HOURS;
  const current = weatherBlock(day, index, seed);
  let state = { ...current, storm: current.id === 'storm' };

  if (since < WEATHER_TRANSITION_HOURS) {
    const previous = blockAt(day, index - 1, seed);
    const t = since / WEATHER_TRANSITION_HOURS;
    const eased = t * t * (3 - 2 * t);
    state = blendWeather(previous, current, eased);
  }

  // Slow variation inside a block so a long rain is not a constant volume.
  // The phase comes from the seed, not the block, so it stays continuous while
  // a new block is blending in.
  const phase = (weatherSeed(`${seed}:wobble`) % 628) / 100;
  const wobble = 0.88 + 0.12 * Math.sin((h / WEATHER_BLOCK_HOURS) * Math.PI * 2 + phase);
  state.rain = clamp(state.rain * wobble, 0, 1);
  state.cloud = clamp(state.cloud, 0, 1);

  // One derived condition feeds the label, HUD summary and toast, so a
  // transition cannot report the incoming block's sky while it still rains.
  const condition = conditionFor(state.rain, state.cloud);
  state.id = condition.id;
  state.label = condition.label;
  state.skyTint = condition.skyTint;
  state.storm = condition.id === 'storm';

  let wetness = state.rain * 0.72;
  const history = [0.42, 0.24, 0.12, 0.06];
  // Within a dry block the previous rain runs off the asphalt instead of
  // waiting for the next block boundary to disappear.
  const dryProgress = Math.min(1, since / WEATHER_BLOCK_HOURS);
  history.forEach((weight, offset) => {
    wetness += blockAt(day, index - 1 - offset, seed).rain * weight * (1 - 0.5 * dryProgress);
  });
  state.wetness = Math.round(clamp(wetness, 0, 1) * 100) / 100;

  state.hour = Math.round(h * 100) / 100;
  state.day = Math.trunc(day);
  state.nextChangeIn = Math.round((WEATHER_BLOCK_HOURS - since) * 100) / 100;
  state.rain = Math.round(state.rain * 100) / 100;
  state.cloud = Math.round(state.cloud * 100) / 100;
  state.fog = Math.round(state.fog * 100) / 100;
  state.wind = Math.round(state.wind * 100) / 100;
  state.exposure = Math.round(state.exposure * 100) / 100;
  state.skyMix = Math.round(state.skyMix * 100) / 100;
  return state;
}

/** Rain drawn as line streaks, capped by the render profile. */
export function rainParticleCount(profile = 'pc', rain = 0, enabled = true) {
  if (!enabled) return 0;
  const amount = clamp(Number(rain) || 0, 0, 1);
  if (amount <= 0.02) return 0;
  const mobile = profile === 'mobile' || profile?.id === 'mobile';
  const maximum = mobile ? 360 : 1100;
  return Math.round((maximum * amount) / 10) * 10;
}

function parseHex(hex) {
  const text = String(hex).replace('#', '');
  const full = text.length === 3 ? text.split('').map((c) => c + c).join('') : text;
  const value = Number.parseInt(full, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mixHex(from, to, t) {
  const a = parseHex(from);
  const b = parseHex(to);
  const channel = (value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
  return `#${channel(a[0] + (b[0] - a[0]) * t)}${channel(a[1] + (b[1] - a[1]) * t)}${channel(a[2] + (b[2] - a[2]) * t)}`;
}

/**
 * Wet asphalt is darker, smoother and more reflective. The city applies this to
 * the road materials whenever the weather's wetness changes.
 */
export function roadSurface(wetness = 0) {
  const t = clamp(Number(wetness) || 0, 0, 1);
  return {
    roughness: Math.round((0.42 - 0.25 * t) * 100) / 100,
    metalness: Math.round((0.36 + 0.28 * t) * 100) / 100,
    color: mixHex('#2b303a', '#19222d', t),
  };
}

/** Short line for the HUD, phone and evidence logs. */
export function weatherSummary(weather) {
  if (!weather) return 'Clear';
  const wet = Math.round((Number(weather.wetness) || 0) * 100);
  if (weather.rain > RAIN_THRESHOLD) {
    return `${weather.label} · ${Math.round(weather.rain * 100)}% · roads ${wet}% wet`;
  }
  if (wet < 5) return `${weather.label} · dry`;
  return `${weather.label} · roads ${wet}% wet`;
}

/** The one toast line for a weather change; uses the same summary text. */
export function weatherNotice(weather) {
  return `${weatherSummary(weather)} · Midtown`;
}
