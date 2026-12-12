/**
 * Scene lights created by the user (separate from the environment's key, fill
 * and rim rig). Lights are ordinary scene nodes with stable ids, so they are
 * selected in the outliner, transformed with TransformControls, serialized by
 * the project model and restored by the existing light instantiation path.
 */
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { commit, newId, registerObject, setSelection } from '../core/state.js';
import { view } from '../core/scene.js';
import { validateTextureDataUrl } from './materials.js';
import { applyShadowSettings, shadowSettings } from './shadow-settings.js';

export const LIGHT_TYPES = {
  directional: { label: 'Directional', icon: '☀', kind: 'DirectionalLight', intensity: 2.2, shadow: true },
  point: { label: 'Point', icon: '●', kind: 'PointLight', intensity: 24, shadow: true },
  spot: { label: 'Spot', icon: '◒', kind: 'SpotLight', intensity: 30, shadow: true },
  rectArea: { label: 'Area', icon: '▭', kind: 'RectAreaLight', intensity: 6, shadow: false },
  ambient: { label: 'Ambient', icon: '◌', kind: 'AmbientLight', intensity: 0.6, shadow: false },
  hemisphere: { label: 'Hemisphere', icon: '◍', kind: 'HemisphereLight', intensity: 0.8, shadow: false },
};

export const LIGHT_LIBRARY = Object.entries(LIGHT_TYPES).map(([id, def]) => ({ id, ...def }));

export const SPOT_COOKIE_LIMITS = Object.freeze({ maxDimension: 2048, maxEncodedBytes: 8 * 1024 * 1024 });

let rectAreaReady = false;

/** RectAreaLight needs its LTC lookup tables before the first render. */
export function ensureRectAreaLightSupport() {
  if (rectAreaReady) return true;
  try {
    RectAreaLightUniformsLib.init();
    rectAreaReady = true;
  } catch (err) {
    console.warn('[TGG] RectAreaLight uniforms failed', err);
    rectAreaReady = false;
  }
  return rectAreaReady;
}

export function rectAreaLightSupportReport() {
  return {
    initialized: rectAreaReady,
    type: 'RectAreaLight',
    shadows: false,
    note: 'Area lights light MeshStandardMaterial and MeshPhysicalMaterial; they do not cast shadows.',
  };
}

const areaSize = (value) => THREE.MathUtils.clamp(Number.isFinite(Number(value)) ? Number(value) : 1, 0.1, 20);

function shadowReady(light, settings) {
  if (!light?.shadow) return;
  applyShadowSettings(light, settings || {});
}

/**
 * Create a light without adding it to the scene. `shadow` accepts a shadow
 * descriptor (see create/shadow-settings.js); `cookie` accepts `{ dataUrl,
 * name }` for spot lights.
 */
export function createLight(type = 'point', {
  name,
  color,
  intensity,
  position,
  castShadow,
  distance,
  angle,
  penumbra,
  id,
  skyColor,
  groundColor,
  width,
  height,
  shadow,
  shadowMapSize,
  cookie,
} = {}) {
  const def = LIGHT_TYPES[type] || LIGHT_TYPES.point;
  const canvas = view.controls?.target || new THREE.Vector3(0, 1, 0);
  let light;
  switch (def.kind) {
    case 'DirectionalLight':
      light = new THREE.DirectionalLight(color || '#fff3e0', intensity ?? def.intensity);
      light.position.set(...(position || [5, 8, 5]));
      break;
    case 'SpotLight':
      light = new THREE.SpotLight(
        color || '#ffe3b3',
        intensity ?? def.intensity,
        distance ?? 0,
        angle ?? Math.PI / 6,
        penumbra ?? 0.3,
        2,
      );
      light.position.set(...(position || [3, 5, 3]));
      light.target.position.set(0, 0.5, 0);
      break;
    case 'RectAreaLight':
      ensureRectAreaLightSupport();
      light = new THREE.RectAreaLight(color || '#ffffff', intensity ?? def.intensity, width ?? 2, height ?? 1);
      light.position.set(...(position || [0, 3.2, 0]));
      light.lookAt(canvas.x, canvas.y ?? 0.8, canvas.z);
      break;
    case 'AmbientLight':
      light = new THREE.AmbientLight(color || '#bcd4ff', intensity ?? def.intensity);
      break;
    case 'HemisphereLight':
      light = new THREE.HemisphereLight(
        color || skyColor || '#bcd4ff',
        groundColor || '#1a1410',
        intensity ?? def.intensity,
      );
      break;
    case 'PointLight':
    default:
      light = new THREE.PointLight(color || '#ffd9a0', intensity ?? def.intensity, distance ?? 18, 2);
      light.position.set(...(position || [canvas.x + 1.4, 2.4, canvas.z + 1.2]));
      break;
  }
  light.name = name || `${def.label} Light`;
  light.userData.id = id || newId('light');
  light.userData.light = { kind: def.kind, type };
  light.castShadow = castShadow ?? def.shadow;
  if (light.castShadow) shadowReady(light, shadow || (shadowMapSize ? { mapSize: shadowMapSize } : undefined));
  if (light.isSpotLight && cookie?.dataUrl) setSpotCookie(light, cookie.dataUrl, { name: cookie.name });
  return light;
}

export function addLight(type = 'point', options = {}) {
  const light = createLight(type, options);
  view.world.add(light);
  registerObject(light);
  setSelection([light]);
  commit(`Add ${light.name}`);
  return light;
}

/* ------------------------------------------------------------------ *
 * Spot-light cookies
 * ------------------------------------------------------------------ */

/** Project an image through a spot light (`SpotLight.map`). */
export function setSpotCookie(light, dataUrl, { name = 'Spot cookie' } = {}) {
  if (!light?.isSpotLight) return { ok: false, message: 'Select a spot light first.' };
  const check = validateTextureDataUrl(dataUrl, 'cookie');
  if (!check.ok) return { ok: false, message: check.errors[0], errors: check.errors };
  if ((check.info?.width || 0) > SPOT_COOKIE_LIMITS.maxDimension || (check.info?.height || 0) > SPOT_COOKIE_LIMITS.maxDimension) {
    return { ok: false, message: `A spot cookie is limited to ${SPOT_COOKIE_LIMITS.maxDimension}px per side.` };
  }
  const texture = typeof document !== 'undefined' ? new THREE.TextureLoader().load(dataUrl) : new THREE.Texture();
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.dataUrl = dataUrl;
  light.map?.dispose?.();
  light.map = texture;
  light.userData.cookie = {
    name,
    dataUrl,
    width: check.info?.width ?? null,
    height: check.info?.height ?? null,
  };
  return { ok: true, message: `Projected cookie applied to ${light.name}.` };
}

export function clearSpotCookie(light) {
  if (!light?.isSpotLight) return { ok: false, message: 'Select a spot light first.' };
  if (!light.map && !light.userData?.cookie) return { ok: false, message: 'This spot light has no cookie.' };
  light.map?.dispose?.();
  light.map = null;
  delete light.userData.cookie;
  return { ok: true, message: 'Projected cookie removed.' };
}

export function spotCookieInfo(light) {
  const cookie = light?.userData?.cookie;
  if (!light?.isSpotLight || !cookie) return { hasCookie: false, name: null, width: null, height: null };
  return { hasCookie: true, name: cookie.name, width: cookie.width ?? null, height: cookie.height ?? null };
}

/* ------------------------------------------------------------------ *
 * Live edits
 * ------------------------------------------------------------------ */

export function applyLightSettings(light, patch = {}) {
  if (!light?.isLight) return null;
  if (patch.color != null) light.color.set(patch.color);
  if (patch.intensity != null) light.intensity = Math.max(0, Number(patch.intensity) || 0);
  if (patch.distance != null && 'distance' in light) light.distance = Math.max(0, Number(patch.distance) || 0);
  if (patch.angle != null && 'angle' in light) light.angle = THREE.MathUtils.clamp(Number(patch.angle) || 0.5, 0.05, Math.PI / 2);
  if (patch.penumbra != null && 'penumbra' in light) light.penumbra = THREE.MathUtils.clamp(Number(patch.penumbra) || 0, 0, 1);
  if (patch.groundColor != null && light.isHemisphereLight) light.groundColor.set(patch.groundColor);
  if (patch.width != null && light.isRectAreaLight) light.width = areaSize(patch.width);
  if (patch.height != null && light.isRectAreaLight) light.height = areaSize(patch.height);
  if (patch.castShadow != null) {
    light.castShadow = !!patch.castShadow;
    if (light.castShadow) shadowReady(light);
  }
  if (light.shadow) {
    if (patch.shadow) applyShadowSettings(light, patch.shadow);
    else if (patch.shadowMapSize != null) {
      applyShadowSettings(light, { ...shadowSettings(light), mapSize: patch.shadowMapSize });
    }
  }
  return light;
}
