/**
 * The vehicle motion model is presentation only, so its tests assert what a
 * viewer can see: which way the wheels turn, how far the nose moves under
 * braking, which side the body leans into, and that none of it can produce a
 * NaN or drift between two identical runs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createVehicleMotion, updateVehicleMotion, vehicleMotionRig } from '../src/world/game/vehicle-motion.js';

const FRAME = 1 / 60;

/** Drive a motion for `seconds` at a constant state and return it. */
function run(motion, seconds, state, step = FRAME) {
  const frames = Math.round(seconds / step);
  for (let i = 0; i < frames; i += 1) motion.update(step, state);
  return motion.stats();
}

test('forward travel rolls the wheels forward and reverse unwinds them', () => {
  const forward = createVehicleMotion({ wheelRadius: 0.44 });
  const before = forward.stats().spin;
  const after = run(forward, 1, { speed: 8 }).spin;
  assert.ok(after > before, 'forward motion must increase the spin angle');

  const reverse = createVehicleMotion();
  const back = run(reverse, 1, { speed: -8 }).spin;
  assert.ok(back < 0, 'reverse must unwind the spin angle');
  // One second at 8 m/s on a 0.44 m wheel is 8 / 0.44 radians.
  assert.ok(Math.abs(after - 8 / 0.44) < 0.05, `expected ~18.18 rad, got ${after}`);
});

test('the steering lock is rate limited instead of snapping to input', () => {
  const motion = createVehicleMotion({ maxSteer: 0.52, steerRate: 2.8 });
  const one = motion.update(FRAME, { steer: 1, speed: 0 });
  assert.ok(one.steer <= 2.8 * FRAME + 1e-6, `first frame steered ${one.steer} rad`);
  const two = motion.update(FRAME, { steer: 1, speed: 0 });
  assert.ok(two.steer > one.steer, 'steering must keep building towards the lock');
  const settled = run(motion, 1, { steer: 1, speed: 0 });
  assert.ok(Math.abs(settled.steer - 0.52) < 1e-6, 'it must still reach the authored lock');
});

test('braking dives the nose and acceleration squats it', () => {
  const braking = createVehicleMotion();
  run(braking, 2, { speed: 20 });
  let dive = 0;
  for (let i = 0; i < 18; i += 1) {
    // Decelerate hard from 20 m/s: the nose must go down (positive pitch).
    dive = braking.update(FRAME, { speed: 20 - (i + 1) * 0.9, brake: 1 }).pitch;
  }
  assert.ok(dive > 0, `braking pitch must be positive, got ${dive}`);
  assert.ok(dive <= braking.config.maxPitch + 1e-9, 'dive must stay inside the clamp');
  assert.ok(braking.stats().noseMillimetres > 40, `nose should move down visibly, got ${braking.stats().noseMillimetres} mm`);

  const accelerating = createVehicleMotion();
  run(accelerating, 2, { speed: 5 });
  let squat = 0;
  for (let i = 0; i < 18; i += 1) {
    squat = accelerating.update(FRAME, { speed: 5 + (i + 1) * 0.55, throttle: 1 }).pitch;
  }
  assert.ok(squat < 0, `acceleration pitch must be negative, got ${squat}`);
});

test('the body leans away from the corner, not into it', () => {
  // Positive steer is the left-hand lock, so the body leans right: +X down,
  // which is negative roll on this rig.
  const left = createVehicleMotion();
  run(left, 2, { speed: 16 });
  const leftRoll = run(left, 1.2, { speed: 16, steer: 1 }).roll;
  assert.ok(leftRoll < 0, `left turn should roll negative, got ${leftRoll}`);

  const right = createVehicleMotion();
  run(right, 2, { speed: 16 });
  const rightRoll = run(right, 1.2, { speed: 16, steer: -1 }).roll;
  assert.ok(rightRoll > 0, `right turn should roll positive, got ${rightRoll}`);
  assert.ok(Math.abs(rightRoll) <= 0.042 + 1e-9, 'roll must stay inside the clamp');
});

test('a parked car is finite, still, and does not accumulate spin', () => {
  const motion = createVehicleMotion();
  for (let i = 0; i < 240; i += 1) motion.update(FRAME, { speed: 0, steer: 0 });
  const stats = motion.stats();
  for (const [key, value] of Object.entries({
    spin: stats.spin,
    steer: stats.steer,
    pitch: stats.pitch,
    roll: stats.roll,
    heave: stats.heave,
  })) {
    assert.ok(Number.isFinite(value), `${key} must be finite at rest, got ${value}`);
  }
  assert.equal(stats.spin, 0, 'a stationary wheel must not turn');
  assert.ok(Math.abs(stats.pitch) < 1e-9 && Math.abs(stats.roll) < 1e-9);
  // The idle bob is the only movement allowed at rest.
  assert.ok(Math.abs(stats.heave) <= 0.004, `idle heave too large: ${stats.heave}`);
});

test('a zero or absurd delta cannot produce NaN', () => {
  const motion = createVehicleMotion();
  motion.update(0, { speed: 10, steer: 1 });
  motion.update(50, { speed: 10, steer: 1 });
  motion.update(-1, { speed: Number.NaN, steer: Number.NaN });
  const stats = motion.stats();
  for (const value of Object.values(stats)) {
    assert.ok(Number.isFinite(value), `stats must stay finite, got ${JSON.stringify(stats)}`);
  }
  assert.ok(motion.config.maxPitch < 0.08, 'frame spikes must not blow past the clamp');
});

test('the same delta sequence produces the same pose', () => {
  const sequence = [
    { speed: 0, steer: 0 },
    { speed: 4, steer: 0.3 },
    { speed: 12, steer: 0.8 },
    { speed: 12, steer: -0.6 },
    { speed: 3, brake: 1 },
    { speed: 0, steer: 0 },
  ];
  const a = createVehicleMotion();
  const b = createVehicleMotion();
  for (let pass = 0; pass < 3; pass += 1) {
    for (const state of sequence) {
      for (let i = 0; i < 10; i += 1) {
        a.update(FRAME, state);
        b.update(FRAME, state);
      }
    }
  }
  const sa = a.stats();
  const sb = b.stats();
  for (const key of ['spin', 'steer', 'pitch', 'roll', 'heave']) {
    assert.equal(sa[key], sb[key], `${key} must be deterministic`);
  }
});

test('apply writes wheels and body and reports a missing rig', () => {
  const motion = createVehicleMotion();
  run(motion, 1, { speed: 10, steer: 0.5 });
  const spin = { rotation: { x: 0, y: 0, z: 0 } };
  const steer = { rotation: { x: 0, y: 0, z: 0 } };
  const rear = { rotation: { x: 0, y: 0, z: 0 } };
  const body = { rotation: { x: 0, y: 0, z: 0 }, position: { y: 0 } };
  const rig = {
    wheels: [{ steer, spin }, { steer: null, spin: rear }],
    body,
  };
  assert.equal(motion.apply(rig), true);
  assert.ok(spin.rotation.x !== 0, 'the wheel must carry the spin angle');
  assert.ok(steer.rotation.y !== 0, 'the front wheel must carry the steer angle');
  assert.equal(rear.rotation.x, spin.rotation.x, 'both axles roll together');
  assert.equal(body.rotation.x, motion.stats().pitch);
  assert.equal(body.rotation.z, motion.stats().roll);
  assert.equal(motion.apply(null), false);
});

test('updateVehicleMotion creates and reuses one motion per vehicle group', () => {
  const spin = { rotation: { x: 0, y: 0, z: 0 } };
  const body = { rotation: { x: 0, y: 0, z: 0 }, position: { y: 0 } };
  const group = {
    userData: {
      motionRig: { wheels: [{ steer: null, spin }], body, wheelRadius: 0.44, wheelbase: 3.1 },
    },
  };
  const motion = updateVehicleMotion(group, FRAME, { speed: 12 });
  assert.ok(motion, 'a rigged group must produce a motion');
  assert.equal(group.userData.motionState, motion, 'the state must be cached on the group');
  assert.ok(spin.rotation.x > 0, 'the wheel must have rolled');
  assert.equal(vehicleMotionRig(group), group.userData.motionRig);
  assert.equal(updateVehicleMotion({ userData: {} }, FRAME, {}), null);
});
