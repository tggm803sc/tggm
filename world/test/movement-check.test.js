/**
 * The movement diagnostic, kept honest by the test suite.
 *
 * `scripts/movement-cycle-check.mjs` runs the real crowd and traffic over the
 * real district for minutes at a time. That is too long for every test run, so
 * these tests drive the same exported pieces for a short span and assert the
 * same tolerances: routes come from the graph, nobody stalls while walking, no
 * car sits off its lane, no loiter anchor stands in a carriageway, and the
 * authored fallback still moves when there is no graph. A regression in routing
 * that would fail the 300 s command fails here first.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANCHOR_CARRIAGEWAY_CLEARANCE,
  PEDESTRIAN_ROUTE_TOLERANCE,
  PEDESTRIAN_STALL_TOLERANCE,
  VEHICLE_ROUTE_TOLERANCE,
  VEHICLE_STALL_TOLERANCE,
  buildGraph,
  checkAnchors,
  checkFallback,
  run,
} from '../scripts/movement-cycle-check.mjs';

const graph = buildGraph();

test('the short cycle keeps every walker and driver on its graph route', () => {
  const result = run({ graph, hour: 16, seconds: 20 });
  assert.deepEqual(result.failures, [], 'the short run reports no movement failures');
  assert.ok(result.count.peds > 0 && result.count.cars > 0);
  assert.ok(result.pedestrians.every((ped) => ped.source === 'graph'), 'every pedestrian walks the graph');
  assert.ok(result.vehicles.every((car) => car.source === 'graph'), 'every vehicle drives the graph');
  assert.ok(result.lanes.every((lane) => lane.source === 'graph'), 'every lane is composed from the road layer');
  assert.ok(result.pedestrians.every((ped) => ped.maxStall <= PEDESTRIAN_STALL_TOLERANCE));
  assert.ok(result.pedestrians.every((ped) => ped.offRoute <= PEDESTRIAN_ROUTE_TOLERANCE));
  assert.ok(result.vehicles.every((car) => car.maxStall <= VEHICLE_STALL_TOLERANCE));
  assert.ok(result.vehicles.every((car) => car.offRoute <= VEHICLE_ROUTE_TOLERANCE));
});

test('the crowd and traffic keep moving across the day', () => {
  [12, 21].forEach((hour) => {
    const result = run({ graph, hour, seconds: 15 });
    assert.deepEqual(result.failures, [], `hour ${hour} reports no movement failures`);
    const moving = result.pedestrians.filter((ped) => ped.walkSeconds > 0);
    assert.ok(moving.length > 0, `hour ${hour} has walkers to judge`);
    assert.ok(moving.every((ped) => ped.laps > 0), `hour ${hour} walkers complete at least one lap`);
    assert.ok(result.vehicles.every((car) => car.laps > 0), `hour ${hour} every car laps its lane`);
  });
});

test('no loiter anchor stands in a carriageway', () => {
  assert.equal(ANCHOR_CARRIAGEWAY_CLEARANCE, 3.5, 'the clearance the anchors were moved for is the one asserted');
  assert.deepEqual(checkAnchors(), [], 'every authored loiter anchor keeps clear of the lane centres');
});

test('without a graph the authored loops still move', () => {
  const fallback = checkFallback(graph);
  assert.deepEqual(fallback.failures, [], 'the authored fallback moves every walker and lane');
  assert.ok(fallback.pedestrians > 0, 'there are walkers on the fallback');
});
