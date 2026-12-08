/**
 * Road roughness under the wheels.
 *
 * The world has no terrain mesh: roads, kerbs and forecourts are flat planes at
 * y = 0, so a suspension fed the literal ground height would never move. What a
 * real car feels is not the terrain either, it is the surface: worn tarmac,
 * patches, the lip of a repair. This module is that signal — a small, smooth,
 * deterministic height field sampled under each wheel.
 *
 * It is deliberately cheap (two sines per sample, no allocation) and stable:
 * the same (x, z) always returns the same height, so a parked car does not
 * jitter and a replayed drive does not change shape.
 */

/** Wheel contact points in vehicle-local space, front-left first. */
export const WHEEL_CORNERS = Object.freeze([
  { id: 'FL', longitudinal: 1, lateral: -1 },
  { id: 'FR', longitudinal: 1, lateral: 1 },
  { id: 'RL', longitudinal: -1, lateral: -1 },
  { id: 'RR', longitudinal: -1, lateral: 1 },
]);

const WAVELENGTH_A = 7.3;
const WAVELENGTH_B = 2.9;

/** Height of the road surface at a world point, in metres. */
export function roadHeightAt(x, z, { amplitude = 0.012 } = {}) {
  const px = Number.isFinite(x) ? x : 0;
  const pz = Number.isFinite(z) ? z : 0;
  const a = Math.sin((px * 1.7 + pz) / WAVELENGTH_A * Math.PI * 2);
  const b = Math.sin((pz * 1.3 - px * 0.6) / WAVELENGTH_B * Math.PI * 2);
  // A third, slower term keeps long straights from reading as a pure ripple.
  const c = Math.sin((px - pz * 0.4) / 19);
  return amplitude * (0.55 * a + 0.3 * b + 0.15 * c);
}

/**
 * Sample all four contact patches for a vehicle state.
 *
 * Half the wheelbase forward and half the track sideways, rotated by the
 * heading, so a car crossing a seam diagonally lifts one corner before the
 * other — which is the whole point of per-wheel suspension.
 */
export function sampleWheelRoad(state, config, options = {}) {
  const heading = Number(state?.heading) || 0;
  const x = Number(state?.x) || 0;
  const z = Number(state?.z) || 0;
  const tuning = config?.tuning || {};
  const collision = config?.collision || {};
  const wheelbase = Number(tuning.wheelbase) || Number(config?.wheelbase) || 3.0;
  const track = Number(config?.track) || (Number(collision.halfWidth) || 1.0) * 2 * 0.78;
  const halfLength = wheelbase * 0.5;
  const halfTrack = track * 0.5;
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  return WHEEL_CORNERS.map((corner) => {
    // Vehicle-local +z is forward; world heading rotates about y.
    const localX = corner.lateral * halfTrack;
    const localZ = corner.longitudinal * halfLength;
    const worldX = x + localX * cos + localZ * sin;
    const worldZ = z - localX * sin + localZ * cos;
    return roadHeightAt(worldX, worldZ, options);
  });
}
