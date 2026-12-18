/** Physical road wetness is the existing deterministic forecast carry, not a
 * second weather system. Gentle driving responds as before; standing water
 * lengthens hard stops and reduces loaded high-speed turns. */
const clamp01 = value => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
const smooth = value => { const u = clamp01(value); return u * u * (3 - 2 * u); };

export function wetRoadTireResponse(wetness, speed, { sheltered = false, brake = 0, steer = 0 } = {}) {
  const water = sheltered ? 0 : smooth((clamp01(wetness) - .18) / .68);
  const velocity = Number.isFinite(speed) ? Math.abs(speed) : 0;
  const load = water * smooth((velocity - 8.5) / 14.5);
  const brakeLoad = smooth((clamp01(brake) - .10) / .65);
  const steerLoad = smooth((clamp01(Math.abs(steer)) - .12) / .65);
  return { braking: 1 - .26 * load * brakeLoad, lateral: 1 - .18 * load * steerLoad };
}

export function vehicleWeatherExposure(sceneInfo, sceneId, { x, z } = {}) {
  if (sceneInfo?.indoor || sceneInfo?.venue || sceneId === 'scene-studio') return false;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  return !sceneInfo?.weatherExclusions?.some(roof =>
    x >= roof.minX && x <= roof.maxX && z >= roof.minZ && z <= roof.maxZ);
}
