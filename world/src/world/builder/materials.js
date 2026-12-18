/**
 * TGG 3D World Builder — Material Lab.
 *
 * PBR slots a builder asset can carry, plus the presets that make the Lab
 * usable before anyone touches a slider. This module is deliberately pure: it
 * knows nothing about three.js, the DOM or the network, so the same material
 * description can be applied to the builder viewport, written into an asset
 * library record, or exported in a glTF `pbrMetallicRoughness` block.
 *
 * The rule that shapes every function here: a material is data, and bad data
 * is corrected or reported, never thrown. A user who types a colour by hand or
 * loads a record from an older build must not lose the whole asset to one
 * malformed field.
 */

/** Hex colours the builder accepts. `#rrggbb`, nothing else. */
const HEX = /^#[0-9a-fA-F]{6}$/;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const num = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const colour = (value, fallback) => (typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : fallback);

/**
 * The Lab's starting materials. Roughness and metalness follow physical
 * expectations rather than taste: cloth is rough and non-metal, polished metal
 * is smooth and metal, skin sits in between with no metalness at all.
 */
export const MATERIAL_PRESETS = Object.freeze([
  Object.freeze({
    id: 'skin',
    label: 'Skin',
    baseColor: '#a9714b',
    roughness: 0.62,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Matte, non-metal base for a procedural head or hands.',
  }),
  Object.freeze({
    id: 'fabric',
    label: 'Fabric',
    baseColor: '#2f3b4a',
    roughness: 0.88,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Woven cloth: high roughness, no specular structure.',
  }),
  Object.freeze({
    id: 'denim',
    label: 'Denim',
    baseColor: '#33455f',
    roughness: 0.92,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Heavier cloth, rougher than shirting.',
  }),
  Object.freeze({
    id: 'leather',
    label: 'Leather',
    baseColor: '#231a16',
    roughness: 0.48,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Soft sheen without a metal response.',
  }),
  Object.freeze({
    id: 'metal-polished',
    label: 'Polished Metal',
    baseColor: '#c8ccd4',
    roughness: 0.14,
    metalness: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Mirror finish; needs an environment to read at all.',
  }),
  Object.freeze({
    id: 'metal-brushed',
    label: 'Brushed Metal',
    baseColor: '#9aa0a8',
    roughness: 0.42,
    metalness: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Directional scuff, still fully metal.',
  }),
  Object.freeze({
    id: 'concrete',
    label: 'Concrete',
    baseColor: '#8d8b86',
    roughness: 0.95,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: "The world's default surface: flat, heavy, unpolished.",
  }),
  Object.freeze({
    id: 'glass',
    label: 'Glass',
    baseColor: '#a9c4cf',
    roughness: 0.05,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 0.28,
    note: 'Transparent; the viewport renders it with blending on.',
  }),
  Object.freeze({
    id: 'neon',
    label: 'Neon Emissive',
    baseColor: '#1a1024',
    roughness: 0.35,
    metalness: 0,
    emissive: '#7cf6c9',
    emissiveIntensity: 2.4,
    opacity: 1,
    note: 'Emissive tube colour; the only preset that glows by default.',
  }),
]);

export const MATERIAL_PRESET_IDS = Object.freeze(MATERIAL_PRESETS.map((entry) => entry.id));

/** Look a preset up by id, or fall back to the first one. */
export function materialFromPreset(id) {
  const preset = MATERIAL_PRESETS.find((entry) => entry.id === id) || MATERIAL_PRESETS[0];
  return normaliseMaterial(preset);
}

/**
 * Coerce anything into a valid material. Unknown keys are dropped, numbers are
 * clamped, colours that are not `#rrggbb` fall back to the material's own preset
 * colour (or the given fallback) instead of blanking the material.
 */
export function normaliseMaterial(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const fallbackPreset = MATERIAL_PRESETS.find((entry) => entry.id === source.id) || MATERIAL_PRESETS[0];
  const label = typeof source.label === 'string' && source.label.trim() ? source.label.trim().slice(0, 48) : fallbackPreset.label;
  return {
    id: typeof source.id === 'string' && source.id.trim() ? source.id.trim().slice(0, 48) : fallbackPreset.id,
    label,
    baseColor: colour(source.baseColor, fallbackPreset.baseColor),
    roughness: clamp(num(source.roughness, fallbackPreset.roughness), 0, 1),
    metalness: clamp(num(source.metalness, fallbackPreset.metalness), 0, 1),
    emissive: colour(source.emissive, fallbackPreset.emissive),
    emissiveIntensity: clamp(num(source.emissiveIntensity, fallbackPreset.emissiveIntensity), 0, 10),
    opacity: clamp(num(source.opacity, fallbackPreset.opacity), 0, 1),
  };
}

/** Field-by-field report for the UI, never throwing on junk input. */
export function validateMaterial(material) {
  const errors = [];
  const source = material && typeof material === 'object' ? material : {};
  if (!HEX.test(String(source.baseColor))) errors.push('baseColor must be a #rrggbb colour');
  if (!HEX.test(String(source.emissive))) errors.push('emissive must be a #rrggbb colour');
  const range = { roughness: [0, 1], metalness: [0, 1], opacity: [0, 1], emissiveIntensity: [0, 10] };
  Object.entries(range).forEach(([key, [min, max]]) => {
    const value = Number(source[key]);
    if (!Number.isFinite(value) || value < min || value > max) errors.push(`${key} must be between ${min} and ${max}`);
  });
  return { ok: errors.length === 0, errors };
}

/** One sentence for the Lab's status line. */
export function describeMaterial(material) {
  const m = normaliseMaterial(material);
  const finish = m.roughness < 0.25 ? 'polished' : m.roughness < 0.55 ? 'satin' : m.roughness < 0.85 ? 'matte' : 'rough';
  const surface = m.metalness > 0.5 ? 'metal' : 'dielectric';
  const glow = m.emissiveIntensity > 0 && m.emissive !== '#000000' ? `, emissive ${m.emissive} at ${m.emissiveIntensity.toFixed(1)}` : '';
  const transparency = m.opacity < 1 ? `, ${Math.round(m.opacity * 100)}% opaque` : '';
  return `${m.label}: ${finish} ${surface} (roughness ${m.roughness.toFixed(2)}, metalness ${m.metalness.toFixed(2)}${glow}${transparency}).`;
}

/**
 * Attach a material to an asset-library record without mutating either. The
 * record's own fields are copied; only `material` changes, so applying a
 * material can never touch provenance, versions or a game save.
 */
export function applyMaterialToRecord(record, material) {
  const base = record && typeof record === 'object' ? { ...record } : {};
  if (Array.isArray(base.materials)) base.materials = [...base.materials];
  return { ...base, material: normaliseMaterial(material) };
}
