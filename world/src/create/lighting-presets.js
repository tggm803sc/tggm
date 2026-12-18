/**
 * Lighting preset library (W3-32–W3-36).
 *
 * Three built-in rigs — three-point, neon and outdoor — plus a versioned
 * document so a rig built in the studio can be saved and loaded again. A rig is
 * data: each light names a type from `LIGHT_TYPES` and the options `createLight`
 * already accepts. Applying a preset creates lights; adding them to the scene is
 * the caller's job (W3-32 keeps this module scene-free and testable).
 */
import { LIGHT_TYPES, createLight } from './lights.js';

export const LIGHTING_PRESET_FORMAT = 'tgg-lighting-preset';
export const LIGHTING_PRESET_VERSION = 1;
export const LIGHTING_PRESET_MAX_LIGHTS = 8;

const light = (type, name, options = {}) => Object.freeze({ type, name, ...options });

export const LIGHTING_PRESETS = Object.freeze({
  threePoint: Object.freeze({
    id: 'threePoint',
    label: 'Three-point',
    description: 'Warm key, cool fill and a bright rim.',
    lights: Object.freeze([
      light('directional', 'Key Light', { position: [4.5, 7, 4], intensity: 2.6, color: '#fff1d6' }),
      light('directional', 'Fill Light', { position: [-5, 3, 2], intensity: 0.9, color: '#bcd6ff' }),
      light('point', 'Rim Light', { position: [-2, 3, -4], intensity: 18, color: '#7ee8ff', distance: 12 }),
    ]),
  }),
  neon: Object.freeze({
    id: 'neon',
    label: 'Neon',
    description: 'Magenta and cyan practicals with a soft fill.',
    lights: Object.freeze([
      light('point', 'Magenta Practical', { position: [-3.2, 2.2, 1.4], intensity: 26, color: '#ff3fa4', distance: 10 }),
      light('point', 'Cyan Practical', { position: [3.2, 2.4, -1.2], intensity: 24, color: '#37e6ff', distance: 10 }),
      light('hemisphere', 'Neon Fill', { intensity: 0.5, color: '#7a5cff', groundColor: '#12061a' }),
    ]),
  }),
  outdoor: Object.freeze({
    id: 'outdoor',
    label: 'Outdoor',
    description: 'Sun, sky/ground bounce and a light bounce fill.',
    lights: Object.freeze([
      light('directional', 'Sun', { position: [6, 9, 4], intensity: 3.1, color: '#fff4dc' }),
      light('hemisphere', 'Sky Fill', { intensity: 1.05, color: '#cfe4ff', groundColor: '#3a3324' }),
      light('point', 'Bounce', { position: [0, 1.1, 2], intensity: 6, color: '#ffd9a8', distance: 8 }),
    ]),
  }),
});

export function listLightingPresets() {
  return Object.values(LIGHTING_PRESETS).map((preset) => ({
    id: preset.id,
    label: preset.label,
    description: preset.description,
    lights: preset.lights.length,
  }));
}

export function lightingPreset(id) {
  const preset = LIGHTING_PRESETS[id];
  if (!preset) return null;
  return {
    ...preset,
    lights: preset.lights.map((entry) => ({ ...entry })),
  };
}

/** Versioned document for a built-in preset, ready to save or hand to a host. */
export function lightingPresetDocument(id) {
  const preset = lightingPreset(id);
  if (!preset) return null;
  return {
    format: LIGHTING_PRESET_FORMAT,
    version: LIGHTING_PRESET_VERSION,
    preset: preset.id,
    label: preset.label,
    description: preset.description,
    lights: preset.lights,
  };
}

const isHexColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const isPosition = (value) => Array.isArray(value) && value.length === 3 && value.every((entry) => Number.isFinite(entry));

export function validateLightingPreset(document) {
  if (!document || typeof document !== 'object' || document.format !== LIGHTING_PRESET_FORMAT) {
    return { ok: false, errors: ['This is not a TGG lighting preset.'] };
  }
  const errors = [];
  const version = Number(document.version ?? LIGHTING_PRESET_VERSION);
  if (!Number.isInteger(version) || version < 1) errors.push(`Unsupported lighting preset version “${document.version}”.`);
  else if (version > LIGHTING_PRESET_VERSION) errors.push(`This lighting preset uses version ${version}; this studio supports ${LIGHTING_PRESET_VERSION}.`);
  if (!Array.isArray(document.lights) || document.lights.length === 0) {
    errors.push('A lighting preset needs at least one light.');
    return { ok: false, errors };
  }
  if (document.lights.length > LIGHTING_PRESET_MAX_LIGHTS) errors.push(`A lighting preset is limited to ${LIGHTING_PRESET_MAX_LIGHTS} lights.`);
  document.lights.forEach((entry, index) => {
    const name = entry?.name || `Light ${index + 1}`;
    if (!entry || !LIGHT_TYPES[entry.type]) errors.push(`${name}: unknown light type “${entry?.type || 'missing'}”.`);
    if (entry?.position != null && !isPosition(entry.position)) errors.push(`${name}: position must be three numbers.`);
    if (entry?.intensity != null && !Number.isFinite(Number(entry.intensity))) errors.push(`${name}: intensity must be a number.`);
    if (entry?.color != null && !isHexColor(entry.color)) errors.push(`${name}: colour must be #rrggbb.`);
    if (entry?.groundColor != null && !isHexColor(entry.groundColor)) errors.push(`${name}: ground colour must be #rrggbb.`);
  });
  return { ok: errors.length === 0, errors };
}

/** Create the lights described by a preset id or document; never adds them. */
export function buildLightingPresetLights(source, { create = createLight } = {}) {
  const document = typeof source === 'string' ? lightingPresetDocument(source) : source;
  const check = validateLightingPreset(document);
  if (!check.ok) return { ok: false, message: check.errors[0], errors: check.errors, lights: [] };
  const lights = document.lights.map((entry) => {
    const { type, ...options } = entry;
    return create(type, options);
  });
  return { ok: true, lights, count: lights.length };
}

/**
 * Serialise live lights into a preset document. Only lights created by
 * `createLight` (they carry `userData.light.type`) are included.
 */
export function saveLightingPreset(name, lights = []) {
  const entries = lights
    .filter((entry) => entry?.isLight && entry.userData?.light?.type)
    .slice(0, LIGHTING_PRESET_MAX_LIGHTS)
    .map((entry) => ({
      type: entry.userData.light.type,
      name: entry.name,
      position: [entry.position.x, entry.position.y, entry.position.z].map((value) => Number(value.toFixed(3))),
      intensity: Number(Number(entry.intensity).toFixed(3)),
      color: `#${entry.color.getHexString()}`,
      ...(entry.isHemisphereLight ? { groundColor: `#${entry.groundColor.getHexString()}` } : {}),
      ...('distance' in entry && entry.distance ? { distance: entry.distance } : {}),
    }));
  const document = {
    format: LIGHTING_PRESET_FORMAT,
    version: LIGHTING_PRESET_VERSION,
    preset: 'custom',
    label: String(name || 'Custom rig').slice(0, 48),
    lights: entries,
  };
  const check = validateLightingPreset(document);
  if (!check.ok) return { ok: false, message: check.errors[0], errors: check.errors, document: null };
  return { ok: true, document, count: entries.length };
}
