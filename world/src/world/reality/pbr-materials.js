/**
 * TGG Reality Engine — PBR material presets.
 *
 * Physically based roughness/metalness pairs for real surfaces so interiors
 * and exteriors look modern instead of flat. Each preset returns a
 * MeshStandardMaterial with reflection-friendly defaults (envMapIntensity 1,
 * SRGB color). Presets are free: no external textures, no API keys.
 */
import * as THREE from 'three';

export const pbrPresets = Object.freeze({
  // Architectural
  concrete: { color: 0xd4d4d4, roughness: 0.85, metalness: 0.02 },
  'concrete-polished': { color: 0xc9c9c9, roughness: 0.45, metalness: 0.1 },
  'concrete-rough': { color: 0x8a8a8a, roughness: 0.98, metalness: 0.0 },
  brick: { color: 0x9a5a42, roughness: 0.92, metalness: 0.0 },
  'brick-painted': { color: 0x7a7a7a, roughness: 0.7, metalness: 0.0 },
  plaster: { color: 0xe6e2d9, roughness: 0.88, metalness: 0.0 },
  'plaster-rough': { color: 0xc8c0b4, roughness: 0.95, metalness: 0.0 },

  // Wood
  'oak-light': { color: 0xc9a66b, roughness: 0.72, metalness: 0.0 },
  'oak-dark': { color: 0x6b4a30, roughness: 0.78, metalness: 0.0 },
  'pine-painted': { color: 0x33261f, roughness: 0.82, metalness: 0.0 },
  'walnut': { color: 0x4a2c2a, roughness: 0.68, metalness: 0.02 },
  plywood: { color: 0xd2b48c, roughness: 0.8, metalness: 0.0 },

  // Metal
  steel: { color: 0xb9c2c9, roughness: 0.3, metalness: 0.72 },
  'steel-brushed': { color: 0xa8b0b8, roughness: 0.45, metalness: 0.65 },
  'steel-dark': { color: 0x7a828a, roughness: 0.5, metalness: 0.7 },
  chrome: { color: 0xcccccc, roughness: 0.1, metalness: 1.0 },
  brass: { color: 0xc5a059, roughness: 0.25, metalness: 0.85 },
  'iron-cast': { color: 0x5a5a5a, roughness: 0.6, metalness: 0.8 },

  // Glass / glazing
  glass: { color: 0xb9c6cc, metalness: 0.5, roughness: 0.15, transparent: true, opacity: 0.42 },
  'glass-tinted': { color: 0x6b8c9a, metalness: 0.55, roughness: 0.12, transparent: true, opacity: 0.5 },
  'glass-mirror': { color: 0xdddddd, metalness: 0.95, roughness: 0.02, transparent: true, opacity: 0.9 },

  // Stone / tile
  marble: { color: 0xeaeaea, roughness: 0.3, metalness: 0.05 },
  'tile-gloss': { color: 0x8f9aa0, roughness: 0.35, metalness: 0.02 },
  'tile-matte': { color: 0x8f9aa0, roughness: 0.78, metalness: 0.0 },
  porcelain: { color: 0xe7ebed, roughness: 0.36, metalness: 0.0 },
  granite: { color: 0x7a7a7a, roughness: 0.55, metalness: 0.05 },

  // Fabric / soft
  linen: { color: 0xd8d2c2, roughness: 0.96, metalness: 0.0 },
  fabric: { color: 0x43515b, roughness: 1.0, metalness: 0.0 },
  duvet: { color: 0x7d8798, roughness: 0.98, metalness: 0.0 },
  leather: { color: 0x3a2a1a, roughness: 0.55, metalness: 0.08 },
  'leather-worn': { color: 0x4a352a, roughness: 0.72, metalness: 0.04 },

  // Road / exterior
  asphalt: { color: 0x3c3c3c, roughness: 0.94, metalness: 0.0 },
  'asphalt-wet': { color: 0x2a2a2a, roughness: 0.35, metalness: 0.12 },
  'asphalt-faded': { color: 0x5a5a5a, roughness: 0.98, metalness: 0.0 },
  curb: { color: 0x8a8378, roughness: 0.9, metalness: 0.0 },
  grass: { color: 0x3f5a3d, roughness: 1.0, metalness: 0.0 },
  dirt: { color: 0x5c4b3e, roughness: 1.0, metalness: 0.0 },

  // Interior accents
  warmShade: { color: 0xf4d7a4, emissive: 0xffb86b, emissiveIntensity: 0.35, roughness: 0.6, metalness: 0.0 },
  terracotta: { color: 0x9a5f45, roughness: 0.9, metalness: 0.0 },
  carpet: { color: 0x5b3a3a, roughness: 1.0, metalness: 0.0 },
});

export const PBR_PRESET_NAMES = Object.keys(pbrPresets);

/**
 * Build a material from a preset name, merging runtime overrides.
 * Throws on unknown preset names so silent fallbacks never hide bad data.
 */
export function pbrMaterial(name, overrides = {}) {
  const preset = pbrPresets[name];
  if (!preset) throw new Error(`Unknown PBR preset: ${name}`);
  const { emissive, ...rest } = preset;
  const mat = new THREE.MeshStandardMaterial({
    ...rest,
    ...overrides,
    envMapIntensity: overrides.envMapIntensity ?? 1,
  });
  if (emissive) mat.emissive = new THREE.Color(emissive);
  if (overrides.emissiveIntensity !== undefined) mat.emissiveIntensity = overrides.emissiveIntensity;
  return mat;
}

/** Validate every preset has sane roughness/metalness ranges. */
export function validatePresets() {
  const problems = [];
  for (const [name, p] of Object.entries(pbrPresets)) {
    if (p.roughness === undefined || p.roughness < 0 || p.roughness > 1) {
      problems.push(`${name}: roughness out of range`);
    }
    if (p.metalness === undefined || p.metalness < 0 || p.metalness > 1) {
      problems.push(`${name}: metalness out of range`);
    }
  }
  return problems;
}
