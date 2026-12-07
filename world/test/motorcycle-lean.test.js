/**
 * Motorcycle lean (ledger WU-0125).
 *
 * A bike leans where a car rolls. This proves the lean is a real function of
 * lateral acceleration, that it is rate-limited instead of snapped, that a
 * parked bike stands upright, and that only the motorcycle rig carries it.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { VEHICLE_TYPES, vehicleConfig } from '../src/world/game/vehicle-config.js';
import { createVehicleMotion, updateVehicleMotion } from '../src/world/game/vehicle-motion.js';

const dom = installDom();
after(() => dom.restore());

const LEAN = { maxLean: 0.56, leanRate: 3.4, leanStopSpeed: 1.2, wheelbase: 1.6, track: 0.24 };

function run(motion, frames, input) {
  for (let frame = 0; frame < frames; frame += 1) motion.update(1 / 60, input);
  return motion.stats();
}

test('a cornering bike holds a lean proportional to lateral acceleration', () => {
  const motion = createVehicleMotion({ ...LEAN });
  const stats = run(motion, 120, { speed: 15, steer: 0.6 });
  assert.ok(stats.lean > 0.2, `the bike leans into the corner (${stats.lean.toFixed(3)} rad)`);
  assert.ok(stats.lean <= LEAN.maxLean + 1e-9, 'the lean is capped');
  assert.ok(stats.leanDegrees > 10, `the lean is readable in degrees (${stats.leanDegrees.toFixed(1)})`);
});

test('lean follows the direction of the turn and is symmetric', () => {
  const left = run(createVehicleMotion({ ...LEAN }), 120, { speed: 15, steer: 0.6 });
  const right = run(createVehicleMotion({ ...LEAN }), 120, { speed: 15, steer: -0.6 });
  assert.ok(left.lean > 0 && right.lean < 0, 'the bike leans toward the inside of the turn');
  assert.ok(Math.abs(left.lean + right.lean) < 1e-6, 'left and right lean are mirrored');
});

test('a parked bike stands upright and a crawl barely leans', () => {
  const stopped = run(createVehicleMotion({ ...LEAN }), 120, { speed: 0, steer: 1 });
  assert.equal(stopped.lean, 0, 'no speed, no lean');
  const crawl = run(createVehicleMotion({ ...LEAN }), 120, { speed: 0.8, steer: 1 });
  assert.ok(Math.abs(crawl.lean) < 0.02, `below walking pace the bike stays up (${crawl.lean})`);
});

test('the lean is rate limited, not snapped to the target', () => {
  const motion = createVehicleMotion({ ...LEAN });
  // Warm the speed channel at zero steer so the target is only the lean.
  motion.update(1 / 60, { speed: 15, steer: 0 });
  const afterOneFrame = motion.update(1 / 60, { speed: 15, steer: 1 });
  assert.ok(
    Math.abs(afterOneFrame.lean) <= LEAN.leanRate * (1 / 60) + 1e-9,
    `one frame moves at most leanRate*dt (${afterOneFrame.lean})`,
  );
  const stats = run(motion, 60, { speed: 15, steer: 1 });
  assert.ok(Math.abs(stats.lean) > Math.abs(afterOneFrame.lean), 'the lean keeps building');
});

test('the motorcycle rig leans the whole vehicle, rider included', () => {
  const bike = buildVehicle(VEHICLE_TYPES.MOTORCYCLE);
  const config = vehicleConfig(VEHICLE_TYPES.MOTORCYCLE);
  assert.ok(config.lean && config.lean.max > 0, 'the class declares its lean limit');
  assert.ok(bike.userData.motionRig.lean?.object, 'the rig names the leaning object');
  assert.equal(bike.userData.motionRig.lean.object, bike, 'the bike leans as one object');
  assert.equal(bike.userData.motionRig.maxLean, config.lean.max);

  for (let frame = 0; frame < 120; frame += 1) {
    updateVehicleMotion(bike, 1 / 60, { speed: 15, steer: 0.6 });
  }
  const motion = bike.userData.motionState;
  assert.ok(motion.stats().lean > 0.2, 'the motion state holds a lean');
  assert.equal(bike.rotation.z, motion.read().lean, 'the group rotation is the lean');
  // The shell must not also roll: a double roll would lift the inside tyre.
  assert.equal(bike.userData.motionRig.body.rotation.z, 0, 'the shell does not add a second roll');
});

test('cars keep the roll channel and never lean', () => {
  const car = buildVehicle(VEHICLE_TYPES.FAMILY_SEDAN);
  assert.equal(car.userData.motionRig.lean, undefined, 'a car has no lean object');
  for (let frame = 0; frame < 120; frame += 1) {
    updateVehicleMotion(car, 1 / 60, { speed: 15, steer: 0.6 });
  }
  assert.equal(car.rotation.z, 0, 'a car body never leaves vertical');
  const roll = car.userData.motionRig.body.rotation.z;
  assert.ok(Math.abs(roll) > 1e-4, `the car still rolls on its springs (${roll})`);
  assert.ok(Math.abs(roll) < 0.05, 'and the roll is a suspension amount, not a motorcycle lean');
});
