import test from 'node:test';
import assert from 'node:assert/strict';
import { createHoverGate, HOVER_FRESHNESS_MS } from '../src/world/ui/hover-freshness.js';
import { roadHeightAt, sampleWheelRoad, WHEEL_CORNERS } from '../src/world/game/vehicle-road-profile.js';

test('a hover that follows real pointer movement selects', () => {
  const gate = createHoverGate();
  gate.notePointerMove(1000);
  assert.equal(gate.accepts(1010), true);
  assert.equal(gate.accepts(1000 + HOVER_FRESHNESS_MS), true);
});

test('a synthetic hover after the rail scrolled itself is ignored', () => {
  const gate = createHoverGate();
  gate.notePointerMove(1000);
  // The scroll animation slides every card under a still cursor over ~400 ms.
  assert.equal(gate.accepts(1300), false, 'stale hover must not steal the selection');
  assert.equal(gate.accepts(9999), false);
});

test('a fresh mount starts with hover disabled until the pointer moves', () => {
  const gate = createHoverGate();
  assert.equal(gate.accepts(5000), false);
  gate.reset();
  gate.notePointerMove(6000);
  assert.equal(gate.accepts(6050), true);
  gate.reset();
  assert.equal(gate.accepts(6051), false);
});

test('hover gate tolerates garbage timestamps without selecting', () => {
  const gate = createHoverGate();
  gate.notePointerMove(NaN);
  assert.equal(Number.isFinite(gate.movedAt), true);
  assert.equal(typeof gate.accepts(undefined), 'boolean');
});

test('road height is deterministic and bounded', () => {
  const a = roadHeightAt(12.5, -8.25);
  const b = roadHeightAt(12.5, -8.25);
  assert.equal(a, b, 'same point must sample the same height');
  let max = 0;
  for (let i = 0; i < 4000; i += 1) max = Math.max(max, Math.abs(roadHeightAt(i * 0.37, i * -0.91)));
  assert.ok(max <= 0.0121, `amplitude must stay inside the road tolerance, saw ${max}`);
  assert.ok(max > 0.004, 'the surface must actually vary, or suspension never moves');
});

test('road height is continuous: a metre apart is a few millimetres', () => {
  const near = Math.abs(roadHeightAt(40, 40) - roadHeightAt(40.5, 40));
  assert.ok(near < 0.02, `a 0.5 m step must not be a cliff, saw ${near}`);
});

test('four corners sample four distinct heights, so a car can lean', () => {
  const state = { x: 120, z: -44, heading: 0.7 };
  const config = { tuning: { wheelbase: 3.15 }, track: 2.04 };
  const road = sampleWheelRoad(state, config);
  assert.equal(road.length, WHEEL_CORNERS.length);
  assert.ok(road.every((value) => Number.isFinite(value)));
  assert.ok(new Set(road.map((value) => value.toFixed(5))).size > 1, 'a flat field would never compress a corner');
});

test('corner sampling follows the heading', () => {
  const config = { tuning: { wheelbase: 4 }, track: 2 };
  const north = sampleWheelRoad({ x: 0, z: 0, heading: 0 }, config);
  const east = sampleWheelRoad({ x: 0, z: 0, heading: Math.PI / 2 }, config);
  assert.notDeepEqual(north, east, 'rotating the car must move its contact patches');
  assert.equal(north.length, east.length);
});

test('sampling survives a vehicle state with no numbers', () => {
  const road = sampleWheelRoad({}, {});
  assert.equal(road.length, 4);
  assert.ok(road.every((value) => Number.isFinite(value)));
});
