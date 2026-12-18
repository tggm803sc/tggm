import test from 'node:test';
import assert from 'node:assert/strict';
import { createCargoMissionState, advanceCargoMission } from '../src/cargo-mission.js';
import { interactWithCargoMission } from '../src/cargo-mission-interactions.js';

const zones = {
  cargoPickup: { contains: (point) => point?.x === 410 && point?.z === -120 },
  freightHandoff: { contains: (point) => point?.x === 535 && point?.z === -120 },
};

function atStage(stage) {
  let state = createCargoMissionState();
  const events = {
    'load-cargo': ['van-collected'],
    'deliver-to-airport': ['van-collected', 'cargo-loaded'],
    'return-van': ['van-collected', 'cargo-loaded', 'cargo-delivered'],
  }[stage] ?? [];
  for (const event of events) state = advanceCargoMission(state, event).state;
  return state;
}

test('ordinary coupe cannot trigger cargo mission interactions', () => {
  const state = atStage('load-cargo');
  const result = interactWithCargoMission({
    state, position: { x: 410, z: -120 }, zones, vehicleType: 'coupe',
  });
  assert.equal(result.changed, false);
  assert.equal(result.reason, 'cargo-van-required');
  assert.equal(result.state, state);
});

test('cargo van loads freight only inside the pickup zone', () => {
  const state = atStage('load-cargo');
  const outside = interactWithCargoMission({
    state, position: { x: 411, z: -120 }, zones, vehicleType: 'cargo-van',
  });
  assert.equal(outside.changed, false);
  const inside = interactWithCargoMission({
    state, position: { x: 410, z: -120 }, zones, vehicleType: 'cargo-van',
  });
  assert.equal(inside.changed, true);
  assert.equal(inside.event, 'cargo-loaded');
  assert.equal(inside.state.stage, 'deliver-to-airport');
});

test('cargo van hands freight over only at the airport freight zone', () => {
  const state = atStage('deliver-to-airport');
  const result = interactWithCargoMission({
    state, position: { x: 535, z: -120 }, zones, vehicleType: 'cargo-van',
  });
  assert.equal(result.changed, true);
  assert.equal(result.event, 'cargo-delivered');
  assert.equal(result.state.stage, 'return-van');
});

test('return completion requires the cargo van to be at TGG HQ', () => {
  const state = atStage('return-van');
  const away = interactWithCargoMission({
    state, position: { x: 0, z: 0 }, zones, vehicleType: 'cargo-van', atTggHq: false,
  });
  assert.equal(away.changed, false);
  const home = interactWithCargoMission({
    state, position: { x: 0, z: 0 }, zones, vehicleType: 'cargo-van', atTggHq: true,
  });
  assert.equal(home.changed, true);
  assert.equal(home.event, 'van-returned');
  assert.equal(home.state.stage, 'complete');
});

test('wrong position and malformed zone data fail closed', () => {
  const state = atStage('load-cargo');
  const result = interactWithCargoMission({
    state, position: { x: Number.NaN, z: 0 }, zones: {}, vehicleType: 'cargo-van',
  });
  assert.equal(result.changed, false);
  assert.equal(result.state, state);
});
