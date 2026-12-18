/** Boardable city shuttle on the existing Chester Main Street pavement. Local
 * coordinates are shared across the Family House and neighbourhood frames. */
const stop = (id, name, x, laneZ, curbZ) => Object.freeze({ id, name, x, z: laneZ, curb: Object.freeze({ x, z: curbZ }) });
export const CHESTER_BUS_FARE = 2;
export const CHESTER_BUS_DRIVER_PAY = 12;
export const CHESTER_BUS_STOPS = Object.freeze([
  // Board west of Seventh instead of dwelling across the family garage
  // throat. Leave space behind this stop for the separate ambient 77X coach.
  stop('main-seventh', 'Main & 7th', -6.8, 14.7, 17.6),
  stop('chester-counter', 'Chester Counter', -26, 14.7, 18),
  stop('west-main', 'West Main', -70, 14.7, 18),
  stop('north-main', 'North Main', -48, 9.3, 5.6),
  stop('family-block', 'Family Block', -13, 9.3, 5.6),
]);
const DWELL = 9;
const CRUISE = 8;
const ACCEL = 3;
const BRAKE = 4;
const LANE_CENTER = 12;
const TURN_RADIUS = 2.7;
const LEFT = -83;
// Keep the eastern turn west of the private drive, even while the bus is
// sweeping both lanes. The 77X still has a separate east-side berth.
const RIGHT = -5.6;

function line(from, to) {
  return { length: Math.abs(to.x - from.x), at: (p) => ({
    x: from.x + (to.x - from.x) * p, z: from.z, heading: Math.sign(to.x - from.x) * Math.PI / 2,
  }) };
}
function turn(x, direction) {
  return { length: Math.PI * TURN_RADIUS, at: (p) => {
    const angle = p * Math.PI;
    return {
      x: x + direction * TURN_RADIUS * Math.sin(angle),
      z: LANE_CENTER - direction * TURN_RADIUS * Math.cos(angle),
      heading: direction * Math.PI / 2 - angle,
    };
  } };
}
const path = [
  [line(CHESTER_BUS_STOPS[0], CHESTER_BUS_STOPS[1])],
  [line(CHESTER_BUS_STOPS[1], CHESTER_BUS_STOPS[2])],
  [line(CHESTER_BUS_STOPS[2], { x: LEFT }), turn(LEFT, -1), line({ x: LEFT, z: 9.3 }, CHESTER_BUS_STOPS[3])],
  [line(CHESTER_BUS_STOPS[3], CHESTER_BUS_STOPS[4])],
  [line(CHESTER_BUS_STOPS[4], { x: RIGHT }), turn(RIGHT, 1), line({ x: RIGHT, z: 14.7 }, CHESTER_BUS_STOPS[0])],
].map(parts => ({ parts, length: parts.reduce((sum, p) => sum + p.length, 0) }));

export function chesterBusPose(index, distance = 0, offset = 0) {
  const leg = path[index];
  let remaining = Math.min(leg.length, Math.max(0, distance));
  for (const part of leg.parts) {
    if (remaining <= part.length) {
      const pose = part.at(remaining / part.length);
      return { ...pose, z: pose.z + offset };
    }
    remaining -= part.length;
  }
  throw new RangeError('Chester bus distance outside route');
}

export function chesterBusBody({ x, z, heading }) {
  const dx = Math.abs(Math.sin(heading)) * 3.1 + Math.abs(Math.cos(heading)) * 1.1;
  const dz = Math.abs(Math.cos(heading)) * 3.1 + Math.abs(Math.sin(heading)) * 1.1;
  return { minX: x - dx, maxX: x + dx, minZ: z - dz, maxZ: z + dz, minY: 0, maxY: 3.05, tag: 'chester-local-bus' };
}

const clamp = n => Math.min(1, Math.max(0, Number(n) || 0));

export function makeChesterBusService(offset = 0) {
  let stopIndex = 0, distance = 0, dwell = DWELL, speed = 0, role = null;
  let request = false, legs = 0, started = false;
  const curb = (i = stopIndex) => ({ ...CHESTER_BUS_STOPS[i].curb, z: CHESTER_BUS_STOPS[i].curb.z + offset });
  const read = () => ({
    ...chesterBusPose(stopIndex, distance, offset),
    stop: CHESTER_BUS_STOPS[stopIndex], next: CHESTER_BUS_STOPS[(stopIndex + 1) % path.length],
    curb: curb(), atStop: dwell > 0, dwell, speed, role, request, legs, started,
  });
  const arrive = () => {
    stopIndex = (stopIndex + 1) % path.length;
    distance = speed = 0;
    dwell = DWELL;
    if (role) legs++;
  };

  return {
    read, curb,
    board(nextRole = 'passenger') {
      if (role || dwell <= 0 || !['passenger', 'driver'].includes(nextRole)) return false;
      role = nextRole; request = started = false; legs = 0;
      dwell = Math.max(dwell, 2);
      return true;
    },
    requestStop() {
      if (!role) return false;
      request = true;
      return true;
    },
    leave() {
      if (!role || !request || dwell <= 0) return null;
      const receipt = { role, legs, curb: curb(), stop: CHESTER_BUS_STOPS[stopIndex] };
      role = null; request = started = false; legs = 0; dwell = DWELL;
      return receipt;
    },
    step(seconds, { gas = 0, brake = 0, clear = () => true } = {}) {
      const dt = Math.min(.1, Math.max(0, Number(seconds) || 0));
      if (dwell > 0) {
        if (request || role === 'driver' && (!gas || dwell > DWELL - 1.3)) {
          // Keep doors open until safe curb exit succeeds. Drivers must dwell
          // long enough for riders before holding the throttle to depart.
          if (!request && dwell > DWELL - 1.3) dwell -= dt;
          return read();
        }
        dwell = Math.max(0, dwell - (role === 'driver' ? dt * 6 : dt));
        if (dwell > 1e-6) return read();
        dwell = 0;
      }
      const remaining = path[stopIndex].length - distance;
      const available = Math.sqrt(2 * BRAKE * remaining);
      // Guided service: throttle/brake are analog; the bus follows road lanes
      // and serves every stop rather than allowing off-route shortcuts.
      const target = Math.min(CRUISE * (role === 'driver' ? clamp(gas) * (1 - clamp(brake)) : 1), available);
      const nextSpeed = speed + Math.max(-BRAKE * dt, Math.min(ACCEL * dt, target - speed));
      const change = Math.min(remaining, nextSpeed * dt);
      if (!clear(chesterBusPose(stopIndex, distance + change, offset), read())) {
        speed = 0; return read();
      }
      speed = nextSpeed;
      distance += change;
      if (distance > 0) started = true;
      if (remaining - change < .025) arrive();
      return read();
    },
  };
}

export function settleChesterBus(save, { role, legs } = {}) {
  if (!['passenger', 'driver'].includes(role) || (role === 'driver' && !(legs > 0))) return { ok: true, save, amount: 0 };
  const cash = Number(save?.profile?.cash) || 0;
  const amount = role === 'driver' ? CHESTER_BUS_DRIVER_PAY * legs : -CHESTER_BUS_FARE;
  if (cash + amount < 0) return { ok: false, save, amount: 0 };
  return { ok: true, amount, save: { ...save, profile: { ...save.profile, cash: cash + amount } } };
}
