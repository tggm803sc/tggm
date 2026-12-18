import test from 'node:test';
import assert from 'node:assert/strict';

import { DRIVER_STATES, createDriverStateMachine, driveDirection } from '../src/world/game/driver-state.js';

const tick = (machine, overrides = {}, frames = 1, delta = 1 / 60) => {
  let state = machine.last;
  for (let frame = 0; frame < frames; frame += 1) {
    state = machine.update({ seated: true, delta, ...overrides });
  }
  return state;
};

test('driver states cover idle, starting, accelerating, cruising, braking and stopping', () => {
  const machine = createDriverStateMachine();
  assert.equal(machine.last.state, DRIVER_STATES.OFF, 'an empty seat is off');

  assert.equal(tick(machine).state, DRIVER_STATES.SEATED_IDLE);
  assert.equal(tick(machine, { throttle: 0.6, speed: 0.1 }).state, DRIVER_STATES.STARTING);
  assert.equal(tick(machine, { throttle: 0.6, speed: 4 }).state, DRIVER_STATES.ACCELERATING);
  assert.equal(tick(machine, { speed: 4 }).state, DRIVER_STATES.CRUISING);
  assert.equal(tick(machine, { brake: 0.4, speed: 4 }).state, DRIVER_STATES.BRAKING);
  assert.equal(tick(machine, { brake: 0.4, speed: 0.4 }).state, DRIVER_STATES.STOPPING);
});

test('steering and reverse states follow the actual vehicle input', () => {
  const machine = createDriverStateMachine();
  tick(machine, { speed: 3 });
  assert.equal(tick(machine, { speed: 3, steer: 0.5 }).state, DRIVER_STATES.STEERING_LEFT);
  assert.equal(tick(machine, { speed: 3, steer: -0.5 }).state, DRIVER_STATES.STEERING_RIGHT);
  assert.equal(tick(machine, { speed: -1.2, throttle: -0.4 }).state, DRIVER_STATES.REVERSING);
  assert.equal(machine.last.direction, 'R');
  assert.equal(driveDirection({ speed: 0 }), 'N');
  assert.equal(driveDirection({ speed: 0, throttle: -0.3 }), 'R');
  assert.equal(driveDirection({ speed: 2 }), 'D');
});

test('entry and exit states suppress the driving emphasis', () => {
  const machine = createDriverStateMachine();
  const entering = tick(machine, { entering: true, throttle: 1, steer: 0.5 }, 12);
  assert.equal(entering.state, DRIVER_STATES.ENTERING);
  assert.ok(entering.weights.throttle < 0.05, 'the body does not accelerate before it is seated');
  assert.ok(entering.weights.steer < 0.05, 'the hands are not steered during the door slide');

  const exiting = tick(machine, { exiting: true, speed: 0 }, 12);
  assert.equal(exiting.state, DRIVER_STATES.EXITING);
  assert.ok(exiting.weights.throttle < 0.05);
  assert.equal(tick(machine, { seated: false }, 12).state, DRIVER_STATES.OFF);
});

test('mirror checks are periodic, alternate sides and drive the look direction', () => {
  const machine = createDriverStateMachine({ mirrorInterval: 2, mirrorDuration: 1 });
  let mirrored = null;
  let peakLook = 0;
  for (let frame = 0; frame < 60 * 8; frame += 1) {
    const state = machine.update({ seated: true, speed: 4, delta: 1 / 60 });
    if (state.state === DRIVER_STATES.MIRROR_CHECK) {
      mirrored = mirrored || { ...state, weights: { ...state.weights } };
      peakLook = Math.max(peakLook, Math.abs(state.lookYaw));
    }
  }
  assert.ok(mirrored, 'a mirror check occurs while cruising');
  assert.ok(peakLook > 0.2, 'the head actually looks toward the mirror');
  assert.notEqual(mirrored.mirrorSide, 0);
});

test('throttle and brake weights blend instead of snapping, and body pitch follows acceleration', () => {
  const machine = createDriverStateMachine();
  const first = machine.update({ seated: true, throttle: 1, speed: 0, delta: 1 / 60 });
  assert.ok(first.weights.throttle > 0 && first.weights.throttle < 1, 'the first frame is a blend');
  const later = tick(machine, { throttle: 1, speed: 0.2 }, 40);
  assert.ok(later.weights.throttle > 0.95, 'the blend settles');

  const accelerating = machine.update({ seated: true, throttle: 1, speed: 3, delta: 1 / 60 });
  assert.ok(accelerating.bodyPitch < 0, 'acceleration leans the torso back');
  const braking = tick(machine, { brake: 1, speed: 0.1, delta: 1 / 30 }, 20, 1 / 30);
  assert.ok(braking.bodyPitch > 0, 'braking leans the torso forward');
});
