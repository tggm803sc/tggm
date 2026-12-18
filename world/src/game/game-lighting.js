/**
 * Game lighting preset (W5-43).
 *
 * The standalone game reuses the studio lighting library: the environment picks
 * a rig, and its light specs are embedded in the exported HTML.
 */
import { lightingPreset } from '../create/lighting-presets.js';

export const GAME_LIGHTING_BY_ENVIRONMENT = Object.freeze({
  studio: 'threePoint',
  desertDusk: 'outdoor',
  cityNight: 'neon',
  forest: 'outdoor',
  saltFlats: 'outdoor',
  snow: 'outdoor',
  space: 'threePoint',
  ocean: 'outdoor',
  club: 'neon',
  dojo: 'threePoint',
});

export function gameLightingPresetId(environment = {}) {
  return GAME_LIGHTING_BY_ENVIRONMENT[environment?.preset] || 'threePoint';
}

export function gameLightingRig(environment = {}) {
  const id = gameLightingPresetId(environment);
  const preset = lightingPreset(id);
  const lights = preset.lights.map((entry) => ({
    type: entry.type,
    name: entry.name,
    intensity: entry.intensity,
    color: entry.color,
    ...(entry.position ? { position: entry.position } : {}),
    ...(entry.groundColor ? { groundColor: entry.groundColor } : {}),
    ...(entry.distance ? { distance: entry.distance } : {}),
  }));
  return { id, label: preset.label, lights };
}
