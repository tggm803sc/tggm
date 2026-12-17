/**
 * TGG Vehicle Reality — suspension and body motion.
 *
 * Per-wheel spring-damper suspension driven by road height under each wheel.
 * One corner on a kerb compresses; both front wheels on a kerb dive the nose.
 * Bump stops on compression, droop limits on rebound. Body roll, pitch and
 * heave are derived from the wheel displacements so the chassis leans into
 * corners and squats under throttle.
 *
 * Disabled by default (`suspension: false`) so existing rigs keep their pose.
 * The session enables it per vehicle via `applySuspension(vehicleState, wheelHits, dt)`.
 */
import { VEHICLE_MOTION_DEFAULTS, SUSPENSION_DEFAULTS } from './vehicle-motion.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Critically-damped-ish second order step; stable for the frame rates we see. */
function springStep(value, velocity, target, stiffness, damping, step) {
  const accel = (target - value) * stiffness - velocity * damping;
  const nextVelocity = velocity + accel * step;
  return [value + nextVelocity * step, nextVelocity];
}

/** One wheel's suspension state. */
function makeWheelSuspension({ x, z, restLength = 0.35 }) {
  return {
    x, z,                      // wheel position relative to chassis
    restLength,
    compression: 0,            // 0..1, how far the spring is compressed
    velocity: 0,
    travel: 0,                 // metres of suspension travel
    contact: false,            // wheel touching ground
  };
}

/**
 * Apply suspension to one vehicle for one frame.
 *
 * `wheelHits` is an array of { x, z, groundY, contact } per wheel in chassis
 * space. Returns per-wheel displacements and body pose deltas:
 *   { wheels: [{ compression, travel }], body: { pitch, roll, heave } }
 *
 * Pure maths: no THREE, no renderer, testable headlessly.
 */
export function applySuspension(wheelHits, { dt = 0, stiffness = SUSPENSION_DEFAULTS.stiffness, damping = SUSPENSION_DEFAULTS.damping, maxCompression = SUSPENSION_DEFAULTS.maxCompression, maxDroop = SUSPENSION_DEFAULTS.maxDroop, bumpStop = SUSPENSION_DEFAULTS.bumpStop, bumpStopStiffness = SUSPENSION_DEFAULTS.bumpStopStiffness } = {}) {
  const wheels = [];
  for (const hit of wheelHits) {
    const ws = hit._suspension || makeWheelSuspension(hit);
    hit._suspension = ws;

    const targetCompression = hit.contact ? Math.max(0, Math.min(1, (ws.restLength - Math.max(0, hit.groundY - (ws.restLength - 0.35))) / ws.restLength)) : 0;
    const [nextComp, nextVel] = springStep(ws.compression, ws.velocity, targetCompression, stiffness, damping, dt);
    ws.compression = clamp(nextComp, 0, 1);
    ws.velocity = nextVel;

    // Bump stop on hard compression.
    if (ws.compression > maxCompression) {
      const over = ws.compression - maxCompression;
      ws.compression = maxCompression + Math.min(over, bumpStop);
    }
    // Droop limit on rebound.
    if (ws.compression < maxDroop && !hit.contact) ws.compression = maxDroop;

    ws.travel = ws.compression * (maxCompression + bumpStop);
    ws.contact = hit.contact;
    wheels.push({ x: ws.x, z: ws.z, compression: ws.compression, travel: ws.travel, contact: ws.contact });
  }

  // Body pose from wheel displacements.
  // Pitch: front minus rear compression (positive = nose down).
  const front = wheels.filter((w) => w.z > 0);
  const rear = wheels.filter((w) => w.z < 0);
  const left = wheels.filter((w) => w.x < 0);
  const right = wheels.filter((w) => w.x > 0);

  const frontAvg = front.length ? front.reduce((s, w) => s + w.compression, 0) / front.length : 0;
  const rearAvg = rear.length ? rear.reduce((s, w) => s + w.compression, 0) / rear.length : 0;
  const leftAvg = left.length ? left.reduce((s, w) => s + w.compression, 0) / left.length : 0;
  const rightAvg = right.length ? right.reduce((s, w) => s + w.compression, 0) / right.length : 0;

  const pitch = (frontAvg - rearAvg) * 0.08;   // radians, max ~8 degrees
  const roll = (rightAvg - leftAvg) * 0.06;    // radians, max ~6 degrees
  const heave = -(frontAvg + rearAvg) / 2 * 0.12; // metres down

  return { wheels, body: { pitch, roll, heave } };
}

export function createSuspensionRig(numWheels = 4) {
  const wheels = [];
  for (let i = 0; i < numWheels; i += 1) wheels.push(makeWheelSuspension({ x: 0, z: 0 }));
  return {
    wheels,
    apply(wheelHits, opts) {
      return applySuspension(wheelHits, opts);
    },
  };
}

export { clamp, VEHICLE_MOTION_DEFAULTS, SUSPENSION_DEFAULTS };
