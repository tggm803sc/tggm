/**
 * TGG Reality Engine — surfaces.
 *
 * One library of physically based finishes for everything the reality layer
 * adds, plus the controller that lets rain reach the road.
 *
 * The textures are the six CC0-1.0 Poly Haven sets already shipped with the
 * world (`src/world/assets/2026`, web copies under `public/assets/2026/web`)
 * and loaded through `game/street-kit.js`, so the Reality Engine decodes and
 * uploads nothing twice.
 *
 * Wetness is a material response, not a decal: darkening the base colour,
 * dropping roughness and lifting metalness is what makes asphalt reflect a red
 * shop sign the way wet asphalt does. Base values are captured once so the road
 * can dry again without drift after many rain cycles.
 */
import * as THREE from 'three';
import { pbr } from '../game/street-kit.js';
import { roadWetTargets } from './travel-wet-response.mjs';

const cache = new Map();

function surface(key, factory) {
  if (cache.has(key)) return cache.get(key);
  const created = factory();
  cache.set(key, created);
  return created;
}

/**
 * Smooth trim stone for window surrounds, sills, lintels and copings.
 * Slightly warm, matte, and shared by every instance in the district.
 */
export function stoneTrim() {
  return surface('stone', () => new THREE.MeshStandardMaterial({
    color: '#9a9284',
    roughness: 0.86,
    metalness: 0.03,
  }));
}

/** Painted steel for mullions, door frames and brackets on glass stock. */
export function metalTrim() {
  return surface('metal-trim', () => new THREE.MeshStandardMaterial({
    color: '#2b3138',
    roughness: 0.52,
    metalness: 0.55,
  }));
}

/** Recessed timber door: one material for the whole door unit. */
export function doorTimber() {
  return surface('door-timber', () => new THREE.MeshStandardMaterial({
    color: '#3a2a20',
    roughness: 0.74,
    metalness: 0.08,
  }));
}

/** Bark for the planting layer. */
export function bark() {
  return surface('bark', () => new THREE.MeshStandardMaterial({
    color: '#4a3a2c',
    roughness: 0.95,
    metalness: 0.02,
  }));
}

/** Leaf mass. Two tones are picked per instance with `instanceColor`. */
export function leaf() {
  return surface('leaf', () => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    metalness: 0,
    vertexColors: false,
  }));
}

/** Kerbside planting in a window box or planter. */
export function planterLeaf() {
  return surface('planter-leaf', () => new THREE.MeshStandardMaterial({
    color: '#33513a',
    roughness: 0.92,
    metalness: 0,
  }));
}

/** Terracotta / stained timber window box. */
export function planterBox() {
  return surface('planter-box', () => new THREE.MeshStandardMaterial({
    color: '#5a3b2c',
    roughness: 0.88,
    metalness: 0.02,
  }));
}

/** Rain ripple: unlit, additive, no depth write. */
export function splashMaterial() {
  return surface('splash', () => new THREE.MeshBasicMaterial({
    color: '#cfe0f0',
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    side: THREE.DoubleSide,
  }));
}

/**
 * Asphalt for a wet street. Prefers the shipped `asphalt_02` PBR set; in a
 * headless test run `pbr()` returns an untextured material, which is correct —
 * tests measure geometry, not pixels.
 */
export function wetAsphalt(repeat = [24, 24], { anisotropy = 4, ao = true } = {}) {
  return surface(`wet-asphalt:${repeat.join('x')}:${anisotropy}:${ao}`, () => {
    const made = pbr('asphalt', repeat, { roughness: 1, metalness: 0.04, anisotropy, ao });
    made.color.set('#d8d8d8');
    return made;
  });
}

/** Remember the dry response of a material exactly once. */
function dryState(material) {
  if (!material) return null;
  if (!material.userData.__dry) {
    material.userData.__dry = {
      color: material.color?.clone?.() || null,
      roughness: Number.isFinite(material.roughness) ? material.roughness : null,
      metalness: Number.isFinite(material.metalness) ? material.metalness : null,
      envMapIntensity: Number.isFinite(material.envMapIntensity) ? material.envMapIntensity : null,
    };
  }
  return material.userData.__dry;
}

/**
 * Apply a wetness level (0 dry … 1 standing water) to a list of materials.
 * Returns the level actually applied so callers can avoid redundant work.
 */
export function applyWetness(materials = [], wetness = 0, { surface = true, reflection = true } = {}) {
  const wet = Math.max(0, Math.min(1, Number(wetness) || 0));
  materials.forEach((material) => {
    const dry = dryState(material);
    if (!dry) return;
    const targets = roadWetTargets(material);
    // The session owns the road's dry/wet colour, roughness and metalness
    // (`refreshWeather` → `applyRoadWetness`). The reality layer may only add
    // the reflection lift, so the two never write different numbers into the
    // same material on the same frame.
    if (surface && dry.color && material.color?.isColor) {
      // Wet asphalt is darker and slightly cooler; 0.62 is the floor that still
      // reads as asphalt rather than a black hole under a streetlight.
      material.color.copy(dry.color).multiplyScalar(1 - targets.darken * wet);
    }
    if (surface && dry.roughness !== null) {
      // Dry 0.96 → wet 0.34: the whole point of the layer.
      material.roughness = dry.roughness - (dry.roughness - targets.roughness) * wet;
    }
    if (surface && dry.metalness !== null) {
      material.metalness = dry.metalness + (targets.metalness - dry.metalness) * wet;
    }
    if (reflection && dry.envMapIntensity !== null) {
      material.envMapIntensity = dry.envMapIntensity + (targets.envMapIntensity - dry.envMapIntensity) * wet;
    }
    material.needsUpdate = false;
  });
  return wet;
}

/** Test hook: how many surfaces this module has built. */
export function surfaceCount() {
  return cache.size;
}

/** Test hook: release every cached surface (a new session rebuilds them). */
export function clearSurfaces() {
  cache.forEach((material) => material.dispose?.());
  cache.clear();
}
