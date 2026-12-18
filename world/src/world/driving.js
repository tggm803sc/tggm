/**
 * Arcade vehicle model for the cargo van.
 *
 * A kinematic bicycle model with speed-sensitive steering, braking, reverse
 * and drag. Pure maths so the handling can be regression-tested without a
 * renderer, and the runtime only copies the resulting transform into Three.js.
 */

import { VEHICLE_TYPES, vehicleConfig } from './game/vehicle-config.js';
import { advanceStreetHandling, streetVehicleProfile } from './game/vehicle-street-handling.js';

// The van's tuning now lives with every other vehicle definition, so the
// driving model has no vehicle name baked into it. The exported spec keeps the
// 2.4 values and remains the default argument for stepVehicle.
export const VAN_SPEC = Object.freeze({ ...vehicleConfig(VEHICLE_TYPES.CARGO_VAN).tuning });
export const SEDAN_SPEC = Object.freeze({ ...vehicleConfig(VEHICLE_TYPES.PERFORMANCE_SEDAN).tuning });

export function vehicleSpec(id) {
  return { ...vehicleConfig(id).tuning };
}

export function createVehicleState(overrides = {}) {
  return {
    x: 0,
    z: 0,
    heading: 0,
    speed: 0,
    steer: 0,
    distance: 0,
    ...overrides,
  };
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/**
 * @param {object} state current vehicle state
 * @param {{throttle?:number, brake?:number, steer?:number, handbrake?:boolean, street?:object}} input -1..1
 * @param {number} dt seconds
 */
export function stepVehicle(state, input = {}, dt = 1 / 60, spec = VAN_SPEC) {
  const delta = clamp(dt, 0, 0.1);
  const throttle = clamp(Number(input.throttle) || 0, -1, 1);
  const brake = clamp(Number(input.brake) || 0, 0, 1);
  const steerInput = clamp(Number(input.steer) || 0, -1, 1);
  const street = input.street && advanceStreetHandling(state,{throttle,brake,steer:steerInput,street:input.street},delta,
    input.street.profile || streetVehicleProfile(null));

  let speed = state.speed;
  if (throttle > 0) {
    // Torque tapers near top speed, so the van pulls hard off the line and
    // settles into a cruise instead of accelerating in a straight line forever.
    const headroom = 1 - clamp(speed / spec.maxSpeed, 0, 1) * 0.8;
    speed += spec.acceleration * throttle * headroom * delta;
  }
  if (throttle < 0) {
    // Reverse is deliberately weak and only engages near a standstill.
    speed += (speed > 0.5 ? spec.brakeForce * throttle * 0.6 : spec.acceleration * 0.55 * throttle) * delta;
  }
  if (brake > 0) {
    // Brakes stop the van; they never drive it backwards.
    const stopping = spec.brakeForce * brake * delta;
    speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - stopping);
    if (Math.abs(speed) < 0.02) speed = 0;
  }
  if (!throttle && !brake) {
    // Coasting sheds speed through rolling resistance, aero drag and engine braking.
    const resistance = (spec.rollingResistance + Math.abs(speed) * spec.drag + spec.engineBrake) * delta;
    speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - resistance);
  }
  if (input.handbrake) speed *= 1 - Math.min(0.55, 2.2 * delta);
  if(street){
    speed+=street.deltaV;
    if(speed>0&&street.brakeDrag>0)speed=Math.max(0,speed-street.brakeDrag*delta);
  }
  // Releasing NOS bleeds off overspeed, not an abrupt jump to stock limit.
  const carriedCap=street&&state.street?.overboost&&state.speed>spec.maxSpeed?Math.max(0,state.speed-spec.maxSpeed-4.5*delta):0;
  speed = clamp(speed, -spec.reverseSpeed, spec.maxSpeed + Math.max(street?.boostedCap||0,carriedCap));
  if(street)street.state.overboost=speed>spec.maxSpeed;


  // Steering authority falls away at speed so the van does not spin on the highway.
  const authority = clamp(1 - Math.abs(speed) / spec.maxSpeed * 0.55, 0.35, 1);
  const targetSteer = steerInput * spec.maxSteer * authority;
  // Low-speed steering answers quickly (parking, three-point turns); at speed
  // the wheel still eases back to centre promptly.
  const rate = (Math.abs(steerInput) > 0.01 ? spec.steerSpeed : spec.steerReturn) * (0.62 + 0.38 * authority) * (street?.steerMultiplier||1);
  const steer = state.steer + clamp(targetSteer - state.steer, -rate * delta, rate * delta);

  const yawBoost = (input.handbrake ? spec.handbrakeYaw : 1) * (street?.yawMultiplier||1);
  const headingDelta = (speed / spec.wheelbase) * Math.tan(steer) * delta * spec.grip * yawBoost;
  // Deliberate high-speed drift should not turn a full-length car around in
  // one fast-frame pulse. Stock routes still use their exact original arc.
  const heading = state.heading + (street?.state.drift ? clamp(headingDelta,-3.15*delta,3.15*delta) : headingDelta);
  const travelHeading=heading+(street?.state.slip||0);
  const x = state.x + Math.sin(travelHeading) * speed * delta;
  const z = state.z + Math.cos(travelHeading) * speed * delta;
  return {
    x,
    z,
    heading,
    speed,
    steer,
    distance: state.distance + Math.abs(speed) * delta,
    ...(street?{street:street.state}:{}),
  };
}

export function speedKmh(state) {
  return Math.round(Math.abs(state?.speed || 0) * 3.6);
}

/** Keep the van inside the playable apron without stopping it dead. */
export function clampToBounds(state, bounds) {
  if (!bounds) return state;
  const { minX, maxX, minZ, maxZ } = bounds;
  const clampedX = Math.min(Math.max(state.x, minX), maxX);
  const clampedZ = Math.min(Math.max(state.z, minZ), maxZ);
  if (clampedX === state.x && clampedZ === state.z) return state;
  return { ...state, x: clampedX, z: clampedZ, speed: state.speed * 0.4,
    ...(state.street?{street:{...state.street,slip:0,drift:0,boosting:false,overboost:false}}:{}) };
}

/** Simple circle test used for trigger zones and building collisions. */
export function withinRadius(state, point, radius) {
  if (!state || !point) return false;
  const dx = state.x - point.x;
  const dz = state.z - point.z;
  return dx * dx + dz * dz <= radius * radius;
}

/** Resolve a circle against axis-aligned boxes so the van cannot drive through sheds. */
export function resolveObstacles(state, boxes, radius = 1.3) {
  let { x, z, speed } = state;
  let impact = 0;
  for (const box of boxes || []) {
    const nearestX = clamp(x, box.minX, box.maxX);
    const nearestZ = clamp(z, box.minZ, box.maxZ);
    const dx = x - nearestX;
    const dz = z - nearestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq >= radius * radius) continue;
    const dist = Math.sqrt(distSq) || 0.0001;
    const push = radius - dist;
    if (distSq === 0) {
      // Inside the box: push out along the shallowest axis.
      const toLeft = Math.abs(x - box.minX);
      const toRight = Math.abs(box.maxX - x);
      const toBack = Math.abs(z - box.minZ);
      const toFront = Math.abs(box.maxZ - z);
      const min = Math.min(toLeft, toRight, toBack, toFront);
      if (min === toLeft) x = box.minX - radius;
      else if (min === toRight) x = box.maxX + radius;
      else if (min === toBack) z = box.minZ - radius;
      else z = box.maxZ + radius;
    } else {
      x += (dx / dist) * push;
      z += (dz / dist) * push;
    }
    // Only motion into the obstacle loses speed. Without this a van nosed
    // into a wall could never reverse out: every frame damped the reverse
    // speed back to zero while the resolve pushed it into the wall again.
    const travel=(state.heading||0)+(state.speed>0?(state.street?.slip||0):0);
    const into = Math.sin(travel) * (dx / dist) + Math.cos(travel) * (dz / dist);
    if (speed * into <= 0) {
      const before = Math.abs(speed);
      speed *= 0.45;
      impact = Math.max(impact, before - Math.abs(speed));
    }
  }
  return { ...state, x, z, speed, impact };
}

/**
 * Resolve the whole vehicle body, not just its centre.
 *
 * A single circle cannot describe a 4.9 m van. With a 1.45 m radius the centre
 * stops 1.45 m from a wall, so the nose finishes a metre inside the building:
 * the body shows through the facade and the hood, cockpit and reversing lenses
 * sit inside geometry. Three circles along the body axis — nose, centre and
 * tail — with the half-width radius cover the footprint exactly, so the front
 * bumper is what meets the wall.
 *
 * The probe offsets and radius come from the vehicle definition, so a shorter
 * or wider vehicle keeps its own shape instead of inheriting the van's.
 */
export function resolveVehicleFootprint(state, boxes, { radius = 1.15, halfLength = 1.3 } = {}) {
  const sin = Math.sin(state.heading || 0);
  const cos = Math.cos(state.heading || 0);
  let x = state.x;
  let z = state.z;
  let speed = state.speed;
  let impact = 0;
  // Nose first: a head-on hit is reported against the bumper that touched it.
  for (const offset of [halfLength, 0, -halfLength]) {
    const probeX = x + sin * offset;
    const probeZ = z + cos * offset;
    const resolved = resolveObstacles({ ...state, x: probeX, z: probeZ, speed }, boxes, radius);
    x += resolved.x - probeX;
    z += resolved.z - probeZ;
    if (resolved.speed !== speed) {
      impact = Math.max(impact, Math.abs(speed) - Math.abs(resolved.speed));
      speed = resolved.speed;
    }
  }
  return { ...state, x, z, speed, impact,
    ...(state.street&&impact>0?{street:{...state.street,slip:state.street.slip*.24,
      drift:state.street.drift*.22,boosting:false,overboost:false}}:{}) };
}
