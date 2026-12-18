import { createVehicleState, stepVehicle, SEDAN_SPEC, vehicleSpec } from '../driving.js';
import { armExit78, tickExit78, EXIT78_TRIAL } from '../exit78-race.js';

const TUNED = Object.freeze({ ...SEDAN_SPEC, acceleration: SEDAN_SPEC.acceleration * 1.12 });
export const TRIAL_CONTEXT = Object.freeze({ scene: EXIT78_TRIAL.scene, seated: true, closedCourse: true });

export const ROLLING_SPEED = Object.freeze({ min: 2.1, max: 7.6 });

export function startTrial({ tuned = false, nitrous = false, rolling = false, vehicleId = null, course = EXIT78_TRIAL } = {}) {
  const { x, z } = course.start;
  const car = createVehicleState({ x, z, heading: course.heading ?? Math.PI });
  const context = course === EXIT78_TRIAL ? TRIAL_CONTEXT : { ...TRIAL_CONTEXT, scene: course.scene };
  return { car, race: armExit78({ ...context, storyActive: false, x, z }, course), tuned, nitrous, rolling, vehicleId, course, context };
}

export function driveTrial(attempt, controls, elapsed) {
  const { car, race, tuned, nitrous, rolling, vehicleId, course, context } = attempt;
  if (!Number.isFinite(elapsed) || elapsed <= 0 || elapsed > 0.1) return attempt;
  if (race.phase === 'armed') {
    if (!rolling) {
      if (!controls.flash) return attempt;
      return { ...attempt, race: tickExit78(race, { ...context, x: car.x, z: car.z, dt: elapsed, flash: true }, course) };
    }
    const next = stepVehicle(car, {
      throttle: controls.brake ? 0 : controls.accelerate ? 0.65 : 0,
      brake: controls.brake ? 1 : 0,
    }, elapsed, { ...SEDAN_SPEC, maxSpeed: ROLLING_SPEED.max });
    if (Math.hypot(next.x - course.start.x, next.z - course.start.z) > course.start.radius)
      return { ...attempt, car: { ...car, speed: 0 }, race: { ...race, phase: 'aborted', rollingStarted: false } };
    const rollingStarted = !!controls.flash && next.speed >= ROLLING_SPEED.min;
    return { ...attempt, car: next, race: {
      ...tickExit78(race, { ...context, x: next.x, z: next.z, dt: elapsed, flash: rollingStarted }, course),
      rollingStarted,
    } };
  }
  if (race.phase !== 'running') return attempt;
  const boosting = nitrous && controls.boost && controls.accelerate && !controls.brake && race.remaining >= elapsed;
  const stock = vehicleId ? vehicleSpec(vehicleId) : SEDAN_SPEC;
  const base = tuned ? (vehicleId ? { ...stock, acceleration: stock.acceleration * 1.12 } : TUNED) : stock;
  const spec = boosting ? { ...base, acceleration: base.acceleration * 1.5, maxSpeed: base.maxSpeed * 1.15 } : base;
  const next = stepVehicle(car, {
    throttle: controls.brake ? 0 : controls.accelerate ? 1 : 0,
    brake: controls.brake ? 1 : 0,
    steer: Number(!!controls.left) - Number(!!controls.right),
  }, elapsed, spec);
  if (Math.abs(next.x - course.laneX) > 7 || next.z < (course.minZ ?? 95) || next.z > (course.maxZ ?? 204)) {
    return { ...attempt, car: { ...car, speed: 0 }, race: { ...race, phase: 'aborted', boosting: false } };
  }
  return { ...attempt, car: next, race: tickExit78(race, {
    ...context, x: next.x, z: next.z, dt: elapsed, nitrous: !!boosting,
  }, course) };
}
