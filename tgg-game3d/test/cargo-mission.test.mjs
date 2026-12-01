import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceCargoMission,
  canStartMayaStory,
  cargoMissionObjective,
  createCargoMissionState,
} from '../src/cargo-mission.js';

test('airport cargo mission follows the van, freight, airport and return sequence', () => {
  let state = createCargoMissionState();
  assert.equal(state.stage, 'collect-van');
  assert.equal(canStartMayaStory(state), false);

  for (const [event, expected] of [
    ['van-collected', 'load-cargo'],
    ['cargo-loaded', 'deliver-to-airport'],
    ['cargo-delivered', 'return-van'],
    ['van-returned', 'complete'],
  ]) {
    const result = advanceCargoMission(state, event);
    assert.equal(result.changed, true);
    state = result.state;
    assert.equal(state.stage, expected);
  }
  assert.equal(canStartMayaStory(state), true);
  assert.match(cargoMissionObjective(state), /Maya story unlocked/);
});

test('Maya remains locked until the cargo van is returned to TGG HQ', () => {
  let state = createCargoMissionState();
  state = advanceCargoMission(state, 'van-collected').state;
  state = advanceCargoMission(state, 'cargo-loaded').state;
  state = advanceCargoMission(state, 'cargo-delivered').state;
  assert.equal(state.stage, 'return-van');
  assert.equal(canStartMayaStory(state), false);
});

test('out-of-order, unknown, repeated and post-completion events cannot skip stages', () => {
  const initial = createCargoMissionState();
  assert.equal(advanceCargoMission(initial, 'cargo-delivered').changed, false);
  assert.equal(advanceCargoMission(initial, 'made-up-event').changed, false);

  let state = advanceCargoMission(initial, 'van-collected').state;
  const repeated = advanceCargoMission(state, 'van-collected');
  assert.equal(repeated.changed, false);
  assert.equal(repeated.state.stage, 'load-cargo');

  state = advanceCargoMission(state, 'cargo-loaded').state;
  state = advanceCargoMission(state, 'cargo-delivered').state;
  state = advanceCargoMission(state, 'van-returned').state;
  const afterComplete = advanceCargoMission(state, 'cargo-loaded');
  assert.equal(afterComplete.changed, false);
  assert.equal(afterComplete.state.stage, 'complete');
  assert.deepEqual(afterComplete.state.completedEvents, [
    'van-collected', 'cargo-loaded', 'cargo-delivered', 'van-returned',
  ]);
});

test('malformed state and forged Maya flag fail closed', () => {
  assert.equal(canStartMayaStory({ stage: 'collect-van', mayaUnlocked: true }), false);
  assert.equal(advanceCargoMission(null, 'van-collected').state.stage, 'load-cargo');
  assert.equal(canStartMayaStory({ stage: 'complete', completedEvents: [] }), false);
});

test('objectives stay aligned with the current mission stage', () => {
  let state = createCargoMissionState();
  assert.equal(cargoMissionObjective(state), 'Collect the TGG cargo van');
  state = advanceCargoMission(state, 'van-collected').state;
  assert.equal(cargoMissionObjective(state), 'Load the sealed freight at the Salt Flats cargo terminal');
  state = advanceCargoMission(state, 'cargo-loaded').state;
  assert.equal(cargoMissionObjective(state), 'Deliver the freight to the airport air-cargo hall');
});
