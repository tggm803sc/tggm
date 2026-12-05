import { upsertTrackKey } from './track-key.js';

/**
 * VFX timeline track (W3-25).
 *
 * A VFX track targets one particle system parameter. Tracks use the normal clip
 * keyframe shape with `path: 'vfx:<param>'`, so selection, copying, easing and
 * playback work without a parallel timeline format.
 */
export const VFX_UNIFORMS = Object.freeze({
  opacity: 'uOpacity',
  emission: 'uEmission',
  size: 'uSize',
  speed: 'uSpeed',
  spread: 'uSpread',
  gravity: 'uGravity',
  turbulence: 'uTurbulence',
  rise: 'uRise',
});
export const VFX_TRACK_PARAMS = Object.freeze(Object.keys(VFX_UNIFORMS));
export const VFX_TRACK_RANGES = Object.freeze({
  opacity: { min: 0, max: 1, step: 0.01 },
  emission: { min: 0, max: 3, step: 0.05 },
  size: { min: 0.5, max: 40, step: 0.5 },
  speed: { min: 0.02, max: 2, step: 0.01 },
  spread: { min: 0.2, max: 8, step: 0.1 },
  gravity: { min: -2, max: 3, step: 0.05 },
  turbulence: { min: 0, max: 2, step: 0.02 },
  rise: { min: -1, max: 5, step: 0.05 },
});

export function createVfxTrack({ targetId, param, keys = [] } = {}) {
  if (!targetId) return { ok: false, message: 'A VFX track needs a target.' };
  if (!VFX_TRACK_PARAMS.includes(param)) return { ok: false, message: `Unknown VFX parameter “${param}”.` };
  if (!Array.isArray(keys) || keys.length === 0) return { ok: false, message: 'A VFX track needs at least one key.' };
  const clean = [];
  for (const key of keys) {
    const t = Number(key?.t);
    const v = Number(key?.v);
    if (!Number.isFinite(t) || t < 0) return { ok: false, message: 'VFX keys need a non-negative time.' };
    if (!Number.isFinite(v)) return { ok: false, message: 'VFX keys need numeric values.' };
    clean.push({ t, v, ...(key.ease ? { ease: key.ease } : {}) });
  }
  clean.sort((a, b) => a.t - b.t);
  return { ok: true, track: { targetId, path: `vfx:${param}`, keys: clean } };
}

/** Clamp a value to the parameter's editing range. */
export function clampVfxValue(param, value) {
  const range = VFX_TRACK_RANGES[param];
  const number = Number(value);
  if (!range || !Number.isFinite(number)) return null;
  return Math.min(range.max, Math.max(range.min, number));
}

/**
 * Insert, replace or remove a key on a `vfx:<param>` track without touching
 * scene state, so both the timeline and tests can use it.
 */
export function upsertVfxTrackKey(tracks, { targetId, param, value, time, remove = false } = {}) {
  if (!targetId) return { ok: false, message: 'Select a particle system first.' };
  if (!VFX_TRACK_PARAMS.includes(param)) return { ok: false, message: `Unknown VFX parameter “${param}”.` };
  const result = upsertTrackKey(tracks, {
    targetId,
    path: `vfx:${param}`,
    value,
    time,
    remove,
    normalize: (entry) => clampVfxValue(param, entry),
    label: `${param} VFX`,
    noun: 'VFX key',
    invalidMessage: 'Enter a valid VFX value.',
  });
  return result.ok && !remove ? { ...result, clamped: result.value } : result;
}

/** Apply a sampled VFX value; returns false when the target is not a particle system. */
export function applyVfxTrackValue(target, path, value) {
  if (!target?.isPoints || !target.material?.uniforms || !target.userData?.vfx) return false;
  const param = String(path || '').startsWith('vfx:') ? path.slice(4) : '';
  const uniform = VFX_UNIFORMS[param];
  if (!uniform || !Number.isFinite(Number(value))) return false;
  target.material.uniforms[uniform].value = Number(value);
  target.userData.vfx.params[param] = Number(value);
  return true;
}
