import assert from 'node:assert/strict';
import test from 'node:test';
import { createVehicleState, stepVehicle, vehicleSpec } from '../src/world/driving.js';
import { EXIT65_LANES } from '../src/world/game/exit65-interchange.js';
import { i77TouchLaneSteer } from '../src/world/game/i77-touch-lane-assist.js';

const lanes = EXIT65_LANES[0];
const pose = { x: 1.15, z: 499, heading: -0.06, speed: 8 };
const context = { vehicle: pose, lanes, touch: true, sceneId: 'scene-corridor' };
test('gentle active touch steering returns a drifting car to its lane near Rock Hill', () => {
  let state = createVehicleState(pose);
  const spec = vehicleSpec('family-sedan');
  for (let i = 0; i < 180; i++) {
    const steer = i77TouchLaneSteer(0, { ...context, vehicle: state });
    assert.ok(Math.abs(steer) <= 0.19);
    state = stepVehicle(state, { steer, throttle: 0.3 }, 1 / 60, spec);
    assert.ok(state.x > 0.72, 'left the original lane envelope');
  }
  assert.ok(Math.abs(state.x - lanes[0]) < 0.24, JSON.stringify(state));
  assert.ok(state.z > 520);
});

test('assistance preserves manual changes, keyboard, braking and non-mainline movement', () => {
  assert.equal(i77TouchLaneSteer(0.4, context), 0.4);
  assert.equal(i77TouchLaneSteer(-0.27, context), -0.27);
  for (const override of [
    { touch: false }, { braking: true }, { sceneId: 'scene-neighborhood' },
    { vehicle: { ...pose, z: 122 } }, { vehicle: { ...pose, z: 891 } },
    { vehicle: { ...pose, x: 25.4 } }, { vehicle: { ...pose, x: -3 } },
    { vehicle: { ...pose, heading: Math.PI } }, { vehicle: { ...pose, speed: -4 } },
  ]) assert.equal(i77TouchLaneSteer(0.04, { ...context, ...override }), 0.04);
});

test('right and center lanes stay independent; no pull across the median', () => {
  for (const x of lanes) {
    assert.equal(i77TouchLaneSteer(0, { ...context, vehicle: { ...pose, x, heading: 0 } }), 0);
    assert.ok(i77TouchLaneSteer(0, { ...context, vehicle: { ...pose, x: x + 0.65, heading: 0 } }) < 0);
  }
});
