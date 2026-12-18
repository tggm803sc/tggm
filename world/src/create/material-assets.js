/**
 * Reusable PBR material assets.
 *
 * A material asset is a plain descriptor (no Three objects, no live textures),
 * so it can live in the shared asset catalog, be copied between projects and be
 * applied to props, scanned meshes, terrain or every mesh inside a group. Image
 * maps stay as data URLs exactly like the per-object material descriptors that
 * project saves already use.
 */
import * as THREE from 'three';
import {
  MATERIAL_PRESETS,
  PHYSICAL_LIMITS,
  describeMaterial,
  makeMaterial,
  updateMaterialFromDesc,
  validateTextureSlots,
} from './materials.js';

export const MATERIAL_ASSET_FORMAT = 'tgg-material';
export const MATERIAL_ASSET_VERSION = 1;

const HEX = /^#[0-9a-f]{6}$/i;

function clamp01(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : fallback;
}

/* ------------------------------------------------------------------ *
 * Procedural materials
 * ------------------------------------------------------------------ */

function lcg(seed = 1) {
  let state = (Math.floor(seed) || 1) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const PROCEDURAL_STYLES = {
  marble: { label: 'Veined Marble', base: '#e9e5da', accent: '#8d929b', roughness: [0.12, 0.3], metalness: [0.0, 0.06] },
  wood: { label: 'Grain Wood', base: '#6b4526', accent: '#2f1d10', roughness: [0.55, 0.78], metalness: [0.0, 0.02] },
  rust: { label: 'Rusted Steel', base: '#8a4a24', accent: '#31211a', roughness: [0.62, 0.92], metalness: [0.35, 0.75] },
  sandstone: { label: 'Sandstone', base: '#c9a777', accent: '#8d6d46', roughness: [0.78, 0.98], metalness: [0.0, 0.02] },
  oxidised: { label: 'Oxidised Copper', base: '#4b8f7a', accent: '#b87333', roughness: [0.35, 0.7], metalness: [0.45, 0.9] },
};

const toHex = (color) => `#${color.getHexString()}`;

/**
 * Deterministic material descriptor from a style and seed. The same seed always
 * produces the same colour/roughness/metalness combination, so a procedural
 * material saved as an asset rebuilds identically.
 */
export function proceduralMaterial({ style = 'marble', seed = 1, name } = {}) {
  const def = PROCEDURAL_STYLES[style] || PROCEDURAL_STYLES.marble;
  const rand = lcg(seed);
  const base = new THREE.Color(def.base);
  const accent = new THREE.Color(def.accent);
  const mix = 0.18 + rand() * 0.42;
  const color = base.clone().lerp(accent, mix);
  color.offsetHSL((rand() - 0.5) * 0.03, (rand() - 0.5) * 0.08, 0);
  const roughness = def.roughness[0] + rand() * (def.roughness[1] - def.roughness[0]);
  const metalness = def.metalness[0] + rand() * (def.metalness[1] - def.metalness[0]);
  return {
    kind: 'standard',
    name: name || `${def.label} ${Math.round(seed)}`,
    preset: null,
    color: toHex(color),
    roughness: Math.round(roughness * 100) / 100,
    metalness: Math.round(metalness * 100) / 100,
    emissive: '#000000',
    emissiveIntensity: 1,
    transparent: false,
    opacity: 1,
    flatShading: false,
    wireframe: false,
    side: 'front',
    procedural: { style, seed: Math.round(seed) },
  };
}

export function proceduralStyleList() {
  return Object.entries(PROCEDURAL_STYLES).map(([id, def]) => ({ id, label: def.label }));
}

/* ------------------------------------------------------------------ *
 * Validation and descriptors
 * ------------------------------------------------------------------ */

/** Validate a material descriptor before it is applied or saved. */
export function validateMaterialDescriptor(desc) {
  const errors = [];
  if (!desc || typeof desc !== 'object') return { ok: false, errors: ['Material descriptor is missing.'] };
  if (desc.kind === 'shader') {
    if (!desc.preset || typeof desc.preset !== 'string') errors.push('Shader material needs a preset id.');
    return { ok: errors.length === 0, errors };
  }
  if (desc.kind !== 'standard') errors.push(`Unknown material kind “${desc.kind}”.`);
  if (desc.color != null && !HEX.test(desc.color)) errors.push('Color must be a #rrggbb hex value.');
  for (const key of ['roughness', 'metalness', 'opacity']) {
    if (desc[key] != null && (typeof desc[key] !== 'number' || desc[key] < 0 || desc[key] > 1)) {
      errors.push(`${key} must be a number between 0 and 1.`);
    }
  }
  if (desc.emissive != null && !HEX.test(desc.emissive)) errors.push('Emissive must be a #rrggbb hex value.');
  if (desc.emissiveIntensity != null && (typeof desc.emissiveIntensity !== 'number' || desc.emissiveIntensity < 0)) {
    errors.push('Emissive intensity must be zero or more.');
  }
  for (const [key, [min, max]] of Object.entries(PHYSICAL_LIMITS)) {
    if (desc[key] == null) continue;
    const value = desc[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
      errors.push(`${key} must be a number between ${min} and ${max}.`);
    }
  }
  if (desc.textures) errors.push(...validateTextureSlots(desc.textures).errors);
  return { ok: errors.length === 0, errors };
}

/** Build a reusable asset payload from a live Three material. */
export function createMaterialAsset({ name, material, tags = [] } = {}) {
  const descriptor = describeMaterial(material);
  if (!descriptor) return { ok: false, message: 'Select an object with a material first.' };
  if (material?.userData?.procedural) descriptor.procedural = { ...material.userData.procedural };
  const check = validateMaterialDescriptor(descriptor);
  if (!check.ok) return { ok: false, message: `Material is invalid: ${check.errors[0]}`, errors: check.errors };
  const resolvedName = name || descriptor.name || MATERIAL_PRESETS[descriptor.preset]?.label || 'Material';
  return {
    ok: true,
    payload: {
      format: MATERIAL_ASSET_FORMAT,
      version: MATERIAL_ASSET_VERSION,
      name: resolvedName,
      material: descriptor,
      tags: [...tags, descriptor.kind, descriptor.procedural?.style].filter(Boolean),
    },
  };
}

export function validateMaterialAsset(payload) {
  if (!payload || payload.format !== MATERIAL_ASSET_FORMAT) {
    return { ok: false, errors: ['This is not a TGG material asset.'] };
  }
  const errors = [];
  const version = Number(payload.version ?? MATERIAL_ASSET_VERSION);
  if (!Number.isInteger(version) || version < 1) {
    errors.push(`Unsupported material asset version “${payload.version}”.`);
  } else if (version > MATERIAL_ASSET_VERSION) {
    errors.push(`This material asset uses version ${version}; this studio supports version ${MATERIAL_ASSET_VERSION}.`);
  }
  errors.push(...validateMaterialDescriptor(payload.material).errors);
  return { ok: errors.length === 0, errors };
}

/** Rebuild a Three material from an asset payload. */
export function materialFromAsset(payload) {
  const check = validateMaterialAsset(payload);
  if (!check.ok) return null;
  const desc = payload.material;
  if (desc.kind === 'shader') {
    return null; // Shader assets rebuild through the shader graph module.
  }
  const material = makeMaterial({ ...desc, name: payload.name || desc.name });
  material.userData.asset = { format: MATERIAL_ASSET_FORMAT, version: MATERIAL_ASSET_VERSION, name: payload.name };
  material.userData.procedural = desc.procedural || null;
  return material;
}

function collectMeshes(root) {
  const meshes = [];
  const visit = (object) => {
    if (!object) return;
    if (object.isMesh && !object.userData?.helper) meshes.push(object);
    object.children?.forEach(visit);
  };
  visit(root);
  return meshes;
}

/**
 * Apply a material asset to every mesh under `root` (a mesh, a group, a scanned
 * object, terrain or a whole scene). Each mesh gets its own material instance so
 * later edits stay local to that object.
 */
export function applyMaterialAsset(root, payload, { keepMaps = true } = {}) {
  const base = materialFromAsset(payload);
  if (!base) return { ok: false, message: 'That material asset is invalid.', changed: 0 };
  const meshes = collectMeshes(root);
  if (!meshes.length) {
    base.dispose();
    return { ok: false, message: 'Select a mesh or group to apply the material to.', changed: 0 };
  }
  meshes.forEach((mesh, index) => {
    const material = index === 0 ? base : base.clone();
    material.name = payload.name || base.name;
    if (keepMaps) material.userData.textures = { ...(base.userData.textures || {}) };
    const previous = mesh.material;
    mesh.material = material;
    if (Array.isArray(previous)) previous.forEach((item) => item?.dispose?.());
    else previous?.dispose?.();
    if (Array.isArray(mesh.userData.materials)) mesh.userData.materials = [material.name];
  });
  return {
    ok: true,
    changed: meshes.length,
    message: `Applied “${payload.name || 'material'}” to ${meshes.length} mesh${meshes.length === 1 ? '' : 'es'}.`,
  };
}

/** Edit a live standard material from a descriptor without rebuilding it. */
export function editMaterial(material, desc) {
  if (!material || material.isShaderMaterial) return false;
  updateMaterialFromDesc(material, desc);
  return true;
}
