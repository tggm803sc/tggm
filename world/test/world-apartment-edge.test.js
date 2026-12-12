/**
 * 721 East: the site around the building, and the routes it must not close.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { moveCapsule, blockedByCapsule } from '../src/world/game/foot-physics.js';

const scene = buildApartments({ settings: { dynamicLights: 0 } });

function walk(points) {
  let x = points[0][0];
  let z = points[0][1];
  for (const [nextX, nextZ] of points.slice(1)) {
    const step = moveCapsule({ x, y: 0, z }, nextX - x, nextZ - z, scene.colliders);
    assert.ok(!step.blocked, `clear walking to ${nextX},${nextZ} (blocked by ${blockedByCapsule(scene.colliders, nextX, nextZ, 0)?.tag || 'geometry'})`);
    assert.ok(Math.hypot(step.x - nextX, step.z - nextZ) < 0.02, `reaches ${nextX},${nextZ}`);
    x = step.x;
    z = step.z;
  }
}

test('the complex edge is built: walk, planters, locker, pergola, sign, kerb and roof tank', () => {
  const names = [
    'apartment-edge-front-walk',
    'apartment-edge-front-planter',
    'apartment-edge-parcel-locker',
    'apartment-edge-pergola-post',
    'apartment-edge-pergola-slat',
    'apartment-edge-lot-sign',
    'apartment-edge-kerb',
    'apartment-edge-wheel-stop',
    'apartment-edge-lot-light',
    'apartment-edge-roof-tank',
  ];
  for (const name of names) {
    const node = scene.root.getObjectByName(name);
    assert.ok(node, `missing ${name}`);
    assert.ok(node.isMesh || node.userData?.mergedBounds, `${name} carries geometry`);
  }
  assert.equal(scene.complexEdge.pergola.w, 3.8);
  const tags = new Set(scene.colliders.map((entry) => entry.tag));
  for (const tag of ['apartment-edge-planter', 'apartment-edge-parcel', 'apartment-edge-post', 'apartment-edge-sign']) {
    assert.ok(tags.has(tag), `missing collider ${tag}`);
  }
});

test('front walk, lobby, lot and courtyard routes stay open', () => {
  walk([[-12, -3], [-12, -8], [-12, -12], [-0.8, -12], [2.4, -9.9]]);
  walk([[-12, -6], [-9, -6], [-4.5, -6]]);
  walk([[-6.5, 5], [-6.5, 11], [-6.5, 16]]);
  walk([[0, 18], [0, 23], [3.2, 23]]);
  walk([[-6.5, 6], [0.6, 6], [3.15, 6.9]]);
});

test('the new solids stop a walker, and the profile adds no light', () => {
  assert.equal(blockedByCapsule(scene.colliders, -2.72, -6.0, 0)?.tag, 'apartment-edge-parcel');
  assert.equal(blockedByCapsule(scene.colliders, -13.9, 1.8, 0)?.tag, 'apartment-edge-planter');
  assert.equal(blockedByCapsule(scene.colliders, -14.8, 10, 0)?.tag, 'apartment-edge-post');
  const lights = [];
  scene.root.traverse((node) => { if (node.isPointLight) lights.push(node); });
  assert.equal(lights.length, 0, 'no dynamic light on the mobile-low profile');
});
