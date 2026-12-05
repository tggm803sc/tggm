/**
 * Placed assets are solid.
 *
 * A delivered asset used to be scenery: the player walked through it, the van
 * drove through it and the follow camera looked straight through it, because it
 * was never in any collider list. These tests pin the three behaviours that
 * make a placement part of the world — walking into it, walking around it, and
 * the camera resolving against it — and they pin the reason a placement must
 * not be added to `sceneInfo.colliders`: a placed asset's solid has to be
 * derived from its mount so that removing it removes the solid.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveObstacles } from '../src/world/driving.js';
import { resolveCameraCollision } from '../src/world/game/vehicle-camera.js';
import { mergeColliders, placementCollider } from '../src/world/game/placement-solids.js';

const PLAYER_RADIUS = 0.42;

/** The world box a mounted 2 m crate produces, centred on (x, z). */
const crateBox = (x, z, size = 2, height = 2) => ({
  min: { x: x - size / 2, y: 0, z: z - size / 2 },
  max: { x: x + size / 2, y: height, z: z + size / 2 },
});

test('a mounted asset becomes one collider carrying its footprint and height', () => {
  const collider = placementCollider(crateBox(3, -4), 'pl-1');
  assert.deepEqual(collider, {
    minX: 2,
    maxX: 4,
    minZ: -5,
    maxZ: -3,
    top: 2,
    tag: 'placement-pl-1',
  });
});

test('an asset with no measurable volume produces no collider', () => {
  assert.equal(placementCollider(null, 'x'), null);
  assert.equal(placementCollider({ min: {}, max: {} }, 'x'), null);
  // A flat plane is walkable, not solid: a sub-2 cm footprint is a degenerate box.
  assert.equal(placementCollider(crateBox(0, 0, 0.01), 'x'), null);
});

test('the merge leaves the city colliders untouched and adds the placements', () => {
  const city = [{ minX: 0, maxX: 1, minZ: 0, maxZ: 1, tag: 'building' }];
  const merged = mergeColliders(city, [placementCollider(crateBox(3, 3), 'a')]);
  assert.equal(merged.length, 2);
  assert.equal(city.length, 1, 'the scene collider array must not be mutated');
  assert.equal(mergeColliders(city, []), city, 'no placements means no copy');
});

test('walking into a placed asset stops the player in front of it', () => {
  const collider = placementCollider(crateBox(0, 2), 'crate');
  // Standing 10 cm off the crate's south face and still pushing into it.
  const resolved = resolveObstacles(
    { x: 0, z: 0.9, speed: 3 },
    [collider],
    PLAYER_RADIUS,
  );
  assert.ok(resolved.z < 1 - PLAYER_RADIUS + 1e-6, `player got to z=${resolved.z}, inside the crate`);
});

test('walking around a placed asset is not blocked beside it', () => {
  const collider = placementCollider(crateBox(0, 2), 'crate');
  // The crate spans x -1..1: a metre and a half to the side is clear pavement.
  const beside = resolveObstacles({ x: 2.5, z: 2, speed: 3 }, [collider], PLAYER_RADIUS);
  assert.equal(beside.x, 2.5);
  assert.equal(beside.z, 2);
});

test('the follow camera resolves against a placed asset instead of looking through it', () => {
  const target = { x: 0, y: 1.25, z: 0 };
  // The boom points away from the player, through the crate behind them.
  const desired = { x: 0, y: 2.6, z: -4 };
  const open = resolveCameraCollision(target, desired, []);
  assert.equal(open.collided, false);

  const crate = placementCollider(crateBox(0, -2), 'crate');
  const hit = resolveCameraCollision(target, desired, [crate]);
  assert.equal(hit.collided, true, 'a 2 m crate must stop the boom');
  assert.ok(hit.z > -1, `camera ended at z=${hit.z}, past the crate`);
});

test('the camera may look over a low asset that publishes a height', () => {
  const target = { x: 0, y: 1.25, z: 0 };
  const desired = { x: 0, y: 2.6, z: -4 };
  // A parked car 2.7 m behind the player: solid to a walker, but by the time the
  // boom reaches it the lens is at 2.2 m, well over a 1.65 m roof.
  const car = { minX: -1, maxX: 1, minZ: -3.6, maxZ: -2.7, top: 1.65 };
  const over = resolveCameraCollision(target, desired, [car]);
  assert.equal(over.collided, false, 'the boom is above the car roof');

  // The same box without a height is a building: it blocks all the way up.
  const building = { minX: -1, maxX: 1, minZ: -3.6, maxZ: -2.7 };
  assert.equal(resolveCameraCollision(target, desired, [building]).collided, true);
});
