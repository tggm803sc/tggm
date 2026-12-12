import { resolveVehicleFootprint } from '../driving.js';

const ALONG = [0, 4, -4, 8, -8, 12, -12, 20, -20, 32, -32, 48, -48, 64, -64];

/**
 * True when the car's body overlaps a box at all.
 *
 * `resolveVehicleFootprint` only reports a push when driving would be pushed
 * out; a pose that *deeply* overlaps can resolve to nothing. Recovery has to
 * probe the body itself: the middle plus both bumpers against every box.
 */
function bodyClear(x, z, heading, colliders, radius, halfLength) {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  for (const offset of [halfLength, 0, -halfLength]) {
    const px = x + sin * offset;
    const pz = z + cos * offset;
    for (const box of colliders) {
      if (!box) continue;
      const nearestX = Math.max(box.minX, Math.min(px, box.maxX));
      const nearestZ = Math.max(box.minZ, Math.min(pz, box.maxZ));
      if ((px - nearestX) ** 2 + (pz - nearestZ) ** 2 < radius * radius) return false;
    }
  }
  return true;
}

/**
 * True when a car standing here would actually collide.
 *
 * `resolveVehicleFootprint` is a one-pass resolver: a pose that deeply overlaps
 * two boxes can be pushed out of one and back into the other with a small net
 * movement, so a small net move proves nothing on its own. Compare against the
 * pose with no colliders at all and require the body to be clear, which is the
 * same question driving asks when it decides to slow a car down.
 */
function resting(x, z, heading, colliders, radius, halfLength) {
  const resolved = resolveVehicleFootprint({ x, z, heading, speed: 0 }, colliders, { radius, halfLength });
  if (Math.abs(resolved.speed) > 1e-9) return false;
  return Math.hypot(resolved.x - x, resolved.z - z) <= 1e-3;
}

/** The whole car, bumpers included, inside the leg it is recovering into. */
function held(x, z, heading, bounds, halfLength) {
  if (!bounds) return true;
  for (const offset of [halfLength, 0, -halfLength]) {
    const px = x + Math.sin(heading) * offset;
    const pz = z + Math.cos(heading) * offset;
    if (px < bounds.minX + 0.05 || px > bounds.maxX - 0.05) return false;
    if (pz < bounds.minZ + 0.05 || pz > bounds.maxZ - 0.05) return false;
  }
  return true;
}

function fits(x, z, heading, colliders, radius, halfLength) {
  return bodyClear(x, z, heading, colliders, radius, halfLength)
    && resting(x, z, heading, colliders, radius, halfLength);
}

/** Where along a straight the car's middle may sit without hanging off its end. */
function alongLimits(from, to, halfLength) {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  // A car may sit with its bumper over the end of a short ramp; only half the
  // body has to be on the road it is recovering onto.
  const margin = Math.min(halfLength, length / 2);
  return { length, from: margin, to: length - margin };
}

/**
 * Bounded recovery onto an authored road, using the same footprint as driving.
 * No scene loads, collision overrides, or economy/save changes.
 *
 * Pass one searches the nearest clear point on a road, staying in the lane and
 * keeping the way the car was pointing. Pass two, for a car inside scenery, a
 * canopy or a huddle of parked traffic, searches clear floor anywhere inside
 * the leg, judged by the car's middle so a body resting in the grass still
 * clears. The second pass exists so `Unstuck` cannot answer "no clear floor"
 * while the car is somewhere it obviously should be able to leave.
 *
 * The old single pass required the whole footprint on the pavement *and* the
 * full clearance radius inside the scene bounds. A car in the verge beside a
 * guardrail met neither, so every candidate was refused and recovery returned
 * nothing even with the road a few metres away.
 */
export function findVehicleRecovery(state, { roads = [], colliders = [], surfaces = [], bounds,
  radius = 1.15, halfLength = 1.3, maxDistance = 80 } = {}) {
  if (!state || ![state.x, state.z, state.heading, radius, halfLength, maxDistance].every(Number.isFinite)
      || radius <= 0 || halfLength < 0 || maxDistance < 0) return null;
  const inside = (x, z, margin) => !bounds || (
    x - margin >= bounds.minX && x + margin <= bounds.maxX
    && z - margin >= bounds.minZ && z + margin <= bounds.maxZ);

  // --- The nearest clear point on a road -----------------------------------
  let best = null;
  for (const road of roads) {
    if (!road?.from || !road?.to || !(road.width >= radius * 2)) continue;
    const points = [road.from, ...(road.via || []), road.to];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const { length, from, to } = alongLimits(a, b, halfLength);
      if (!(length >= 2)) continue;
      const ux = dx / length;
      const uz = dz / length;
      const along = Math.max(from, Math.min(to, (state.x - a.x) * ux + (state.z - a.z) * uz));
      const forward = Math.atan2(ux, uz);
      const heading = Math.cos(state.heading - forward) >= 0 ? forward : forward + Math.PI;
      // Middle of the lane first, then a partial step to either edge for a
      // parking strip or a blocked lane, then along the road.
      const across = Math.max(0, Math.min(radius, road.width / 2 - 0.4));
      const laterals = [0];
      for (const side of [1, -1]) {
        for (const step of [0, across / 2, across]) laterals.push(side * step);
      }
      for (const offset of ALONG) {
        const t = Math.max(from, Math.min(to, along + offset));
        const bx = a.x + ux * t;
        const bz = a.z + uz * t;
        for (const lateral of laterals) {
          const x = bx + uz * lateral;
          const z = bz - ux * lateral;
          const moved = Math.hypot(x - state.x, z - state.z);
          if (moved > maxDistance || (best && moved >= best.moved)) continue;
          // A car whose tail rests in the grass is still recoverable: the
          // middle has to be inside the leg, the body has to clear the scenery.
          if (!inside(x, z, 0.6) || !held(x, z, heading, bounds, halfLength)) continue;
          if (!fits(x, z, heading, colliders, radius, halfLength)) continue;
          best = { x, z, heading, moved };
        }
      }
    }
  }
  if (best) return best;

  // --- Any clear floor -----------------------------------------------------
  // Headings are tried from the one the car had, so a recovered car still
  // points the way the player left it where that is possible.
  const headings = [state.heading, -state.heading, state.heading + Math.PI, state.heading + Math.PI / 2, state.heading - Math.PI / 2];
  for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) headings.push(0 + turn);
  let fallback = null;
  const consider = (x, z, heading, moved, ignore = null) => {
    if (moved > maxDistance || (fallback && moved >= fallback.moved)) return;
    if (!inside(x, z, 0.6) || !held(x, z, heading, bounds, halfLength)) return;
    if (!bodyClear(x, z, heading, ignore ? colliders.filter((box) => box !== ignore) : colliders, radius, halfLength)) return;
    if (!fallback || moved < fallback.moved) fallback = { x, z, heading, moved };
  };
  // Clear of the box the car is caught in beats clear of everything: a car can
  // always reverse out of one body, and that is better than "no clear floor".
  const escape = new Map();
  for (const box of colliders) {
    for (const offset of [halfLength, 0, -halfLength]) {
      const px = state.x + Math.sin(state.heading) * offset;
      const pz = state.z + Math.cos(state.heading) * offset;
      const nearestX = Math.max(box.minX, Math.min(px, box.maxX));
      const nearestZ = Math.max(box.minZ, Math.min(pz, box.maxZ));
      if ((px - nearestX) ** 2 + (pz - nearestZ) ** 2 < radius * radius) {
        escape.set(box, Math.hypot(state.x - nearestX, state.z - nearestZ));
        break;
      }
    }
  }
  const caught = [...escape.entries()].sort((a, b) => a[1] - b[1])[0]?.[0] || null;
  for (const surface of surfaces) {
    if (!surface || !(surface.y >= -0.2 && surface.y < 3)) continue;
    for (const heading of headings) {
      for (const jump of [2, 5, 9, 14, 20, 28, 40, 55, 70]) {
        for (const angle of [0, 0.8, -0.8, 1.6, -1.6]) {
          const x = state.x + Math.sin(heading + angle) * jump;
          const z = state.z + Math.cos(heading + angle) * jump;
          consider(x, z, heading, jump);
          if (caught) consider(x, z, heading, jump, caught);
        }
      }
    }
  }
  if (fallback) return fallback;

  return fallback;
}
