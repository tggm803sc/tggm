/**
 * Shadow settings for user lights.
 *
 * A light's shadow is a map plus a projection camera. This module turns that
 * state into a small, validated descriptor (map size, bias, normal bias, radius,
 * cascade count and split lambda, orthographic extent and depth) so it can be
 * saved with the project, edited in the inspector and read by a host or an
 * exporter. Three.js renders one shadow map per light; the cascade splits are
 * authored for engines that read them and are reported as data, not rendered as
 * extra passes.
 */

export const SHADOW_DEFAULTS = Object.freeze({
  mapSize: 1024,
  bias: -0.0004,
  normalBias: 0,
  radius: 1,
  cascades: 1,
  splitLambda: 0.5,
  extent: 8,
  near: 0.5,
  far: 40,
});

export const SHADOW_LIMITS = Object.freeze({
  mapSize: [256, 4096],
  bias: [-0.01, 0.01],
  normalBias: [0, 1],
  radius: [0, 10],
  cascades: [1, 4],
  splitLambda: [0, 1],
  extent: [0.5, 100],
  near: [0.01, 10],
  far: [1, 200],
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value)));
const round = (value, places = 3) => Math.round(Number(value) * 10 ** places) / 10 ** places;

/** Live light → plain descriptor; null for lights without a shadow map. */
export function shadowSettings(light) {
  if (!light?.shadow) return null;
  const camera = light.shadow.camera || {};
  const extent = Number.isFinite(camera.right)
    ? Math.max(Math.abs(camera.right), Math.abs(camera.left ?? -camera.right))
    : SHADOW_DEFAULTS.extent;
  return {
    mapSize: light.shadow.mapSize?.x ?? SHADOW_DEFAULTS.mapSize,
    bias: round(light.shadow.bias ?? SHADOW_DEFAULTS.bias, 4),
    normalBias: round(light.shadow.normalBias ?? 0, 3),
    radius: round(light.shadow.radius ?? 1, 3),
    cascades: light.userData?.shadowCascades ?? SHADOW_DEFAULTS.cascades,
    splitLambda: round(light.userData?.shadowSplitLambda ?? SHADOW_DEFAULTS.splitLambda, 3),
    extent: round(extent, 2),
    near: round(camera.near ?? SHADOW_DEFAULTS.near, 3),
    far: round(camera.far ?? SHADOW_DEFAULTS.far, 2),
  };
}

export function validateShadowSettings(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, errors: ['Shadow settings are missing.'] };
  }
  const errors = [];
  const mapSize = Number(payload.mapSize ?? SHADOW_DEFAULTS.mapSize);
  if (
    !Number.isInteger(mapSize) ||
    mapSize < SHADOW_LIMITS.mapSize[0] ||
    mapSize > SHADOW_LIMITS.mapSize[1] ||
    (mapSize & (mapSize - 1)) !== 0
  ) {
    errors.push(`Shadow map size must be a power of two between ${SHADOW_LIMITS.mapSize[0]} and ${SHADOW_LIMITS.mapSize[1]}.`);
  }
  for (const key of ['bias', 'normalBias', 'radius', 'splitLambda', 'extent', 'near', 'far']) {
    if (payload[key] == null) continue;
    const value = Number(payload[key]);
    const [min, max] = SHADOW_LIMITS[key];
    if (!Number.isFinite(value) || value < min || value > max) {
      errors.push(`${key} must be a number between ${min} and ${max}.`);
    }
  }
  const cascades = Number(payload.cascades ?? SHADOW_DEFAULTS.cascades);
  if (!Number.isInteger(cascades) || cascades < SHADOW_LIMITS.cascades[0] || cascades > SHADOW_LIMITS.cascades[1]) {
    errors.push(`cascades must be an integer between ${SHADOW_LIMITS.cascades[0]} and ${SHADOW_LIMITS.cascades[1]}.`);
  }
  const near = Number(payload.near ?? SHADOW_DEFAULTS.near);
  const far = Number(payload.far ?? SHADOW_DEFAULTS.far);
  if (Number.isFinite(near) && Number.isFinite(far) && far <= near) errors.push('Shadow far must be greater than near.');
  return { ok: errors.length === 0, errors };
}

/** Clamp a descriptor into the supported range (used before applying). */
export function normalizeShadowSettings(payload = {}) {
  const source = payload && typeof payload === 'object' ? payload : {};
  const mapSize = Math.round(Number(source.mapSize ?? SHADOW_DEFAULTS.mapSize) || SHADOW_DEFAULTS.mapSize);
  const near = clamp(source.near ?? SHADOW_DEFAULTS.near, ...SHADOW_LIMITS.near);
  const far = clamp(source.far ?? SHADOW_DEFAULTS.far, ...SHADOW_LIMITS.far);
  return {
    mapSize: 2 ** Math.round(Math.log2(clamp(mapSize, ...SHADOW_LIMITS.mapSize))),
    bias: clamp(source.bias ?? SHADOW_DEFAULTS.bias, ...SHADOW_LIMITS.bias),
    normalBias: clamp(source.normalBias ?? 0, ...SHADOW_LIMITS.normalBias),
    radius: clamp(source.radius ?? 1, ...SHADOW_LIMITS.radius),
    cascades: Math.round(clamp(source.cascades ?? 1, ...SHADOW_LIMITS.cascades)),
    splitLambda: clamp(source.splitLambda ?? 0.5, ...SHADOW_LIMITS.splitLambda),
    extent: clamp(source.extent ?? SHADOW_DEFAULTS.extent, ...SHADOW_LIMITS.extent),
    near,
    far: Math.max(near + 0.1, far),
  };
}

/** Apply a descriptor to a live light's shadow map and projection camera. */
export function applyShadowSettings(light, payload = {}) {
  if (!light?.shadow) return null;
  const settings = normalizeShadowSettings(payload);
  light.shadow.mapSize.set(settings.mapSize, settings.mapSize);
  light.shadow.bias = settings.bias;
  light.shadow.normalBias = settings.normalBias;
  light.shadow.radius = settings.radius;
  const camera = light.shadow.camera;
  if (camera?.isOrthographicCamera) {
    camera.left = -settings.extent;
    camera.right = settings.extent;
    camera.top = settings.extent;
    camera.bottom = -settings.extent;
    camera.near = settings.near;
    camera.far = settings.far;
    camera.updateProjectionMatrix?.();
  } else if (camera?.isPerspectiveCamera) {
    camera.near = settings.near;
    camera.far = settings.far;
    camera.updateProjectionMatrix?.();
  }
  light.userData.shadowCascades = settings.cascades;
  light.userData.shadowSplitLambda = settings.splitLambda;
  light.shadow.map?.dispose?.();
  light.shadow.map = null;
  return settings;
}

/** Practical split scheme: `lambda` blends the logarithmic and uniform splits. */
export function cascadeSplits({ cascades = 1, splitLambda = 0.5, near = SHADOW_DEFAULTS.near, far = SHADOW_DEFAULTS.far } = {}) {
  const count = Math.round(clamp(cascades, ...SHADOW_LIMITS.cascades));
  const lambda = clamp(splitLambda, ...SHADOW_LIMITS.splitLambda);
  const start = Math.max(0.01, Number(near) || SHADOW_DEFAULTS.near);
  const end = Math.max(start + 0.1, Number(far) || SHADOW_DEFAULTS.far);
  const splits = [];
  for (let index = 1; index <= count; index += 1) {
    const ratio = index / count;
    const logarithmic = start * (end / start) ** ratio;
    const uniform = start + (end - start) * ratio;
    splits.push(round(lambda * logarithmic + (1 - lambda) * uniform, 3));
  }
  return splits;
}

/** Diagnostics-friendly shadow report for a light or host panel. */
export function shadowReport(light) {
  const settings = shadowSettings(light);
  if (!settings) {
    return { castShadow: false, mapSize: null, cascades: 0, splits: [], renderedCascades: 0, note: 'This light does not cast shadows.' };
  }
  return {
    castShadow: !!light.castShadow,
    ...settings,
    splits: cascadeSplits(settings),
    renderedCascades: light.castShadow ? 1 : 0,
    note: 'The viewport renders one shadow map per light; cascade splits are saved for engines that consume them.',
  };
}
