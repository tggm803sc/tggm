/**
 * TGG Human Reality — character variation system.
 *
 * NPC clothing, hair and accessory variations built from PBR materials over
 * the shared procedural body geometry. Every NPC reads as a distinct person
 * without downloading unique assets: a suit jacket, a hoodie, a work shirt,
 * hair colour and style, all from `pbr-materials.js` presets.
 *
 * Geometry-free variation: the body mesh is shared (instanced), only materials
 * and simple accessory boxes change. This keeps the crowd draw count flat.
 */
import * as THREE from 'three';
import { pbrMaterial, pbrFamily } from '../reality/pbr-materials.js';

/** Canonical clothing presets: material name + colour for each body part. */
export const CLOTHING_PRESETS = Object.freeze({
  'suit-jacket': { body: 'steel-dark', accent: 'brass', shirt: 'plaster', tie: 'steel-dark' },
  'suit-trousers': { body: 'steel-dark', accent: 'brass' },
  'hoodie': { body: 'fabric', accent: 'oak-dark', shirt: 'linen' },
  'hoodie-trousers': { body: 'fabric', accent: 'oak-dark' },
  'work-shirt': { body: 'plaid-cotton', accent: 'leather', shirt: 'plaster' },
  'work-trousers': { body: 'canvas', accent: 'leather' },
  'punk-jacket': { body: 'leather-worn', accent: 'steel-dark', shirt: 'fabric' },
  'punk-trousers': { body: 'leather-worn', accent: 'steel-dark' },
  'dress': { body: 'fabric', accent: 'brass' },
  'cardigan': { body: 'duvet', accent: 'oak-dark', shirt: 'linen' },
  'uniform': { body: 'steel-dark', accent: 'brass', shirt: 'plaster' },
});

/** Hair colour presets mapped to PBR material names. */
export const HAIR_COLOURS = Object.freeze({
  black: { color: 0x1a1a1a, roughness: 0.85, metalness: 0.05 },
  brown: { color: 0x4a352a, roughness: 0.88, metalness: 0.03 },
  'dark-blonde': { color: 0x8b7355, roughness: 0.9, metalness: 0.02 },
  blonde: { color: 0xd4b483, roughness: 0.92, metalness: 0.01 },
  red: { color: 0x7a3b2e, roughness: 0.88, metalness: 0.03 },
  auburn: { color: 0x6b3a2e, roughness: 0.88, metalness: 0.03 },
  grey: { color: 0x9a9a9a, roughness: 0.9, metalness: 0.02 },
  white: { color: 0xf0f0f0, roughness: 0.95, metalness: 0.01 },
  blue: { color: 0x2a3a5f, roughness: 0.85, metalness: 0.0 },
  purple: { color: 0x5a3a7a, roughness: 0.85, metalness: 0.0 },
});

/** Haircut style presets: geometry config for simple procedural hair. */
export const HAIR_STYLES = Object.freeze({
  short: { radius: 0.22, height: 0.3, layers: 1 },
  fade: { radius: 0.18, height: 0.22, layers: 1 },
  crew: { radius: 0.2, height: 0.28, layers: 1 },
  bob: { radius: 0.26, height: 0.35, layers: 2 },
  waves: { radius: 0.26, height: 0.38, layers: 2 },
  curls: { radius: 0.28, height: 0.4, layers: 3 },
  locs: { radius: 0.24, height: 0.42, layers: 3 },
  bun: { radius: 0.24, height: 0.5, layers: 2 },
  none: null,
});

/**
 * Material for a clothing part: looks up the preset and applies colour overrides.
 */
export function clothingMaterial(part, overrides = {}) {
  const preset = CLOTHING_PRESETS[part];
  if (!preset) return null;
  return pbrMaterial(preset.body, overrides);
}

/** Material for a hair colour. */
export function hairMaterial(colourId, overrides = {}) {
  const preset = HAIR_COLOURS[colourId];
  if (!preset) return pbrMaterial('fabric', { color: 0x4a352a });
  return pbrMaterial('fabric', { ...preset, ...overrides });
}

/**
 * Build a simple procedural hair shape: stacked spheres/cylinders around the
 * head position. Returns a Group with `castShadow`/`receiveShadow` set.
 */
export function buildHair({ style = 'short', colourId = 'brown', x = 0, y = 1.6, z = 0 } = {}) {
  const config = HAIR_STYLES[style];
  if (!config) return null;
  const group = new THREE.Group();
  group.name = `hair-${style}`;
  group.position.set(x, y, z);
  const mat = hairMaterial(colourId);
  if (config.layers === 1) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(config.radius, 12, 8), mat);
    cap.position.y = config.height * 0.3;
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);
  } else {
    for (let i = 0; i < config.layers; i += 1) {
      const tier = i / (config.layers - 1);
      const geo = new THREE.SphereGeometry(config.radius * (1 + tier * 0.15), 12, 8);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = tier * config.height * 0.6;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return group;
}

/**
 * Build simple facial hair (beard/mustache) geometry. Returns a Group or null
 * when the style is clean-shaven.
 */
export function buildFacialHair({ style = 'clean', x = 0, y = 1.52, z = 0.08 } = {}) {
  const config = Object.freeze({
    clean: null,
    stubble: { jaw: 0.09, chin: 0, moustache: 0, opacity: 0.32 },
    'designer-stubble': { jaw: 0.11, chin: 0.06, moustache: 0, opacity: 0.38 },
    'short-beard': { jaw: 0.16, chin: 0.14, moustache: 0.11, opacity: 0.9 },
    'full-beard': { jaw: 0.2, chin: 0.2, moustache: 0.16, opacity: 0.96 },
    goatee: { jaw: 0, chin: 0.16, moustache: 0.14, opacity: 0.95 },
    mustache: { jaw: 0, chin: 0, moustache: 0.16, opacity: 0.95 },
    'chin-strap': { jaw: 0.1, chin: 0.14, moustache: 0, opacity: 0.9 },
  })[style];
  if (!config) return null;
  const group = new THREE.Group();
  group.name = `facial-hair-${style}`;
  group.position.set(x, y, z);
  const mat = pbrMaterial('fabric', { color: 0x2a1f18, roughness: 0.9, metalness: 0.0, transparent: true, opacity: config.opacity });
  if (config.jaw > 0) {
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(config.jaw, 8, 6), mat);
    jaw.position.set(0, -config.jaw * 0.6, config.jaw * 0.4);
    jaw.castShadow = true;
    group.add(jaw);
  }
  if (config.chin > 0) {
    const chin = new THREE.Mesh(new THREE.SphereGeometry(config.chin, 8, 6), mat);
    chin.position.set(0, -config.chin * 0.9, config.chin * 0.6);
    chin.castShadow = true;
    group.add(chin);
  }
  if (config.moustache > 0) {
    const mustache = new THREE.Mesh(new THREE.SphereGeometry(config.moustache, 8, 6), mat);
    mustache.position.set(0, -config.moustache * 0.3, config.moustache * 0.75);
    mustache.castShadow = true;
    group.add(mustache);
  }
  return group;
}
