import { createVehicleState, stepVehicle, SEDAN_SPEC, vehicleSpec } from '../driving.js';
import { armExit78, tickExit78, EXIT78_TRIAL } from '../exit78-race.js';

const TUNED = Object.freeze({ ...SEDAN_SPEC, acceleration: SEDAN_SPEC.acceleration * 1.12 });
export const TRIAL_CONTEXT = Object.freeze({ scene: EXIT78_TRIAL.scene, seated: true, closedCourse: true });

const pedal = value => Math.max(0, Math.min(1, Number(value) || 0));

export const ROLLING_SPEED = Object.freeze({ min: 2.1, max: 7.6 });

export function startTrial({ tuned = false, nitrous = false, rolling = false, vehicleId = null } = {}) {
  const { x, z } = EXIT78_TRIAL.start;
  const car = createVehicleState({ x, z, heading: Math.PI });
  return { car, race: armExit78({ ...TRIAL_CONTEXT, storyActive: false, x, z }), tuned, nitrous, rolling, vehicleId };
}

export function driveTrial(attempt, controls, elapsed) {
  const { car, race, tuned, nitrous, rolling, vehicleId } = attempt;
  if (!Number.isFinite(elapsed) || elapsed <= 0 || elapsed > 0.1) return attempt;
  const gas=pedal(controls.accelerate),brake=pedal(controls.brake);
  if (race.phase === 'armed') {
    if (!rolling) {
      if (!controls.flash) return attempt;
      return { ...attempt, race: tickExit78(race, { ...TRIAL_CONTEXT, x: car.x, z: car.z, dt: elapsed, flash: true }) };
    }
    const next = stepVehicle(car, {
      throttle: .65*gas*(1-brake),
      brake,
    }, elapsed, { ...SEDAN_SPEC, maxSpeed: ROLLING_SPEED.max });
    if (Math.hypot(next.x - EXIT78_TRIAL.start.x, next.z - EXIT78_TRIAL.start.z) > EXIT78_TRIAL.start.radius)
      return { ...attempt, car: { ...car, speed: 0 }, race: { ...race, phase: 'aborted', rollingStarted: false } };
    const rollingStarted = !!controls.flash && next.speed >= ROLLING_SPEED.min;
    return { ...attempt, car: next, race: {
      ...tickExit78(race, { ...TRIAL_CONTEXT, x: next.x, z: next.z, dt: elapsed, flash: rollingStarted }),
      rollingStarted,
    } };
  }
  if (race.phase !== 'running') return attempt;
  const boosting = nitrous && controls.boost && gas>0 && brake===0 && race.remaining >= elapsed;
  const stock = vehicleId ? vehicleSpec(vehicleId) : SEDAN_SPEC;
  const base = tuned ? (vehicleId ? { ...stock, acceleration: stock.acceleration * 1.12 } : TUNED) : stock;
  const spec = boosting ? { ...base, acceleration: base.acceleration * 1.5, maxSpeed: base.maxSpeed * 1.15 } : base;
  const next = stepVehicle(car, {
    throttle: gas*(1-brake),
    brake,
    steer: Number(!!controls.left) - Number(!!controls.right) + Math.max(-1,Math.min(1,Number(controls.padSteer)||0)),
  }, elapsed, spec);
  if (Math.abs(next.x - EXIT78_TRIAL.laneX) > 7 || next.z < 95 || next.z > 204) {
    return { ...attempt, car: { ...car, speed: 0 }, race: { ...race, phase: 'aborted', boosting: false } };
  }
  return { ...attempt, car: next, race: tickExit78(race, {
    ...TRIAL_CONTEXT, x: next.x, z: next.z, dt: elapsed, nitrous: !!boosting,
  }) };
}
