import { upsertTrackKey } from './track-key.js';

/**
 * Shader-graph timeline binding (W3-29).
 *
 * A `shader:<uniform>` track drives a live ShaderMaterial created by the shader
 * graph editor. Values reuse the normal timeline keyframe format, so seeking,
 * playback and easing work without a parallel animation system.
 */
export const SHADER_TRACK_PARAMS = Object.freeze(['opacity', 'time']);
export const SHADER_TRACK_RANGES = Object.freeze({
  opacity: { min: 0, max: 1, step: 0.01 },
  time: { min: 0, max: 60, step: 0.1 },
});
export const SHADER_TRACK_UNIFORMS = Object.freeze({
  opacity: 'uOpacity',
  time: 'uTime',
});

function clampShaderValue(param, value) {
  const range = SHADER_TRACK_RANGES[param];
  const number = Number(value);
  if (!range || !Number.isFinite(number)) return null;
  return Math.min(range.max, Math.max(range.min, number));
}

/** Insert, replace or remove a key on a `shader:<param>` track. */
export function upsertShaderTrackKey(tracks, { targetId, param, value, time, remove = false } = {}) {
  if (!targetId) return { ok: false, message: 'Select a shader mesh first.' };
  if (!SHADER_TRACK_PARAMS.includes(param)) return { ok: false, message: `Unknown shader parameter “${param}”.` };
  const result = upsertTrackKey(tracks, {
    targetId,
    path: `shader:${param}`,
    value,
    time,
    remove,
    normalize: (entry) => clampShaderValue(param, entry),
    label: `${param} shader`,
    noun: 'shader key',
    invalidMessage: 'Enter a valid shader value.',
  });
  return result.ok && !remove ? { ...result, clamped: result.value } : result;
}

/** Apply a sampled shader value; false means the target has no live graph. */
export function applyShaderTrackValue(target, path, value) {
  const material = target?.material;
  if (!material?.isShaderMaterial || !material.userData?.shaderGraph) return false;
  const param = String(path || '').startsWith('shader:') ? path.slice(7) : '';
  const uniform = SHADER_TRACK_UNIFORMS[param];
  if (!uniform || !material.uniforms?.[uniform] || !Number.isFinite(Number(value))) return false;
  material.uniforms[uniform].value = Number(value);
  return true;
}
