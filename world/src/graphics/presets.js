/**
 * TGG Graphics Studio — look development and device budgets.
 *
 * Presets are plain data, so the same definition drives the studio viewport,
 * an exported GLB and the World showcase. Nothing here touches the DOM or a
 * renderer; `applyLightingPreset` only needs a THREE.Scene.
 */
import * as THREE from 'three';

/** Reusable TGG surfaces. Values are PBR, not screenshots. */
export const MATERIAL_PRESETS = Object.freeze([
  Object.freeze({
    id: 'tgg-neon-sign',
    label: 'TGG Neon Sign',
    hint: 'Dark shell with an emissive tube colour',
    material: { color: '#0d1016', metalness: 0.35, roughness: 0.32, emissive: '#37e6ff', emissiveIntensity: 2.4 },
  }),
  Object.freeze({
    id: 'tgg-painted-steel',
    label: 'TGG Painted Steel',
    hint: 'Matte industrial enamel',
    material: { color: '#39424c', metalness: 0.28, roughness: 0.68 },
  }),
  Object.freeze({
    id: 'tgg-brushed-aluminium',
    label: 'TGG Brushed Aluminium',
    hint: 'Bright metal for trims and lettering',
    material: { color: '#c8d0d8', metalness: 0.9, roughness: 0.3 },
  }),
  Object.freeze({
    id: 'tgg-wet-asphalt',
    label: 'TGG Wet Asphalt',
    hint: 'Rain-darkened ground with a sheen',
    material: { color: '#14181d', metalness: 0.22, roughness: 0.34 },
  }),
  Object.freeze({
    id: 'tgg-dark-glass',
    label: 'TGG Dark Glass',
    hint: 'Smoked glazing, lightly transparent',
    material: { color: '#101820', metalness: 0.5, roughness: 0.08, transparent: true, opacity: 0.42 },
  }),
  Object.freeze({
    id: 'tgg-studio-canvas',
    label: 'TGG Studio Canvas',
    hint: 'Neutral backdrop for product shots',
    material: { color: '#b9b2a4', metalness: 0.02, roughness: 0.92 },
  }),
]);

/** Lighting looks. `exposure` is applied by the caller that owns the renderer. */
export const LIGHTING_PRESETS = Object.freeze([
  Object.freeze({
    id: 'tgg-night-street',
    label: 'TGG Night Street',
    hint: 'Cool key, warm sodium bounce, wet haze',
    background: '#06090d',
    exposure: 1.05,
    fog: { color: '#0a1018', density: 0.028 },
    lights: [
      { type: 'ambient', color: '#2a3550', intensity: 0.55 },
      { type: 'directional', color: '#9fd8ff', intensity: 2.1, position: [4, 7, 6] },
      { type: 'point', color: '#ff8a4c', intensity: 18, distance: 22, position: [-4, 3.2, 3] },
    ],
  }),
  Object.freeze({
    id: 'tgg-neon-forecourt',
    label: 'TGG Neon Forecourt',
    hint: 'Magenta and cyan tubes around a dark subject',
    background: '#08060c',
    exposure: 1.12,
    fog: { color: '#0d0813', density: 0.02 },
    lights: [
      { type: 'ambient', color: '#241a33', intensity: 0.6 },
      { type: 'point', color: '#3ce7ff', intensity: 26, distance: 18, position: [-3.4, 2.8, 3.2] },
      { type: 'point', color: '#ff5f9f', intensity: 24, distance: 18, position: [3.6, 2.4, -2.6] },
      { type: 'directional', color: '#d9e6ff', intensity: 0.7, position: [2, 6, 5] },
    ],
  }),
  Object.freeze({
    id: 'tgg-studio-key-fill',
    label: 'TGG Studio Key + Fill',
    hint: 'Neutral three-point setup for inspection',
    background: '#1b1d21',
    exposure: 1,
    fog: null,
    lights: [
      { type: 'ambient', color: '#404650', intensity: 0.7 },
      { type: 'directional', color: '#ffffff', intensity: 2.6, position: [5, 6, 4] },
      { type: 'directional', color: '#9fb6d8', intensity: 0.9, position: [-5, 3, 2] },
      { type: 'directional', color: '#ffe2c4', intensity: 0.7, position: [0, 4, -6] },
    ],
  }),
  Object.freeze({
    id: 'tgg-overcast-day',
    label: 'TGG Overcast Day',
    hint: 'Flat daylight, no practicals',
    background: '#8fa2b3',
    exposure: 1.02,
    fog: { color: '#a7b4c1', density: 0.008 },
    lights: [
      { type: 'hemisphere', sky: '#cfe0ef', ground: '#5a6470', intensity: 1.1 },
      { type: 'directional', color: '#e8eef5', intensity: 1.4, position: [3, 8, 2] },
    ],
  }),
]);

/** What "fits" on each device. Bytes are the exported GLB, not VRAM. */
export const PROFILE_BUDGETS = Object.freeze({
  pc: Object.freeze({
    label: 'PC · High',
    triangles: 120000,
    drawCalls: 40,
    texture: 2048,
    bytes: 4 * 1024 * 1024,
    simplifyCell: 0.02,
    cellRatio: 0.004,
  }),
  mobile: Object.freeze({
    label: 'Mobile · Fast',
    triangles: 40000,
    drawCalls: 16,
    texture: 512,
    bytes: 1536 * 1024,
    simplifyCell: 0.05,
    cellRatio: 0.01,
  }),
});

const MATERIAL_PRESET_MAP = new Map(MATERIAL_PRESETS.map((preset) => [preset.id, preset]));
const LIGHTING_PRESET_MAP = new Map(LIGHTING_PRESETS.map((preset) => [preset.id, preset]));

export function materialPreset(id) {
  return MATERIAL_PRESET_MAP.get(id) || null;
}

export function lightingPreset(id) {
  return LIGHTING_PRESET_MAP.get(id) || null;
}

/**
 * Rewrite a material's PBR surface from a preset. Returns the properties that
 * actually changed, so the studio can report the edit instead of guessing.
 */
export function applyMaterialPreset(material, id) {
  const preset = materialPreset(id);
  if (!preset || !material) return null;
  const values = preset.material;
  const changed = {};
  if (values.color && material.color?.isColor) {
    material.color.set(values.color);
    changed.color = values.color;
  }
  if (Number.isFinite(values.metalness) && Number.isFinite(material.metalness)) {
    material.metalness = values.metalness;
    changed.metalness = values.metalness;
  }
  if (Number.isFinite(values.roughness) && Number.isFinite(material.roughness)) {
    material.roughness = values.roughness;
    changed.roughness = values.roughness;
  }
  if (values.emissive && material.emissive?.isColor) {
    material.emissive.set(values.emissive);
    changed.emissive = values.emissive;
  }
  if (Number.isFinite(values.emissiveIntensity) && 'emissiveIntensity' in material) {
    material.emissiveIntensity = values.emissiveIntensity;
    changed.emissiveIntensity = values.emissiveIntensity;
  }
  if (typeof values.transparent === 'boolean') {
    material.transparent = values.transparent;
    changed.transparent = values.transparent;
  }
  if (Number.isFinite(values.opacity) && 'opacity' in material) {
    material.opacity = values.opacity;
    changed.opacity = values.opacity;
  }
  material.needsUpdate = true;
  return { id: preset.id, label: preset.label, changed };
}

/**
 * Apply presets by material name. The showcase uses this to give each part its
 * intended TGG finish (shell, tubes, trim) in one pass.
 */
export function applyMaterialPresets(root, mapping = {}) {
  const applied = [];
  const seen = new Set();
  root?.traverse?.((object) => {
    if (!object.isMesh || !object.material) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      if (!material || seen.has(material.uuid)) return;
      const presetId = mapping[material.name];
      if (!presetId) return;
      seen.add(material.uuid);
      const change = applyMaterialPreset(material, presetId);
      if (change) applied.push({ ...change, material: material.name || 'material' });
    });
  });
  return applied;
}

/** Apply a preset to every distinct material under a root. */
export function applyMaterialPresetToRoot(root, id) {
  const seen = new Set();
  const applied = [];
  root?.traverse?.((object) => {
    if (!object.isMesh || !object.material) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      if (!material || seen.has(material.uuid)) return;
      seen.add(material.uuid);
      const change = applyMaterialPreset(material, id);
      if (change) applied.push({ ...change, material: material.name || 'material' });
    });
  });
  return { id, materials: applied.length, applied };
}

function buildLight(spec) {
  if (spec.type === 'ambient') return new THREE.AmbientLight(spec.color, spec.intensity);
  if (spec.type === 'hemisphere') {
    const light = new THREE.HemisphereLight(spec.sky, spec.ground, spec.intensity);
    light.color.set(spec.sky);
    light.groundColor.set(spec.ground);
    return light;
  }
  if (spec.type === 'directional') {
    const light = new THREE.DirectionalLight(spec.color, spec.intensity);
    if (spec.position) light.position.set(...spec.position);
    return light;
  }
  const light = new THREE.PointLight(spec.color, spec.intensity, spec.distance || 0, 2);
  if (spec.position) light.position.set(...spec.position);
  return light;
}

/**
 * Add a lighting preset to a scene. The returned handle removes the lights and
 * restores the previous background and fog, so the studio can switch looks
 * without stacking rigs.
 */
export function applyLightingPreset(target, id) {
  const scene = target?.isScene ? target : target?.scene;
  const preset = lightingPreset(id);
  if (!scene || !preset) return null;
  const previous = {
    background: scene.background,
    fog: scene.fog,
  };
  const group = new THREE.Group();
  group.name = `tgg-lighting:${preset.id}`;
  preset.lights.forEach((spec) => group.add(buildLight(spec)));
  scene.add(group);
  scene.background = new THREE.Color(preset.background);
  scene.fog = preset.fog ? new THREE.FogExp2(preset.fog.color, preset.fog.density) : null;
  return {
    id: preset.id,
    label: preset.label,
    exposure: preset.exposure,
    group,
    dispose() {
      scene.remove(group);
      group.traverse((node) => node.dispose?.());
      scene.background = previous.background;
      scene.fog = previous.fog;
    },
  };
}

/** Compare measured asset stats against a profile's budget. */
export function budgetReport(stats, profile = 'pc') {
  const budget = PROFILE_BUDGETS[profile] || PROFILE_BUDGETS.pc;
  const rows = [
    { id: 'triangles', label: 'Triangles', value: stats?.triangles || 0, limit: budget.triangles },
    { id: 'drawCalls', label: 'Draw calls', value: stats?.drawCalls || 0, limit: budget.drawCalls },
    { id: 'texture', label: 'Largest texture', value: stats?.textures?.maxSize || 0, limit: budget.texture, unit: 'px' },
    { id: 'bytes', label: 'File size', value: stats?.bytes || 0, limit: budget.bytes, unit: 'B' },
  ].map((row) => ({ ...row, ok: row.value <= row.limit }));
  return { profile, label: budget.label, rows, ok: rows.every((row) => row.ok) };
}
