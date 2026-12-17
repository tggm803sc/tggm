import { createVehicleState, stepVehicle, SEDAN_SPEC } from '../driving.js';
import { armExit78, tickExit78, EXIT78_TRIAL } from '../exit78-race.js';

const TUNED = Object.freeze({ ...SEDAN_SPEC, acceleration: SEDAN_SPEC.acceleration * 1.12 });
export const TRIAL_CONTEXT = Object.freeze({ scene: EXIT78_TRIAL.scene, seated: true, closedCourse: true });

export function startTrial({ tuned = false, nitrous = false } = {}) {
  const { x, z } = EXIT78_TRIAL.start;
  const car = createVehicleState({ x, z, heading: Math.PI });
  return { car, race: armExit78({ ...TRIAL_CONTEXT, storyActive: false, x, z }), tuned, nitrous };
}

export function driveTrial(attempt, controls, elapsed) {
  const { car, race, tuned, nitrous } = attempt;
  if (!Number.isFinite(elapsed) || elapsed <= 0 || elapsed > 0.1) return attempt;
  if (race.phase === 'armed') {
    if (!controls.flash) return attempt;
    return { ...attempt, race: tickExit78(race, { ...TRIAL_CONTEXT, x: car.x, z: car.z, dt: elapsed, flash: true }) };
  }
  if (race.phase !== 'running') return attempt;
  const boosting = nitrous && controls.boost && controls.accelerate && !controls.brake && race.remaining >= elapsed;
  const base = tuned ? TUNED : SEDAN_SPEC;
  const spec = boosting ? { ...base, acceleration: base.acceleration * 1.5, maxSpeed: base.maxSpeed * 1.15 } : base;
  const next = stepVehicle(car, {
    throttle: controls.brake ? 0 : controls.accelerate ? 1 : 0,
    brake: controls.brake ? 1 : 0,
    steer: Number(!!controls.left) - Number(!!controls.right),
  }, elapsed, spec);
  if (Math.abs(next.x - EXIT78_TRIAL.laneX) > 7 || next.z < 95 || next.z > 204) {
    return { ...attempt, car: { ...car, speed: 0 }, race: { ...race, phase: 'aborted', boosting: false } };
  }
  return { ...attempt, car: next, race: tickExit78(race, {
    ...TRIAL_CONTEXT, x: next.x, z: next.z, dt: elapsed, nitrous: !!boosting,
  }) };
}
