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
  Object.freeze({
    id: 'chester-red-brick',
    label: 'Chester Red Brick',
    baseColor: '#8b473b',
    roughness: 0.86,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Fired clay masonry. A colour and finish, not a brick texture.',
  }),
  Object.freeze({
    id: 'chester-cream-siding',
    label: 'Chester Cream Siding',
    baseColor: '#d4c8ae',
    roughness: 0.74,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Painted siding; variations keep a restrained warm exterior palette.',
  }),
  Object.freeze({
    id: 'chester-dry-asphalt',
    label: 'Chester Dry Asphalt',
    baseColor: '#3c3d41',
    roughness: 0.93,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Mineral road surface; opaque and nonmetallic.',
  }),
  Object.freeze({
    id: 'chester-wet-asphalt',
    label: 'Chester Wet Asphalt',
    baseColor: '#252b31',
    roughness: 0.23,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Dark, smooth wet road finish; actual reflections depend on scene lighting.',
  }),
  Object.freeze({
    id: 'chester-oak-floor',
    label: 'Chester Oak Floor',
    baseColor: '#99724c',
    roughness: 0.45,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Finished wood tone for floors, furniture and trim. No grain map implied.',
  }),
  Object.freeze({
    id: 'chester-rail-steel',
    label: 'Chester Rail Steel',
    baseColor: '#7c8388',
    roughness: 0.35,
    metalness: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Exposed steel; use a separate surface for rust or paint.',
  }),
  Object.freeze({
    id: 'chester-booth-felt',
    label: 'Chester Booth Felt',
    baseColor: '#30343b',
    roughness: 0.96,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 1,
    note: 'Matte acoustic surface for rehearsal and recording spaces.',
  }),
  Object.freeze({
    id: 'chester-storefront-glass',
    label: 'Chester Storefront Glass',
    baseColor: '#a4bdc9',
    roughness: 0.12,
    metalness: 0,
    emissive: '#000000',
    emissiveIntensity: 0,
    opacity: 0.38,
    note: 'Subtle glazing tint; transparent preview without claiming optical realism.',
  }),
]);

export const MATERIAL_PRESET_IDS = Object.freeze(MATERIAL_PRESETS.map((entry) => entry.id));

/** Look a preset up by id, or fall back to the first one. */
export function materialFromPreset(id) {
  const preset = MATERIAL_PRESETS.find((entry) => entry.id === id) || MATERIAL_PRESETS[0];
  return normaliseMaterial(preset);
}

const ARCHITECTURAL_VARIANT_LIMITS = Object.freeze({
  'chester-red-brick': Object.freeze({ colour: 14, roughness: 0.055 }),
  'chester-cream-siding': Object.freeze({ colour: 10, roughness: 0.045 }),
  'chester-dry-asphalt': Object.freeze({ colour: 8, roughness: 0.035 }),
  'chester-wet-asphalt': Object.freeze({ colour: 7, roughness: 0.045 }),
  'chester-oak-floor': Object.freeze({ colour: 14, roughness: 0.05 }),
  'chester-rail-steel': Object.freeze({ colour: 10, roughness: 0.045 }),
  'chester-booth-felt': Object.freeze({ colour: 8, roughness: 0.025 }),
  'chester-storefront-glass': Object.freeze({ colour: 7, roughness: 0.02 }),
});

export const ARCHITECTURAL_MATERIAL_PRESET_IDS = Object.freeze(Object.keys(ARCHITECTURAL_VARIANT_LIMITS));
export const MAX_ARCHITECTURAL_MATERIAL_SEED = 9999;

/**
 * Create a bounded, repeatable architectural finish using only existing PBR
 * descriptor fields. No texture pixels, network, asset versions or saves are
 * created here. Unknown presets and bad seeds are rejected rather than silently
 * choosing a different surface. The resulting slot values are what persist;
 * the seed is an authoring convenience, not a new serialization requirement.
 */
export function materialVariantFromPreset(id, seed) {
  if (typeof id !== 'string' || !Object.hasOwn(ARCHITECTURAL_VARIANT_LIMITS, id) ||
      !Number.isInteger(seed) || seed < 1 || seed > MAX_ARCHITECTURAL_MATERIAL_SEED) return null;
  const base = materialFromPreset(id);
  const limits = ARCHITECTURAL_VARIANT_LIMITS[id];
  let state = seed >>> 0;
  for (const character of id) state = Math.imul(state ^ character.charCodeAt(0), 16777619) >>> 0;
  const signed = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296 * 2 - 1;
  };
  // A shared brightness variation keeps the hue coherent; a small per-channel
  // shift adds variety without turning brick green or metallic steel into paint.
  const brightness = signed() * limits.colour * 0.75;
  const channels = base.baseColor.slice(1).match(/.{2}/g).map(channel => {
    const delta = brightness + signed() * limits.colour * 0.25;
    return Math.round(clamp(parseInt(channel, 16) + delta, 0, 255)).toString(16).padStart(2, '0');
  });
  return normaliseMaterial({
    ...base,
    label: `${base.label} · ${seed}`,
    baseColor: '#' + channels.join(''),
    roughness: Math.round(clamp(base.roughness + signed() * limits.roughness, 0, 1) * 1000) / 1000,
  });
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
