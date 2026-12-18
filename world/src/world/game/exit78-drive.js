import { createVehicleState, stepVehicle, SEDAN_SPEC, vehicleSpec } from '../driving.js';
import { EXIT78_CIRCUIT, onCircuit } from '../exit78-circuit.js';
import { armExit78, tickExit78, EXIT78_TRIAL, exit78Route } from '../exit78-race.js';

const TUNED = Object.freeze({ ...SEDAN_SPEC, acceleration: SEDAN_SPEC.acceleration * 1.12 });
export const TRIAL_CONTEXT = Object.freeze({ scene: EXIT78_TRIAL.scene, seated: true, closedCourse: true });

export const ROLLING_SPEED = Object.freeze({ min: 2.1, max: 7.6 });

export function startTrial({ tuned = false, nitrous = false, rolling = false, vehicleId = null, route = EXIT78_TRIAL.id } = {}) {
  const event = exit78Route(route) || EXIT78_TRIAL;
  const { x, z } = event.start;
  const car = createVehicleState({ x, z, heading: Math.PI });
  return { car, race: armExit78({ ...TRIAL_CONTEXT, route: event.id, storyActive: false, x, z }), tuned, nitrous, rolling, vehicleId };
}

export function driveTrial(attempt, controls, elapsed) {
  const { car, race, tuned, nitrous, rolling, vehicleId } = attempt;
  if (!Number.isFinite(elapsed) || elapsed <= 0 || elapsed > 0.1) return attempt;
  const event = exit78Route(race.route);
  if (race.phase === 'armed') {
    if (!rolling) {
      if (!controls.flash) return attempt;
      return { ...attempt, race: tickExit78(race, { ...TRIAL_CONTEXT, x: car.x, z: car.z, dt: elapsed, flash: true }) };
    }
    const next = stepVehicle(car, {
      throttle: controls.brake ? 0 : controls.accelerate ? 0.65 : 0,
      brake: controls.brake ? 1 : 0,
    }, elapsed, { ...SEDAN_SPEC, maxSpeed: ROLLING_SPEED.max });
    if (Math.hypot(next.x - event.start.x, next.z - event.start.z) > event.start.radius)
      return { ...attempt, car: { ...car, speed: 0 }, race: { ...race, phase: 'aborted', rollingStarted: false } };
    const rollingStarted = !!controls.flash && next.speed >= ROLLING_SPEED.min;
    return { ...attempt, car: next, race: {
      ...tickExit78(race, { ...TRIAL_CONTEXT, x: next.x, z: next.z, dt: elapsed, flash: rollingStarted }),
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
  if (event === EXIT78_CIRCUIT ? !onCircuit(next)
    : Math.abs(next.x - EXIT78_TRIAL.laneX) > 7 || next.z < 95 || next.z > 204) {
    return { ...attempt, car: { ...car, speed: 0 }, race: { ...race, phase: 'aborted', boosting: false } };
  }
  return { ...attempt, car: next, race: tickExit78(race, {
    ...TRIAL_CONTEXT, x: next.x, z: next.z, dt: elapsed, nitrous: !!boosting,
  }) };
}
