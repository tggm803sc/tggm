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

export function corridorTrafficYield(car, vehicle, lanes, traffic) {
  if (!vehicle || !overlapsLane(car, vehicle)) return { speed: car.baseSpeed, lane: null };
  const gap = (vehicle.z - car.z) * car.direction;
  if (Math.abs(gap) >= 50 || gap === 0) return { speed: car.baseSpeed, lane: null };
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

// Test-room traffic presets are gameplay approximations, not live traffic.
export function corridorFlowSpeed(mode, car) {
  if (mode === 'original') return car.authoredSpeed;
  if (mode === 'free-flow') return car.halfLength > 3 ? 24 : 27 + car.speedVariation;
  if (mode === 'busy') return car.halfLength > 3 ? 15 : 18 + car.speedVariation;
  return null;
}

export function corridorLeadGap(car, traffic) {
  let gap = Infinity;
  for (const other of traffic) {
    if (other === car || other.direction !== car.direction || !overlapsLane(car, other)) continue;
    const ahead = (other.z - car.z) * car.direction;
    if (ahead <= 0) continue;
    gap = Math.min(gap, Math.max(0, ahead - other.halfLength - car.halfLength - BUMPER_SPACE));
  }
  return gap;
}
