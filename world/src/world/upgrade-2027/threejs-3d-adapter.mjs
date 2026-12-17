import { roadSurface } from '../weather.js';
import { applyWetness as applyTexturedRoadWetness } from '../reality/surfaces.js';

/**
 * Apply the 2027 presentation to the live Three.js materials and lights.
 * The session owns the original meshes, animation mixers and collision data.
 */
export function applyRoadPbr(materials, wetness, snow = 0) {
  const surface = roadSurface(wetness, snow);
  for (const material of materials) {
    if (material.userData?.tggTravelRoad) {
      applyTexturedRoadWetness([material], wetness);
      if (surface.snow > 0) {
        material.color.set(surface.color);
        material.roughness = surface.roughness;
        material.metalness = surface.metalness;
      }
      continue;
    }
    material.roughness = surface.roughness;
    material.metalness = surface.metalness;
    material.color.set(surface.color);
  }
}

export function applyWeatherLighting({ sun, hemisphere, preset, weather, mobile }) {
  const cloudCover = Math.max(weather?.skyMix ?? 0, weather?.rain ?? 0);
  const mobileLift = mobile ? 1.55 : 1;
  sun.intensity = preset.moonIntensity * (1 - 0.48 * cloudCover);
  hemisphere.intensity = preset.hemiIntensity * mobileLift * (1 + 0.16 * cloudCover);
}

export function shadowRefreshInterval({ moved, mobile }) {
  if (!moved) return 0.4;
  return mobile ? 0.12 : 0.06;
}
