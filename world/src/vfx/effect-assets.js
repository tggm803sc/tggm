/**
 * Reusable visual-effect and light-rig assets.
 *
 * Both are plain descriptors captured from live scene objects, so an effect
 * preset or a lighting setup can be saved to the shared catalog and re-applied
 * to another scene, character or prop without duplicating editor code.
 */
import * as THREE from 'three';
import { newId, registerObject } from '../core/state.js';
import { view } from '../core/scene.js';
import { createVfx, validateParticleParams, VFX_PRESETS } from './particles.js';
import { createLight, LIGHT_TYPES } from '../create/lights.js';
import { LIGHT_RIG_FORMAT, LIGHT_RIG_VERSION } from '../core/contracts.js';

export const EFFECT_ASSET_FORMAT = 'tgg-effect';
export { LIGHT_RIG_FORMAT, LIGHT_RIG_VERSION };
export const EFFECT_ASSET_VERSION = 1;

/* ------------------------------------------------------------------ *
 * Effects
 * ------------------------------------------------------------------ */

export function createEffectAsset(points, { name } = {}) {
  const meta = points?.userData?.vfx;
  if (!meta) return { ok: false, message: 'Select a particle effect first.' };
  const params = { ...VFX_PRESETS[meta.preset], ...meta.params };
  return {
    ok: true,
    payload: {
      format: EFFECT_ASSET_FORMAT,
      version: EFFECT_ASSET_VERSION,
      name: name || points.name || `${VFX_PRESETS[meta.preset]?.label || 'Effect'} Asset`,
      preset: meta.preset,
      params: Object.fromEntries(Object.entries(params).filter(([key]) => key !== 'label')),
      transform: {
        position: points.position.toArray(),
        rotation: points.rotation.toArray().slice(0, 3),
        scale: points.scale.x,
      },
    },
  };
}

export function validateEffectAsset(payload) {
  const errors = [];
  if (!payload || payload.format !== EFFECT_ASSET_FORMAT) return { ok: false, errors: ['This is not a TGG effect asset.'] };
  if (!VFX_PRESETS[payload.preset]) errors.push(`Unknown effect preset “${payload.preset}”.`);
  errors.push(...validateParticleParams(payload.params || {}).errors);
  return { ok: errors.length === 0, errors };
}

/** Rebuild an effect from an asset payload, optionally at a new position. */
export function effectFromAsset(payload, { position = null } = {}) {
  const check = validateEffectAsset(payload);
  if (!check.ok) return null;
  const points = createVfx(payload.preset, payload.params || {});
  const transform = payload.transform || {};
  points.name = payload.name || points.name;
  points.userData.assetName = payload.name || null;
  if (Array.isArray(transform.position)) points.position.fromArray(transform.position);
  if (Array.isArray(transform.rotation)) points.rotation.set(transform.rotation[0] || 0, transform.rotation[1] || 0, transform.rotation[2] || 0);
  if (Number.isFinite(Number(transform.scale))) points.scale.setScalar(Number(transform.scale));
  if (position) points.position.fromArray(position);
  return points;
}

/* ------------------------------------------------------------------ *
 * Light rigs
 * ------------------------------------------------------------------ */

function describeLight(light) {
  const shadow = light.castShadow && light.shadow ? light.shadow.mapSize.x : null;
  return {
    type: light.userData?.light?.type || (light.isSpotLight ? 'spot' : light.isPointLight ? 'point' : light.isDirectionalLight ? 'directional' : light.isHemisphereLight ? 'hemisphere' : 'ambient'),
    name: light.name,
    color: `#${light.color?.getHexString?.() || 'ffffff'}`,
    groundColor: light.isHemisphereLight ? `#${light.groundColor.getHexString()}` : null,
    intensity: light.intensity,
    position: light.position.toArray(),
    rotation: light.rotation.toArray().slice(0, 3),
    distance: 'distance' in light ? light.distance : null,
    angle: 'angle' in light ? light.angle : null,
    penumbra: 'penumbra' in light ? light.penumbra : null,
    castShadow: !!light.castShadow,
    shadowMapSize: shadow,
  };
}

export function createLightRigAsset(lights, { name } = {}) {
  const list = (Array.isArray(lights) ? lights : [lights]).filter((light) => light?.isLight);
  if (!list.length) return { ok: false, message: 'Select one or more lights first.' };
  return {
    ok: true,
    payload: {
      format: LIGHT_RIG_FORMAT,
      version: LIGHT_RIG_VERSION,
      name: name || `${list.length}-light rig`,
      lights: list.map(describeLight),
    },
  };
}

export function validateLightRig(payload) {
  const errors = [];
  if (!payload || payload.format !== LIGHT_RIG_FORMAT) return { ok: false, errors: ['This is not a TGG light rig.'] };
  const version = Number(payload.version ?? LIGHT_RIG_VERSION);
  if (!Number.isInteger(version) || version < 1) {
    errors.push(`Unsupported light-rig version “${payload.version}”.`);
  } else if (version > LIGHT_RIG_VERSION) {
    errors.push(`This light rig uses version ${version}; this studio supports version ${LIGHT_RIG_VERSION}.`);
  }
  if (!Array.isArray(payload.lights) || !payload.lights.length) errors.push('Light rig has no lights.');
  (payload.lights || []).forEach((light, index) => {
    if (!LIGHT_TYPES[light.type]) errors.push(`Light ${index + 1} has unknown type “${light.type}”.`);
    if (!/^#[0-9a-f]{6}$/i.test(light.color || '')) errors.push(`Light ${index + 1} needs a #rrggbb colour.`);
    if (!Array.isArray(light.position) || light.position.length !== 3) errors.push(`Light ${index + 1} needs a position.`);
    if (!Number.isFinite(Number(light.intensity)) || Number(light.intensity) < 0) errors.push(`Light ${index + 1} intensity must be zero or more.`);
  });
  return { ok: errors.length === 0, errors };
}

/** Add the rig's lights to the scene. Returns the created lights. */
export function applyLightRig(payload, { offset = null } = {}) {
  const check = validateLightRig(payload);
  if (!check.ok) return { ok: false, message: check.errors[0], lights: [] };
  const lights = payload.lights.map((entry) => {
    const light = createLight(entry.type, {
      name: entry.name,
      color: entry.color,
      intensity: entry.intensity,
      position: entry.position,
      castShadow: entry.castShadow,
      distance: entry.distance ?? undefined,
      angle: entry.angle ?? undefined,
      penumbra: entry.penumbra ?? undefined,
      groundColor: entry.groundColor || undefined,
    });
    if (light.isHemisphereLight && entry.groundColor) light.groundColor.set(entry.groundColor);
    if (Array.isArray(entry.rotation)) light.rotation.set(entry.rotation[0] || 0, entry.rotation[1] || 0, entry.rotation[2] || 0);
    if (entry.shadowMapSize && light.shadow) {
      light.shadow.mapSize.set(entry.shadowMapSize, entry.shadowMapSize);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
    if (offset) light.position.add(new THREE.Vector3().fromArray(offset));
    light.userData.id = light.userData.id || newId('light');
    view.world.add(light);
    registerObject(light);
    return light;
  });
  return { ok: true, lights, message: `Added ${lights.length} light${lights.length === 1 ? '' : 's'}.` };
}
