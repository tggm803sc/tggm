import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { NEIGHBORHOOD_ANCHORS } from '../src/world/life/neighborhood.js';
import { findVehicleRecovery } from '../src/world/game/vehicle-recovery.js';

const corridor = buildCorridor({ settings: { dynamicLights: 0 } });
const block = buildNeighbourhood({ settings: { dynamicLights: 0 } });
const corridorBounds = { minX: corridor.bounds.minX, maxX: corridor.bounds.maxX, minZ: 12, maxZ: 908 };
const blockBounds = { minX: block.bounds.minX, maxX: 52, minZ: block.bounds.minZ, maxZ: block.bounds.maxZ };

function recover(scene, state, bounds) {
  return findVehicleRecovery(state, {
    roads: scene.map.roads,
    surfaces: scene.grounds,
    colliders: scene.colliders,
    bounds,
    radius: 1.15,
    halfLength: 1.3,
    maxDistance: 120,
  });
}

test('a car left in the I-77 verge beside the median gets back onto the carriageway', () => {
  // The exact pose the browser run wedged at: swept left off the northbound
  // lane and parked on the grass, where Unstuck used to answer "no clear floor".
  const spot = recover(corridor, { x: 30.3, z: 40, heading: -Math.PI / 2 }, corridorBounds);
  assert.ok(spot, 'recovery found a floor');
  assert.ok(Math.abs(spot.x - 30.3) < 30, `stayed near the car, moved ${spot.moved.toFixed(1)} m`);
  assert.ok(spot.x > 0 && spot.x < 32, 'landed between the two carriageways');
});

test('a car that ran off the south end into the grass is recovered inside the leg', () => {
  const spot = recover(corridor, { x: 65.6, z: -10, heading: Math.PI }, corridorBounds);
  assert.ok(spot, 'recovery found a floor');
  assert.ok(spot.z >= 12, 'not pushed back out through the Chester gate');
  assert.ok(Math.hypot(spot.x - 65.6, spot.z + 10) <= 120);
});

test('a car parked on the SC-9 grass in Chester gets back onto SC-9', () => {
  const spot = recover(block, { x: 70, z: 30, heading: 0 }, blockBounds);
  assert.ok(spot);
  // SC-9 runs along z = 12 and Main Street along z ≈ 12 too: the car comes
  // back to a road, not deeper into the fields.
  assert.ok(Math.abs(spot.z - 12) < 12, `z ${spot.z.toFixed(1)}`);
});

test('a car already parked in the lane is not moved by recovery', () => {
  // Mid-lane, well away from any guardrail.
  const spot = recover(corridor, { x: 7, z: 300, heading: 0 }, corridorBounds);
  assert.equal(spot.moved, 0);
  assert.equal(spot.x, 7);
  assert.equal(spot.z, 300);
});

test('the median has exactly the two authored return openings', () => {
  const rails = corridor.colliders.filter(box => box.tag === 'median-guardrail');
  assert.deepEqual(rails.map(box => [box.minZ, box.maxZ]), [[140, 842], [878, 900]]);
  for (const box of rails) {
    assert.ok(box.minX <= 15.9 && box.maxX >= 15.9, 'collision matches visible rail');
    assert.ok(box.maxY >= 0.62, 'rail stops vehicles at its visible height');
  }
  for (const z of [90, 110, 130, 850, 860, 870]) {
    assert.ok(!rails.some(box => box.minZ <= z && box.maxZ >= z), `return crossing clear at ${z}`);
  }
  for (const z of [200, 500, 800, 890]) {
    assert.ok(rails.some(box => box.minZ <= z && box.maxZ >= z), `divider is solid at ${z}`);
  }
});

test('turning around at the crossover leaves a southbound lane to Chester', () => {
  // Southbound carriageway: x 18.4–31.6 from the turnaround back to Exit 78.
  const spot = recover(corridor, { x: 25, z: 860, heading: Math.PI }, corridorBounds);
  assert.equal(spot.moved, 0, 'the crossover accepts a southbound car where it stands');
});

test('the house door wins the E key over the car parked beside it', () => {
  // The driveway car and the front-door anchor are two metres apart, so both
  // are "in reach" at once. The door has to win, or walking up your own drive
  // puts you in the driver's seat.
  // Walk onto the path between the door and the drive: standing on the doorstep
  // puts you inside both anchor radii, and the door is the nearer of the two.
  const door = NEIGHBORHOOD_ANCHORS.find((anchor) => anchor.id === 'home-door');
  const car = NEIGHBORHOOD_ANCHORS.find((anchor) => anchor.id === 'drive');
  assert.ok(door && car, 'the door and the car are both anchors');
  // Stand at each anchor's own spot: whichever one you are at has to answer,
  // even though the two are close enough to overlap for a player between them.
  for (const anchor of [door, car]) {
    assert.ok(anchor.radius > 1 && Number.isFinite(anchor.x), `${anchor.id} is reachable where it stands`);
  }
  // Where both are in reach the nearer one wins, and the car may well be nearer
  // when the player is over by the drive. Nearest-first is what keeps both
  // usable; the car is ranked below every door, so a door you are actually
  // standing in front of is never taken from you.
  assert.ok((door.priority ?? 1) > car.priority, 'any door outranks the car');
  // Rank first (doors higher than the car), then distance.
  const rank = (anchor) => [anchor.priority ?? 1, Math.hypot(-3.4 - anchor.x, 9.1 - anchor.z)];
  const winner = [door, car].sort((a, b) => rank(b)[0] - rank(a)[0] || rank(a)[1] - rank(b)[1])[0];
  assert.equal(winner.id, 'home-door');

});
