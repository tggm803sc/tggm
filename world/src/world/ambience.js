/**
 * Room tone for every place the player can stand.
 *
 * `src/world/game/audio.js` synthesises the noise and hum; this module owns the
 * authored profiles so a diner, a live room and a warehouse do not share one
 * generic city bed. Rain is layered on top from the weather model.
 */

export const AMBIENCE_PROFILES = {
  city: {
    label: 'Midtown street',
    filter: 380,
    gain: 0.18,
    hum: 44,
    humGain: 0.015,
    rainScale: 1,
  },
  airport: {
    label: 'Meridian International',
    filter: 300,
    gain: 0.12,
    hum: 38,
    humGain: 0.012,
    rainScale: 0.75,
  },
  studio: {
    label: 'Studio 808 control room',
    filter: 220,
    gain: 0.1,
    hum: 55,
    humGain: 0.01,
    rainScale: 0.25,
  },
  'neon-room': {
    label: 'The Neon Room',
    filter: 300,
    gain: 0.14,
    hum: 58,
    humGain: 0.016,
    rainScale: 0.35,
  },
  'the-current': {
    label: '91.7 The Current',
    filter: 520,
    gain: 0.11,
    hum: 90,
    humGain: 0.012,
    rainScale: 0.35,
  },
  'vega-casting': {
    label: 'Vega Casting',
    filter: 640,
    gain: 0.08,
    hum: 110,
    humGain: 0.008,
    rainScale: 0.3,
  },
  'the-vault': {
    label: 'The Vault',
    filter: 260,
    gain: 0.13,
    hum: 65,
    humGain: 0.014,
    rainScale: 0.3,
  },
  'meridian-diner': {
    label: 'Meridian Diner',
    filter: 760,
    gain: 0.12,
    hum: 130,
    humGain: 0.01,
    rainScale: 0.4,
  },
  'crown-records': {
    label: 'Crown Records',
    filter: 480,
    gain: 0.1,
    hum: 100,
    humGain: 0.009,
    rainScale: 0.35,
  },
  harborline: {
    label: 'Harborline',
    filter: 340,
    gain: 0.09,
    hum: 70,
    humGain: 0.011,
    rainScale: 0.45,
  },
  'west-depot': {
    label: 'West Depot',
    filter: 600,
    gain: 0.15,
    hum: 85,
    humGain: 0.013,
    rainScale: 0.55,
  },
};

const SCENE_KEYS = {
  'scene-district': 'city',
  'scene-studio': 'studio',
  'scene-airport': 'airport',
};

/** Resolve a scene/venue pair to one profile, with the street as the fallback. */
export function ambienceFor({ venueId = null, sceneId = null } = {}) {
  const key = venueId && AMBIENCE_PROFILES[venueId] ? venueId : SCENE_KEYS[sceneId] || 'city';
  return { key, ...AMBIENCE_PROFILES[key] };
}

/** Rain level for the ambience bed; zero when weather effects are disabled. */
export function ambienceRain(profile, weather, { enabled = true } = {}) {
  if (!enabled) return 0;
  const rain = Number(weather?.rain) || 0;
  const scale = profile?.rainScale ?? 1;
  return Math.round(Math.min(1, rain * scale) * 1000) / 1000;
}
