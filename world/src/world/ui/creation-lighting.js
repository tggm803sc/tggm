/** Local-only portrait lighting for the creator's existing preview rig.
 * Never stored in an avatar, a career save, or World display settings. */
export const CREATION_LIGHTING_OPTIONS = Object.freeze([
  Object.freeze({ id: 'sunlight', label: 'Sunlight' }),
  Object.freeze({ id: 'neon-city', label: 'Neon City' }),
  Object.freeze({ id: 'studio-dark-alley', label: 'Studio / Dark Alley' }),
]);

const presets = {
  sunlight: {
    exposure: 1.15, shadowOpacity: 0.43,
    fill: { sky: '#e7f0df', floor: '#88908b', intensity: 1.5 },
    key: { color: '#fff1de', intensity: 2.1, at: [2, 4, 3] },
    rim: { color: '#b6d9fc', intensity: 1.65, at: [-2, 3, -2] },
    halo: 'rgba(216, 168, 80, 0.18)', spill: 'rgba(95, 139, 255, 0.12)',
  },
  'neon-city': {
    exposure: 0.88, shadowOpacity: 0.31,
    fill: { sky: '#c9c1ff', floor: '#68658f', intensity: 0.96 },
    key: { color: '#ff6dcf', intensity: 1.65, at: [2.5, 2.8, 3] },
    rim: { color: '#46d8ff', intensity: 2.2, at: [-2.8, 2.4, -1.6] },
    halo: 'rgba(236, 70, 195, 0.29)', spill: 'rgba(43, 181, 255, 0.23)',
  },
  'studio-dark-alley': {
    exposure: 0.84, shadowOpacity: 0.48,
    fill: { sky: '#bed2e6', floor: '#4b5670', intensity: 0.72 },
    key: { color: '#fce2bd', intensity: 2.35, at: [-2.1, 3.6, 2.8] },
    rim: { color: '#80a9cd', intensity: 0.68, at: [2.6, 2.1, -2.6] },
    halo: 'rgba(214, 177, 123, 0.13)', spill: 'rgba(53, 77, 121, 0.14)',
  },
};

/** The canvas stays transparent; the stage's existing gradients follow the cue. */
export function paintCreationLightingBackdrop(host, id) {
  if (!Object.hasOwn(presets, id)) return false;
  const { halo, spill } = presets[id];
  host.dataset.lighting = id;
  host.style.setProperty('--creation-light-halo', halo);
  host.style.setProperty('--creation-light-spill', spill);
  return true;
}

/** Recolor/reposition the same three lights in place. No texture, shader,
 * environment bake, geometry, or shadow allocation on selection. */
export function applyCreationLighting({ renderer, fill, key, rim, floor }, id) {
  if (!Object.hasOwn(presets, id)) return false;
  const light = presets[id];
  renderer.toneMappingExposure = light.exposure;
  fill.color.set(light.fill.sky);
  fill.groundColor.set(light.fill.floor);
  fill.intensity = light.fill.intensity;
  for (const [source, settings] of [[key, light.key], [rim, light.rim]]) {
    source.color.set(settings.color);
    source.intensity = settings.intensity;
    source.position.set(...settings.at);
  }
  floor.opacity = light.shadowOpacity;
  return true;
}
