/**
 * Particle preset library (W3-24).
 *
 * Built-in systems are listed with their key parameters, and any configuration
 * can travel as a versioned `tgg-particle-preset` document. Documents are
 * validated before use; this module never mutates the live VFX registry.
 */
import { VFX_PRESETS } from './particles.js';

export const PARTICLE_PRESET_FORMAT = 'tgg-particle-preset';
export const PARTICLE_PRESET_VERSION = 1;
export const PARTICLE_PRESET_MIN_COUNT = 16;
export const PARTICLE_PRESET_MAX_COUNT = 5000;

const HEX = /^#[0-9a-f]{6}$/i;
const MODES = new Set([0, 1, 2, 3]);

export function listParticlePresets() {
  return Object.entries(VFX_PRESETS).map(([id, preset]) => ({
    id,
    label: preset.label,
    count: preset.count,
    mode: preset.mode,
    blending: preset.blending,
  }));
}

export function particlePresetDocument(id, overrides = {}) {
  const preset = VFX_PRESETS[id];
  if (!preset) return null;
  return {
    format: PARTICLE_PRESET_FORMAT,
    version: PARTICLE_PRESET_VERSION,
    preset: id,
    label: preset.label,
    params: { ...preset, ...overrides },
  };
}

export function validateParticlePresetDocument(document) {
  if (!document || typeof document !== 'object' || document.format !== PARTICLE_PRESET_FORMAT) {
    return { ok: false, errors: ['This is not a TGG particle preset.'] };
  }
  const errors = [];
  const version = Number(document.version ?? PARTICLE_PRESET_VERSION);
  if (!Number.isInteger(version) || version < 1) errors.push(`Unsupported particle preset version “${document.version}”.`);
  else if (version > PARTICLE_PRESET_VERSION) errors.push(`This preset uses version ${version}; this studio supports ${PARTICLE_PRESET_VERSION}.`);
  if (!String(document.label || '').trim()) errors.push('A particle preset needs a label.');
  const params = document.params;
  if (!params || typeof params !== 'object') {
    errors.push('A particle preset needs parameters.');
    return { ok: false, errors };
  }
  const count = Number(params.count);
  if (!Number.isFinite(count) || count < PARTICLE_PRESET_MIN_COUNT || count > PARTICLE_PRESET_MAX_COUNT) {
    errors.push(`Count must be between ${PARTICLE_PRESET_MIN_COUNT} and ${PARTICLE_PRESET_MAX_COUNT}.`);
  }
  if (!MODES.has(Number(params.mode))) errors.push('Mode must be 0, 1, 2 or 3.');
  if (!HEX.test(String(params.colorA || '')) || !HEX.test(String(params.colorB || ''))) {
    errors.push('Preset colours must be #rrggbb.');
  }
  ['size', 'speed', 'spread', 'opacity', 'gravity', 'turbulence', 'rise'].forEach((key) => {
    if (!Number.isFinite(Number(params[key]))) errors.push(`${key} must be a number.`);
  });
  return { ok: errors.length === 0, errors };
}

/** Validated params for `createVfx`, or null. */
export function particlePresetParams(document) {
  return validateParticlePresetDocument(document).ok ? { ...document.params } : null;
}
