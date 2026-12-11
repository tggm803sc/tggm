/**
 * 721 East: the new second floor, its stair, units 2A/2C and the upper shells.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { UPPER, WING } from '../src/world/game/apartment-floors.js';
import { buildSurfaceIndex, moveCapsule, blockedByCapsule, stepFoot } from '../src/world/game/foot-physics.js';

const scene = buildApartments({ settings: { dynamicLights: 0 } });
const F = WING.floor;

function walk(points, y) {
  let x = points[0][0];
  let z = points[0][1];
  for (const [nextX, nextZ] of points.slice(1)) {
    const step = moveCapsule({ x, y, z }, nextX - x, nextZ - z, scene.colliders);
    assert.ok(!step.blocked, `clear walking to ${nextX},${nextZ} (blocked by ${blockedByCapsule(scene.colliders, nextX, nextZ, y)?.tag || 'geometry'})`);
    assert.ok(Math.hypot(step.x - nextX, step.z - nextZ) < 0.02, `reaches ${nextX},${nextZ}`);
    x = step.x;
    z = step.z;
  }
}

test('the second floor, its stair and the upper shells are built', () => {
  for (const name of [
    'apartment-floor2-slab',
    'apartment-floor2-ceiling',
    'apartment-stair-tread',
    'apartment-stair-landing',
    'apartment-floor2-window-2a',
    'apartment-floor2-window-2c',
    'apartment-floor3-south',
    'apartment-floor4-south',
    'apartment-floor4-roof',
    'apartment-floor4-parapet',
  ]) {
    const node = scene.root.getObjectByName(name);
    assert.ok(node, `missing ${name}`);
    assert.ok(node.isMesh || node.userData?.mergedBounds, `${name} carries geometry`);
  }
  const floors = scene.grounds.filter((entry) => entry.tag === 'apartment-stair');
  assert.equal(floors.length, 14, 'fourteen treads are walkable');
  const tops = floors.map((entry) => entry.top);
  assert.ok(Math.max(...tops) <= F + 0.01, 'the flight ends at the floor');
  assert.ok(Math.min(...tops) > 0, 'the flight starts above the ground');
  assert.ok(scene.apartmentFloors.top > 8, 'floors 3 and 4 rise above the block');
});

test('the stair is climbed on foot from the lot side', () => {
  const surfaces = buildSurfaceIndex(scene.grounds);
  let state = { x: 11.4, y: 0.06, z: 16.9, vy: 0, grounded: true };
  for (let i = 0; i < 420; i += 1) {
    state = stepFoot(state, { dirX: 0, dirZ: -1, speed: 2.0 }, { colliders: scene.colliders, surfaces, floorY: 0 }, 1 / 60);
  }
  assert.ok(state.y > F - 0.1, `climbed to the second floor (y=${state.y.toFixed(2)}, z=${state.z.toFixed(2)})`);
});

test('the corridor and both unit doors stay walkable, and the laundry below is untouched', () => {
  // Landing, through the stair door, into the corridor.
  walk([[11.4, 8.9], [11.4, 9.2], [9.0, 9.2], [8.6, 9.4]], F);
  // Corridor to unit 2A and back out.
  walk([[8.6, 9.4], [8.6, 10.1], [6.9, 10.1]], F);
  // Corridor to unit 2C.
  walk([[8.6, 10.1], [8.6, 13.9], [4.6, 13.9]], F);
  // The ground-floor laundry is not blocked by the floor above it.
  walk([[4, 10], [4, 12], [7, 12]], 0);
});

test('units 2A and 2C are furnished and their furniture is solid', () => {
  for (const name of [
    'apartment-2a-bed-mattress',
    'apartment-2a-kitchenette-top',
    'apartment-2a-table',
    'apartment-2a-wardrobe',
    'apartment-2a-bath-tray',
    'apartment-2c-sofa-base',
    'apartment-2c-bed-mattress',
    'apartment-2c-desk',
    'apartment-2c-kitchenette-top',
    'apartment-2c-bath-tray',
  ]) {
    const node = scene.root.getObjectByName(name);
    assert.ok(node, `missing ${name}`);
  }
  for (const tag of ['apartment-2a-bed', 'apartment-2a-wardrobe', 'apartment-2c-sofa', 'apartment-2c-bed']) {
    assert.ok(scene.colliders.some((entry) => entry.tag === tag), `missing collider ${tag}`);
  }
  const bed = scene.root.getObjectByName('apartment-2a-bed-mattress');
  const box = new Box3().setFromObject(bed);
  assert.ok(box.min.y >= F, 'the bed sits on the new floor');
  // Both units stay inside the wing.
  for (const unit of [UPPER.unit2A, UPPER.unit2C]) {
    assert.ok(unit.minX >= WING.minX && unit.maxX <= WING.maxX, 'unit fits the wing in x');
    assert.ok(unit.minZ >= WING.minZ && unit.maxZ <= WING.maxZ, 'unit fits the wing in z');
  }
  const lights = [];
  scene.root.traverse((node) => { if (node.isPointLight) lights.push(node); });
  assert.equal(lights.length, 0, 'no dynamic light on the mobile-low profile');
});
