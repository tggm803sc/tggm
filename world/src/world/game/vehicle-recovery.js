import { resolveVehicleFootprint } from '../driving.js';

/** Bounded recovery onto an authored road, using the same footprint as driving.
 * No scene loads, collision overrides, or economy/save changes.
 */
export function findVehicleRecovery(state, { roads = [], colliders = [], bounds,
  radius = 1.15, halfLength = 1.3, maxDistance = 80 } = {}) {
  if (!state || ![state.x, state.z, state.heading, radius, halfLength, maxDistance].every(Number.isFinite)
      || radius <= 0 || halfLength < 0 || maxDistance < 0) return null;
  const margin = radius + halfLength;
  let best = null;
  for (const road of roads) {
    if (!road?.from || !road?.to || !(road.width >= radius * 2)) continue;
    const points = [road.from, ...(road.via || []), road.to];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (!Number.isFinite(length) || length < margin * 2) continue;
      const ux = dx / length, uz = dz / length;
      const along = Math.max(margin, Math.min(length - margin,
        (state.x - a.x) * ux + (state.z - a.z) * uz));
      const forward = Math.atan2(ux, uz);
      const heading = Math.cos(state.heading - forward) >= 0 ? forward : forward + Math.PI;
      // Try the nearest point, then alternate either way to avoid traffic.
      for (const offset of [0, 4, -4, 8, -8, 12, -12, 20, -20, 32, -32]) {
        const t = Math.max(margin, Math.min(length - margin, along + offset));
        const x = a.x + ux * t, z = a.z + uz * t;
        const moved = Math.hypot(x - state.x, z - state.z);
        if (moved > maxDistance || (best && moved >= best.moved)) continue;
        if (bounds && (x - margin < bounds.minX || x + margin > bounds.maxX ||
            z - margin < bounds.minZ || z + margin > bounds.maxZ)) continue;
        const resolved = resolveVehicleFootprint({ x, z, heading, speed: 0 }, colliders,
          { radius, halfLength });
        if (Math.hypot(resolved.x - x, resolved.z - z) > 1e-6) continue;
        best = { x, z, heading, moved };
      }
    }
  }
  return best;
}
