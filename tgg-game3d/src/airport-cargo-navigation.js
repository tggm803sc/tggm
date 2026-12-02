import { HALF, BLOCKS } from './city.js';

export const CARGO_VAN_NAVIGATION = Object.freeze({
  cityLimit: HALF - 10,
  corridor: Object.freeze({ minX: 266, maxX: 358, minZ: -132, maxZ: -108 }),
  apron: Object.freeze({ minX: 358, maxX: 590, minZ: -224, maxZ: -16 }),
  obstacles: Object.freeze([
    Object.freeze({ minX: 382, maxX: 490, minZ: -199, maxZ: -137, name: 'cargo-hall' }),
    Object.freeze({ minX: 492, maxX: 590, minZ: -88, maxZ: -72, name: 'freighter-fuselage' }),
    Object.freeze({ minX: 530, maxX: 562, minZ: -114, maxZ: -46, name: 'freighter-wing' }),
  ]),
});

/** Collision gate for the cargo route: city streets, the access spur and apron only. */
export function canCargoVanOccupy(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const inCity = Math.abs(x) <= CARGO_VAN_NAVIGATION.cityLimit
    && Math.abs(z) <= CARGO_VAN_NAVIGATION.cityLimit;
  const { corridor, apron } = CARGO_VAN_NAVIGATION;
  const inCorridor = x >= corridor.minX && x <= corridor.maxX
    && z >= corridor.minZ && z <= corridor.maxZ;
  const inApron = x >= apron.minX && x <= apron.maxX
    && z >= apron.minZ && z <= apron.maxZ;
  if (!inCity && !inCorridor && !inApron) return false;

  if (inCity) {
    for (const block of BLOCKS) {
      if (
        Math.abs(x - block.x) < block.half + 1.4
        && Math.abs(z - block.z) < block.half + 1.4
      ) return false;
    }
  }

  return !CARGO_VAN_NAVIGATION.obstacles.some((bounds) => (
    x >= bounds.minX && x <= bounds.maxX
    && z >= bounds.minZ && z <= bounds.maxZ
  ));
}

/** Add a simple clearance check against the current traffic vehicle positions. */
export function canCargoVanOccupyWithTraffic(x, z, trafficPositions = [], clearance = 4.6) {
  if (!canCargoVanOccupy(x, z) || !Array.isArray(trafficPositions)) return false;
  if (!Number.isFinite(clearance) || clearance < 0) return false;
  return !trafficPositions.some((position) => (
    Number.isFinite(position?.x)
    && Number.isFinite(position?.z)
    && Math.hypot(x - position.x, z - position.z) < clearance
  ));
}
