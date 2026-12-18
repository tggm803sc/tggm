/**
 * Room tone for every place the player can stand.
 *
 * `src/world/game/audio.js` synthesises the noise and hum; this module owns the
 * authored profiles so a diner, a live room and a warehouse do not share one
 * generic city bed. Rain is layered on top from the weather model.
 */

export const AMBIENCE_PROFILES = {
  'undertow-wet-concrete': {
    label: 'The Undertow · wet concrete', filter: 176, gain: 0.114,
    hum: 38, humGain: 0.024, rainScale: 0.05, rainFilter: 680,
  },
  city: {
    label: 'Midtown street',
    filter: 380,
    gain: 0.18,
    hum: 44,
    humGain: 0.015,
    rainScale: 1,
  },
  'stackhouse-interior': {
    label: 'Stackhouse family home',
    filter: 190,
    gain: 0.09,
    hum: 60,
    humGain: 0.008,
    rainScale: 0.24,
    rainFilter: 780,
  },
  'chester-main-street': {
    label: 'Chester Main Street',
    filter: 620,
    gain: 0.085,
    hum: 46,
    humGain: 0.008,
    rainScale: 0.95,
    rainFilter: 1850,
    air: { frequency: 710, gain: 0.036, q: 0.55 },
  },
  'i77-open-road': {
    label: 'I‑77 open road',
    filter: 510,
    gain: 0.12,
    hum: 37,
    humGain: 0.013,
    rainScale: 1,
    rainFilter: 2070,
    air: { frequency: 910, gain: 0.052, q: 0.65 },
  },
  '721-east-residential': {
    label: '721 East apartment complex',
    filter: 285,
    gain: 0.072,
    hum: 86,
    humGain: 0.005,
    rainScale: 0.42,
    rainFilter: 940,
  },
  '721-east-unit-2b': {
    label: '2B · quiet room behind the window',
    filter: 230,
    gain: 0.052,
    hum: 60,
    humGain: 0.004,
    rainScale: 0.30,
    rainFilter: 720,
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
  'scene-undertow': 'undertow-wet-concrete',
  'scene-studio': 'studio',
  'scene-airport': 'airport',
  'scene-family-home': 'stackhouse-interior',
  'scene-neighborhood': 'chester-main-street',
  'scene-corridor': 'i77-open-road',
  'scene-apartments': '721-east-residential',
};

/** Resolve a scene/venue pair to one profile, with the street as the fallback. */
export function ambienceFor({ venueId = null, sceneId = null, roomId = null } = {}) {
  const key = sceneId === 'scene-apartments' && roomId === 'unit-2b' ? '721-east-unit-2b' :
    Object.hasOwn(AMBIENCE_PROFILES, venueId) ? venueId :
    Object.hasOwn(SCENE_KEYS, sceneId) ? SCENE_KEYS[sceneId] : 'city';
  return { key, ...AMBIENCE_PROFILES[key] };
}

/** Rain level for the ambience bed; zero when weather effects are disabled. */
export function ambienceRain(profile, weather, { enabled = true } = {}) {
  if (!enabled) return 0;
  const rain = Number(weather?.rain) || 0;
  const scale = profile?.rainScale ?? 1;
  return Math.round(Math.min(1, rain * scale) * 1000) / 1000;
}
