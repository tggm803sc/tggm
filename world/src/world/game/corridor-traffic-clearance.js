// Corridor NPCs share the actual collider volume in either travel direction.
// Aim for a comfortable crawl at distance, but cap travel against the front
// bumper even when a slow rendered frame cannot decelerate a fast truck.
const PLAYER_HALF_WIDTH = 1.2;
const PLAYER_HALF_LENGTH = 2.4;
const BUMPER_SPACE = 0.65;
const LATERAL_SPACE = 0.2;

function overlapsLane(car, vehicle) {
  return Math.abs(vehicle.x - car.x) < car.halfWidth + (vehicle.halfWidth ?? PLAYER_HALF_WIDTH) + LATERAL_SPACE;
}

export function corridorTrafficClearance(car, vehicle) {
  if (!vehicle || !overlapsLane(car, vehicle)) return Infinity;
  const gap = (vehicle.z - car.z) * car.direction;
  if (gap <= 0) return Infinity;
  return Math.max(0, gap - car.halfLength - (vehicle.halfLength ?? PLAYER_HALF_LENGTH) - BUMPER_SPACE);
}

function approachingLane(car, vehicle) {
  if (!Number.isFinite(vehicle?.heading) || !Number.isFinite(vehicle?.speed)) return false;
  const lateral = Math.sin(vehicle.heading) * vehicle.speed;
  if (Math.sign(lateral) !== Math.sign(car.x - vehicle.x)) return false;
  return overlapsLane(car, { ...vehicle, x: vehicle.x + lateral * 0.65 });
}

export function corridorTrafficYield(car, vehicle, lanes, traffic) {
  if (!vehicle) return { speed: car.baseSpeed, lane: null };
  const inLane = overlapsLane(car, vehicle);
  const merging = approachingLane(car, vehicle);
  if (!inLane && !merging) return { speed: car.baseSpeed, lane: null };
  const gap = (vehicle.z - car.z) * car.direction;
  if (Math.abs(gap) >= 50 || gap === 0) return { speed: car.baseSpeed, lane: null };
  if (!inLane) {
    // Lift off for a car moving toward our lane ahead of us, but don't treat
    // the adjacent pavement as occupied or stop the freeway pre-emptively.
    return { speed: gap > 0 && gap < 30 ? Math.min(car.baseSpeed, Math.max(7, gap*.63)) : car.baseSpeed, lane: null };
  }
  const frontClearance = corridorTrafficClearance(car, vehicle);
  const speed = gap > 0
    ? Math.min(car.baseSpeed, Math.sqrt(2 * 4.2 * frontClearance))
    : Math.min(car.baseSpeed, Math.max(6, (-gap - 8) * 0.9));
  let lane = null;
  if (Math.abs(gap) < 38 && car.targetX == null) {
    // Prefer the center passing lane; don't shift into an occupied lane or
    // into a shoulder/other carriageway to let a car through.
    const middle = lanes[Math.floor(lanes.length / 2)];
    lane = lanes.filter(x => Math.abs(x - car.x) > 0.5 && Math.abs(x - car.x) < 5 &&
      !overlapsLane({ ...car, x }, vehicle) &&
      !traffic.some(other => other !== car && Math.abs(other.z - car.z) < 13 &&
        Math.min(Math.abs(other.x - x), Math.abs((other.targetX ?? other.x) - x)) <
        car.halfWidth + other.halfWidth + LATERAL_SPACE))
      .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b)[0] ?? null;
  }
  return { speed, lane };
}

/** Test the arrival footprint rather than the car's current far-end pose. */
export function corridorTrafficWrapOccupied(car, vehicle, entryZ) {
  return Boolean(vehicle && overlapsLane(car, vehicle) &&
    Math.abs(vehicle.z - entryZ) < car.halfLength + (vehicle.halfLength ?? PLAYER_HALF_LENGTH) + BUMPER_SPACE);
}
