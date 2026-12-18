/**
 * Sidewalk routing tests.
 *
 * These use the real venue entrances and the real building footprints, so a
 * route that leaves the pavement or names a stop that is not a destination
 * fails here rather than looking plausible in a browser.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { VENUES } from '../src/world/venues.js';
import { DISTRICT_BUILDINGS } from '../src/world/data/district.js';
import { sampleRoute } from '../src/world/npc-ai.js';
import { CAST_VENUES } from '../src/world/game/district-events.js';
import { forwardGap } from '../src/world/game/pedestrian-behaviour.js';
import {
  LANE_OFFSET,
  frontageEdge,
  frontageLine,
  frontageRoute,
  lineRoute,
  nextStop,
} from '../src/world/game/pedestrian-routes.js';

const building = (id) => DISTRICT_BUILDINGS.find((entry) => entry.id === id);
const entrance = (id) => VENUES.find((entry) => entry.id === id).entrance;

test('every cast venue is routed along a real frontage', () => {
  CAST_VENUES.forEach((id) => {
    const route = frontageRoute({ venueId: id, entrance: entrance(id), building: building(id) });
    assert.ok(route, `${id} has a pavement to walk`);
    assert.equal(route.edge, frontageEdge(building(id), entrance(id)));
    assert.ok(route.length > 30, `${id} walks a block, not a doorway: ${route.length} m`);
    route.points.forEach((point) => {
      const b = building(id);
      const outsideX = point.x < b.x - b.w / 2 || point.x > b.x + b.w / 2;
      const outsideZ = point.z < b.z - b.d / 2 || point.z > b.z + b.d / 2;
      assert.ok(outsideX || outsideZ, 'the lane is on the pavement, not inside the building');
    });
  });
});

test('the frontage edge follows the door, not the building centre', () => {
  assert.equal(frontageEdge(building('neon-room'), entrance('neon-room')), 'north');
  assert.equal(frontageEdge(building('the-vault'), entrance('the-vault')), 'south');
  assert.equal(frontageEdge(building('the-crown'), entrance('the-crown')), 'west');
  assert.equal(frontageEdge(building('meridian-festival'), entrance('meridian-festival')), 'south');
});

test('the walking lane sits one lane out from the facade and spans the block', () => {
  const line = frontageLine(building('neon-room'), entrance('neon-room'));
  const frontEdge = building('neon-room').z + building('neon-room').d / 2;
  assert.ok(Math.abs(line.a.z - (frontEdge + LANE_OFFSET)) < 1e-9, 'one lane off the wall');
  assert.equal(line.a.z, line.b.z, 'the lane runs parallel to the facade');
  const frontage = building('neon-room').w - 4;
  assert.ok(Math.abs(line.b.x - line.a.x - frontage) < 1e-9, 'corner to corner');
});

test('the door and both corners are named destinations on the lane', () => {
  const route = frontageRoute({
    venueId: 'neon-room',
    entrance: entrance('neon-room'),
    building: building('neon-room'),
  });
  const door = route.stops.find((stop) => stop.id === 'door');
  assert.ok(door, 'the door is a stop');
  const point = sampleRoute(route.points, door.along);
  assert.ok(
    Math.hypot(point.x - entrance('neon-room').x, point.z - entrance('neon-room').z) < 8,
    'the door stop faces the door from the pavement',
  );
  assert.ok(route.stops.some((stop) => stop.id === 'corner-a'));
  assert.ok(route.stops.some((stop) => stop.id === 'corner-b'));
  assert.ok(route.stops.some((stop) => stop.id === 'door-return'), 'the door is passed both ways');
});

test('the route is a closed out-and-back loop, so nobody reverses on the spot', () => {
  const route = frontageRoute({
    venueId: 'the-vault',
    entrance: entrance('the-vault'),
    building: building('the-vault'),
  });
  const line = frontageLine(building('the-vault'), entrance('the-vault'));
  const frontage = Math.hypot(line.b.x - line.a.x, line.b.z - line.a.z);
  assert.ok(Math.abs(route.length - frontage * 2) < 1e-9, 'out plus back');
  const out = sampleRoute(route.points, 0.25 * frontage);
  const back = sampleRoute(route.points, 1.75 * frontage);
  assert.ok(Math.abs(out.z - back.z) < 1e-9 && Math.abs(out.x - back.x) < 1e-9, 'the same pavement both ways');
  assert.ok(Math.abs(out.heading - back.heading) > 1, 'facing opposite ways');
});

test('the next stop is always ahead and deterministic for a pedestrian', () => {
  const route = frontageRoute({
    venueId: 'the-crown',
    entrance: entrance('the-crown'),
    building: building('the-crown'),
  });
  for (let along = 0; along < route.length; along += 7) {
    const stop = nextStop(route, along, 21);
    assert.deepEqual(nextStop(route, along, 21), stop, 'same seed, same destination');
    assert.ok(forwardGap(along, stop.along, route.length) > 1.5, 'never a stop already underfoot');
  }
});

test('a venue without a footprint gets a straight fallback beat, not a crash', () => {
  assert.equal(frontageRoute({ venueId: 'nowhere', entrance: { x: 0, z: 0 }, building: null }), null);
  const beat = lineRoute({ id: 'nowhere:beat', a: { x: -6, z: 0 }, b: { x: 6, z: 0 } });
  assert.equal(beat.length, 24, 'six metres out and six back');
  assert.equal(beat.stops.length, 2);
});
