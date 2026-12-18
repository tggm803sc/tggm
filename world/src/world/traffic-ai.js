/**
 * Midtown traffic AI.
 *
 * Pure simulation: signal phases, lane following, cornering, spacing, pedestrian
 * and obstacle detection, and cargo-van interaction. The renderer only copies
 * each car's transform into a mesh.
 *
 * The simulation advances in fixed 1/60 s steps no matter how the frame rate is
 * delivered, so a car that stops for a red light behaves the same at 20, 30 or
 * 60 fps.
 */
import { loopLength, sampleLoop } from './data/district.js';

const TAU = Math.PI * 2;
const STEP = 1 / 60;
const TURN_SPEED = 3.4;
const ACCEL = 4.2;
const BRAKE = 8.5;
const CAR_HALF_LENGTH = 2.15;
const CAR_HALF_WIDTH = 1.05;
const BODY_RADIUS = 0.5;
// Centre-to-centre distance a follower may never close below, even after an
// emergency stop by the car in front.
const MIN_CAR_GAP = 4.9;
const LANE_CHANGE_SECONDS = 0.9;

export const SIGNAL_CYCLE = 24;
export const SIGNAL_TIMELINE = {
  zGreen: [0, 10],
  zAmber: [10, 12.5],
  allRed: [12.5, 13.5],
  xGreen: [13.5, 20.5],
  xAmber: [20.5, 23],
  nightRed: [23, 24],
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export function wrap(value, length) {
  if (!Number.isFinite(length) || length <= 0) return 0;
  return ((value % length) + length) % length;
}

/** Signed shortest turn from `a` to `b`. */
export function angleDelta(a, b) {
  return ((((b - a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
}

export function turnToward(current, target, maxStep) {
  const delta = angleDelta(current, target);
  return current + clamp(delta, -maxStep, maxStep);
}

export function axisForHeading(heading) {
  return Math.abs(Math.sin(heading)) >= Math.abs(Math.cos(heading)) ? 'x' : 'z';
}

/** Signed distance from `from` to `to` travelling forward around a loop. */
export function aheadDistance(from, to, length) {
  const raw = to - from;
  if (!Number.isFinite(length) || length <= 0) return raw;
  const wrapped = ((raw % length) + length) % length;
  return wrapped;
}

/**
 * Signal phase for one axis at an intersection offset.
 * Green, amber and red are mutually exclusive on the two axes.
 */
export function phaseAt(now, axis, offset = 0, cycle = SIGNAL_CYCLE) {
  const t = wrap(now + offset, cycle);
  if (axis === 'z') {
    if (t < SIGNAL_TIMELINE.zGreen[1]) return 'green';
    if (t < SIGNAL_TIMELINE.zAmber[1]) return 'amber';
    return 'red';
  }
  if (t >= SIGNAL_TIMELINE.xGreen[0] && t < SIGNAL_TIMELINE.xGreen[1]) return 'green';
  if (t >= SIGNAL_TIMELINE.xAmber[0] && t < SIGNAL_TIMELINE.xAmber[1]) return 'amber';
  return 'red';
}

export function signalStateAt(system, now, axis, intersection) {
  return phaseAt(now, axis, intersection?.offset || 0, system?.cycle || SIGNAL_CYCLE);
}

/**
 * Player driving law check at Midtown junctions.
 *
 * Pure so the warning/fine rules can be tested without a renderer. Returns the
 * first violation found: running a red light inside a junction, or speeding.
 */
export function lawViolation(van, { system = null, time = 0, intersections = [], speedLimit = 16.7, junctionRadius = 14 } = {}) {
  if (!van || !Number.isFinite(van.x) || !Number.isFinite(van.z)) return null;
  const speed = Math.abs(Number(van.speed) || 0);
  if (speed > speedLimit) return { type: 'speeding', speed: Number(speed.toFixed(2)), limit: speedLimit };
  if (speed < 1) return null;
  const axis = axisForHeading(Number(van.heading) || 0);
  const list = system?.intersections?.length ? system.intersections : intersections;
  for (const intersection of list || []) {
    if (Math.hypot(van.x - intersection.x, van.z - intersection.z) > junctionRadius) continue;
    const phase = signalStateAt(system, time, axis, intersection);
    if (phase === 'red') return { type: 'red-light', intersectionId: intersection.id, axis };
  }
  return null;
}

/** Six Midtown intersections, staggered so the avenue gets a green wave. */
export function createTrafficLightSystem(intersections = [], { cycle = SIGNAL_CYCLE, offset = (index) => index * 4 } = {}) {
  const list = intersections.map((intersection, index) => ({
    id: intersection.id || `intersection-${index}`,
    name: intersection.name || `Intersection ${index + 1}`,
    x: Number(intersection.x) || 0,
    z: Number(intersection.z) || 0,
    offset: Number.isFinite(intersection.offset) ? intersection.offset : offset(index),
  }));
  return {
    cycle,
    intersections: list,
    stateAt(now, axis) {
      return list.map((intersection) => ({
        id: intersection.id,
        name: intersection.name,
        z: phaseAt(now, 'z', intersection.offset, cycle),
        x: phaseAt(now, 'x', intersection.offset, cycle),
      }));
    },
  };
}

/** Closest point on a closed lane, with lateral gap. */
export function projectOnLane(points = [], point = { x: 0, z: 0 }) {
  if (!points.length) return { x: point.x, z: point.z, along: 0, gap: Infinity };
  let best = { x: points[0].x, z: points[0].z, along: 0, gap: Infinity };
  let travelled = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    const t = length === 0 ? 0 : clamp(((point.x - a.x) * dx + (point.z - a.z) * dz) / (length * length), 0, 1);
    const x = a.x + dx * t;
    const z = a.z + dz * t;
    const gap = Math.hypot(point.x - x, point.z - z);
    if (gap < best.gap) best = { x, z, along: travelled + length * t, gap };
    travelled += length;
  }
  return best;
}

function laneApproaches(points, length, system) {
  const approaches = [];
  for (const intersection of system.intersections) {
    const projection = projectOnLane(points, { x: intersection.x, z: intersection.z });
    // A lane only serves an intersection when it actually runs through it.
    if (!projection || projection.gap > 9) continue;
    const sample = sampleLoop(points, wrap(projection.along + 0.5, length));
    const axis = axisForHeading(sample.heading);
    approaches.push({
      intersection,
      along: projection.along,
      axis,
      // Stop short of the crosswalk: crossing a 24 m avenue needs more room
      // than crossing a 16 m side street.
      setback: axis === 'x' ? 15.5 : 9,
    });
  }
  return approaches;
}

function laneCorners(points) {
  const corners = [];
  let along = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const c = points[(i + 2) % points.length];
    along += Math.hypot(b.x - a.x, b.z - a.z);
    const before = Math.atan2(b.x - a.x, b.z - a.z);
    const after = Math.atan2(c.x - b.x, c.z - b.z);
    if (Math.abs(angleDelta(before, after)) > 0.35) corners.push({ along, turn: angleDelta(before, after) });
  }
  return corners;
}

/** First lane sample that lands inside a static collider (expanded by the car). */
export function laneBlockedAhead(points, distance, obstacles = [], { from = 2, to = 22, step = 2, halfWidth = CAR_HALF_WIDTH + 0.15 } = {}) {
  for (let offset = from; offset <= to; offset += step) {
    const point = sampleLoop(points, distance + offset);
    if (!point) continue;
    for (const box of obstacles) {
      if (
        point.x >= box.minX - halfWidth &&
        point.x <= box.maxX + halfWidth &&
        point.z >= box.minZ - halfWidth &&
        point.z <= box.maxZ + halfWidth
      ) {
        return { distance: offset, box };
      }
    }
  }
  return null;
}

function carAabb(car) {
  const sin = Math.abs(Math.sin(car.heading));
  const cos = Math.abs(Math.cos(car.heading));
  const hx = CAR_HALF_WIDTH * cos + CAR_HALF_LENGTH * sin;
  const hz = CAR_HALF_WIDTH * sin + CAR_HALF_LENGTH * cos;
  return {
    minX: car.x - hx,
    maxX: car.x + hx,
    minZ: car.z - hz,
    maxZ: car.z + hz,
    tag: `traffic-${car.id}`,
  };
}

/** Every body a car must never occupy: pedestrians and the player on foot. */
function roadBodies(context) {
  const bodies = [];
  if (context.player) bodies.push({ point: context.player, radius: BODY_RADIUS });
  for (const body of context.peds || []) {
    if (body) bodies.push({ point: body, radius: BODY_RADIUS });
  }
  return bodies;
}

/** Circle-versus-oriented-box test between a car's new footprint and a body. */
function bodyContact(x, z, heading, bodies) {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  for (const { point, radius } of bodies) {
    const dx = point.x - x;
    const dz = point.z - z;
    const along = dx * sin + dz * cos;
    const lateral = dx * cos - dz * sin;
    if (Math.abs(lateral) <= CAR_HALF_WIDTH + radius && Math.abs(along) <= CAR_HALF_LENGTH + radius) return true;
  }
  return false;
}

/**
 * Build the traffic simulation.
 *
 * `spawns` is a test/QA seam: [{ laneIndex, distance, speed }]. Without it cars
 * are spread around each loop.
 */
export function createTrafficAI({
  lanes = [],
  intersections = [],
  density = 1,
  now = 0,
  signalSystem = null,
  signalCycle = SIGNAL_CYCLE,
  spawns = null,
} = {}) {
  const system = signalSystem || createTrafficLightSystem(intersections, { cycle: signalCycle });
  const cars = [];

  function addCar(lane, laneIndex, index, distance, speed) {
    const length = loopLength(lane.points);
    const point = sampleLoop(lane.points, distance) || { x: 0, z: 0, heading: 0 };
    const cruise = Math.max(1, (lane.speed || 8) * (0.85 + ((index * 0.17) % 0.3)));
    const car = {
      id: `${lane.id}-${index}`,
      index,
      laneIndex,
      laneId: lane.id,
      points: lane.points,
      length,
      distance: wrap(distance, length),
      speed: Number.isFinite(speed) ? speed : cruise,
      cruise,
      heading: point.heading,
      x: point.x,
      z: point.z,
      approaches: laneApproaches(lane.points, length, system),
      corners: laneCorners(lane.points),
      reason: 'cruise',
      braking: false,
      waiting: false,
      targetSpeed: cruise,
      blockedFor: 0,
      laneCooldown: 0,
      blend: null,
    };
    cars.push(car);
    return car;
  }

  if (Array.isArray(spawns) && spawns.length) {
    for (const spawn of spawns) {
      const lane = lanes[spawn.laneIndex];
      if (!lane) continue;
      addCar(lane, spawn.laneIndex, cars.length, Number(spawn.distance) || 0, spawn.speed);
    }
  } else {
    lanes.forEach((lane, laneIndex) => {
      const length = loopLength(lane.points);
      const count = Math.max(1, Math.round((lane.cars || 1) * density));
      for (let i = 0; i < count; i += 1) {
        addCar(lane, laneIndex, i, (length / count) * i + laneIndex * 7);
      }
    });
  }

  let time = Number(now) || 0;
  let accumulator = 0;
  const laneRefs = lanes.map((lane, index) => ({ index, id: lane.id, points: lane.points, length: loopLength(lane.points) }));

  /** A car stopped inside a junction blocks the box until it clears. */
  function junctionOccupied(car, intersection) {
    for (const other of cars) {
      if (other === car || other.speed > 1.2) continue;
      // 7.5 m is inside the box on every approach: a car waiting at its own
      // stop line (9 m out) must never read as blocking the crossing traffic.
      if (Math.hypot(other.x - intersection.x, other.z - intersection.z) <= 7.5) return true;
    }
    return false;
  }

  /**
   * Find a parallel lane running the same way within one carriageway width and
   * clear enough to move into. This is what makes an overtake a real lane
   * change instead of a car waiting forever behind a stopped van.
   */
  function adjacentLane(car) {
    for (const lane of laneRefs) {
      if (lane.index === car.laneIndex) continue;
      const projection = projectOnLane(lane.points, car);
      if (projection.gap < 2.2 || projection.gap > 6) continue;
      const point = sampleLoop(lane.points, projection.along);
      if (!point || Math.abs(angleDelta(car.heading, point.heading)) > 0.35) continue;
      let clear = true;
      for (const other of cars) {
        if (other === car || other.laneIndex !== lane.index) continue;
        const ahead = aheadDistance(projection.along, other.distance, lane.length);
        if (ahead < 9 || ahead > lane.length - 5) {
          clear = false;
          break;
        }
      }
      if (clear) return { lane, projection, point };
    }
    return null;
  }

  function maybeChangeLane(car, dt) {
    if (car.laneCooldown > 0) car.laneCooldown = Math.max(0, car.laneCooldown - dt);
    const stuck = car.speed < 1 && ['spacing', 'obstacle', 'van'].includes(car.reason);
    if (!stuck) {
      car.blockedFor = 0;
      return;
    }
    car.blockedFor = (car.blockedFor || 0) + dt;
    if (car.blockedFor < 3 || car.laneCooldown > 0) return;
    // Never straddle a junction: the move would confuse the signal logic.
    if (car.approaches.some((approach) => aheadDistance(car.distance, approach.along, car.length) < 26)) return;
    const next = adjacentLane(car);
    if (!next) return;
    const { lane, projection, point } = next;
    car.blend = { dx: car.x - point.x, dz: car.z - point.z, remaining: 1 };
    car.points = lane.points;
    car.length = lane.length;
    car.laneIndex = lane.index;
    car.laneId = lane.id;
    car.distance = wrap(projection.along, lane.length);
    car.approaches = laneApproaches(lane.points, lane.length, system);
    car.corners = laneCorners(lane.points);
    car.blockedFor = 0;
    car.laneCooldown = 9;
    car.reason = 'lane-change';
  }

  function planFor(car, context) {
    let target = car.cruise;
    let reason = 'cruise';
    const bind = (value, why) => {
      if (value < target - 1e-6) {
        target = Math.max(0, value);
        reason = why;
      }
    };

    // Slow before a 90° corner and turn through it.
    let corner = null;
    for (const entry of car.corners) {
      const distance = aheadDistance(car.distance, entry.along, car.length);
      if (distance < 30 && (!corner || distance < corner.distance)) corner = { distance, turn: entry.turn };
    }
    if (corner) bind(Math.max(TURN_SPEED, (corner.distance - 2) * 1.1), 'turn');

    // Keep a real centre-to-centre gap behind the car in front.
    let leader = null;
    for (const other of cars) {
      if (other === car || other.laneIndex !== car.laneIndex) continue;
      const gap = aheadDistance(car.distance, other.distance, car.length);
      if (gap > 0.01 && gap < 26 && (!leader || gap < leader.gap)) leader = { gap, car: other };
    }
    if (leader) {
      const room = leader.gap - 6.4;
      const following = Math.min(Math.max(0, room) * 1.2, leader.car.speed + Math.max(0, room) * 0.8);
      bind(following, 'spacing');
      if (leader.gap < 7) bind(0, 'spacing');
    }

    // The player's cargo van: stop behind it when it is in this lane.
    if (context.van) {
      const projection = projectOnLane(car.points, context.van);
      if (projection && projection.gap <= 3.4) {
        const forward = aheadDistance(car.distance, projection.along, car.length);
        if (forward > 0.2 && forward < 26) {
          const gap = forward - 8.2;
          bind(gap <= 1 ? 0 : gap * 1.2, 'van');
        }
      }
      // A van cutting across the junction is caught by plain proximity, not
      // only by projecting it onto this lane.
      const dx = context.van.x - car.x;
      const dz = context.van.z - car.z;
      const range = Math.hypot(dx, dz);
      const ahead = dx * Math.sin(car.heading) + dz * Math.cos(car.heading);
      if (range < 12 && ahead > 0) {
        const gap = range - 4.4;
        bind(gap <= 1 ? 0 : gap * 1.3, 'van');
      }
    }

    // The player on foot is a body in the road, not a ghost. Brake earlier
    // than for a pedestrian so a 12 m/s car can still stop short.
    if (context.player) {
      const projection = projectOnLane(car.points, context.player);
      if (projection && projection.gap <= 3.2) {
        const forward = aheadDistance(car.distance, projection.along, car.length);
        if (forward > 0.2 && forward < 26) {
          const room = forward - 7.8;
          bind(room <= 0.4 ? 0 : room * 1.9, 'player');
        }
      }
    }

    // Pedestrians in the carriageway always win.
    let pedestrian = null;
    for (const body of context.peds || []) {
      if (!body) continue;
      const projection = projectOnLane(car.points, body);
      if (!projection || projection.gap > 2.8) continue;
      const forward = aheadDistance(car.distance, projection.along, car.length);
      if (forward <= 0.2 || forward > 22) continue;
      if (!pedestrian || forward < pedestrian.forward) pedestrian = { forward, body };
    }
    if (pedestrian) {
      const room = pedestrian.forward - 7.2;
      bind(room <= 0.4 ? 0 : room * 1.6, 'pedestrian');
    }

    // Reserve the physical zebra until the walker reaches the far curb.
    // Project this lane's own z position across the stripes, not a midpoint
    // that only happens to represent one of the two traffic directions.
    let crossingGap=Infinity;
    for(const crossing of context.crossings||[]){
      if(axisForHeading(car.heading)!==crossing.axis||car.z<=crossing.nearZ||car.z>=crossing.farZ)continue;
      const direction=Math.sign(Math.sin(car.heading));
      const edge=crossing.x-direction*(crossing.halfWidth+CAR_HALF_LENGTH+.55);
      const gap=(edge-car.x)*direction;
      if(gap>=-.045&&gap<31)crossingGap=Math.min(crossingGap,Math.max(0,gap));
    }
    if(crossingGap<Infinity)bind(Math.sqrt(2*3.4*crossingGap),'crosswalk');

    // Buildings, kerbs and parked cars: never drive into the box.
    const blocked = laneBlockedAhead(car.points, car.distance, context.obstacles || []);
    if (blocked) {
      // Samples are 2 m apart, so the real near edge is at most the recorded
      // distance. Stop early enough that the car never touches the box.
      bind(blocked.distance <= 18 ? 0 : (blocked.distance - 18) * 2, 'obstacle');
    }

    // Traffic signals. Amber is only obeyed when the car can stop in time.
    let hold = null;
    for (const approach of car.approaches) {
      const forward = aheadDistance(car.distance, approach.along, car.length);
      const gap = forward - approach.setback;
      if (gap < -1.5 || forward > 55) continue;
      const phase = signalStateAt(system, time, approach.axis, approach.intersection);
      // A green light does not license driving into a junction that has not
      // cleared: that is how grids lock up. Wait outside the box instead.
      if (phase === 'green' && !junctionOccupied(car, approach.intersection)) continue;
      if (phase === 'amber' && gap < (car.speed * car.speed) / 12) continue;
      bind(gap <= 0.6 ? 0 : Math.sqrt(Math.max(0, gap) * 12), phase === 'green' ? 'junction' : 'signal');
      hold = { approach, phase };
      break;
    }

    return { car, target, reason, hold, leader, crossingGap };
  }

  function tick(dt, context) {
    time += dt;
    for (const car of cars) maybeChangeLane(car, dt);
    const plans = cars.map((car) => planFor(car, context));
    const bodies = roadBodies(context);
    for (const plan of plans) {
      const car = plan.car;
      const braking = plan.target < car.speed - 0.05;
      if (plan.target < car.speed) car.speed = Math.max(plan.target, car.speed - BRAKE * dt);
      else car.speed = Math.min(plan.target, car.speed + ACCEL * dt);
      car.speed = clamp(car.speed, 0, car.cruise);
      const previous = car.distance;
      const intended=car.speed*dt;
      car.distance=wrap(car.distance+Math.min(intended,plan.crossingGap),car.length);
      if(plan.crossingGap<intended)car.speed=0;
      // Hard car-to-car guard: the spacing planner should make this rare, but
      // a leader that brakes hard must never end up overlapped.
      if (plan.leader) {
        const gap = aheadDistance(car.distance, plan.leader.car.distance, car.length);
        if (gap < MIN_CAR_GAP) {
          car.distance = wrap(plan.leader.car.distance - MIN_CAR_GAP, car.length);
          car.speed = Math.min(car.speed, Math.max(0, plan.leader.car.speed * 0.5));
        }
      }

      // A red light must never be run: clamp a creeping car to the stop line.
      if (plan.hold && car.speed < 1.2) {
        const approach = plan.hold.approach;
        if (plan.reason === 'junction' || signalStateAt(system, time, approach.axis, approach.intersection) !== 'green') {
          const forward = aheadDistance(car.distance, approach.along, car.length);
          if (forward < approach.setback && forward > -0.6) {
            car.distance = wrap(approach.along - approach.setback, car.length);
            car.speed = 0;
          }
        }
      }

      let point = sampleLoop(car.points, car.distance);
      // Last line of defence: a body that stepped in too late is never driven
      // through. Roll the car back this tick and hold it at the contact point.
      if (point && bodies.length && bodyContact(point.x, point.z, point.heading, bodies)) {
        car.distance = previous;
        car.speed = 0;
        point = sampleLoop(car.points, car.distance) || point;
      }
      if (point) {
        car.x = point.x;
        car.z = point.z;
        // Slide across to the new lane instead of snapping sideways.
        if (car.blend) {
          car.x += car.blend.dx * car.blend.remaining;
          car.z += car.blend.dz * car.blend.remaining;
          car.blend.remaining = Math.max(0, car.blend.remaining - dt / LANE_CHANGE_SECONDS);
          if (car.blend.remaining === 0) car.blend = null;
        }
        const maxTurn = (1.8 + Math.min(2.2, car.speed * 0.18)) * dt;
        car.heading = turnToward(car.heading, point.heading, maxTurn);
      }
      car.braking = braking;
      car.reason = plan.reason;
      car.targetSpeed = plan.target;
      car.waiting = plan.target <= 0.2 && car.speed < 0.15;
    }
  }

  function update(delta, context = {}) {
    accumulator += clamp(Number(delta) || 0, 0, 0.5);
    let guard = 0;
    while (accumulator + 1e-9 >= STEP && guard < 120) {
      tick(STEP, context);
      accumulator -= STEP;
      guard += 1;
    }
    if (accumulator < 1e-9) accumulator = 0;
    return cars;
  }

  return {
    cars,
    system,
    get time() {
      return time;
    },
    get accumulator() {
      return accumulator;
    },
    update,
    /** QA seam: jump the signal clock without teleporting cars. */
    setTime(value) {
      time = Number(value) || 0;
      accumulator = 0;
    },
    vehicleSnapshot(limit = cars.length) {
      return cars.slice(0, limit).map((car) => ({
        id: car.id,
        lane: car.laneId,
        x: Number(car.x.toFixed(2)),
        z: Number(car.z.toFixed(2)),
        speed: Number(car.speed.toFixed(2)),
        heading: Number(car.heading.toFixed(2)),
        reason: car.reason,
        waiting: car.waiting,
      }));
    },
    signalSnapshot() {
      return system.stateAt(time, 'z');
    },
    obstacleBoxes() {
      return cars.map(carAabb);
    },
  };
}
