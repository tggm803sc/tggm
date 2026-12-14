/**
 * Studio Row — the Studio 808 frontage and the row beside it.
 *
 * These tests build the geometry in Node (no textures, no canvas) and check the
 * two things that can regress silently: that the frontage is actually part of
 * the district a player loads, and that the mobile build is materially smaller
 * than the desktop one rather than an identical copy.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import '../scripts/lib/dom-shims.mjs';
import { STUDIO_ROW_FRONTAGE, buildStudioRowFrontage } from '../src/world/game/studio-row.js';
import { venueById } from '../src/world/venues.js';

function stats(group) {
  let meshes = 0;
  let triangles = 0;
  group.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    meshes += 1;
    const index = node.geometry.index?.count || 0;
    const position = node.geometry.attributes?.position?.count || 0;
    triangles += Math.round((index || position) / 3);
  });
  return { meshes, triangles };
}

test('the frontage builds a door, a label office and two shops with colliders', () => {
  const built = buildStudioRowFrontage();
  const counts = stats(built.group);
  assert.equal(built.group.name, 'studio-row-frontage');
  assert.ok(counts.meshes > 120, `only ${counts.meshes} meshes`);
  assert.ok(counts.triangles > 600, `only ${counts.triangles} triangles`);
  // Office, two shops, two parked cars, a tree pit and a bench.
  assert.equal(built.colliders.length, 2 + STUDIO_ROW_FRONTAGE.units.length + 3);
  assert.ok(built.colliders.every((collider) => collider.maxX > collider.minX && collider.maxZ > collider.minZ));

  // The door approach is deliberately not a collider: the player has to reach
  // the venue entrance at (-124, -115) and the desk beside it.
  const blocksDoor = built.colliders.some(
    (collider) => -124 >= collider.minX && -124 <= collider.maxX && -115 >= collider.minZ && -115 <= collider.maxZ,
  );
  assert.equal(blocksDoor, false);
  const blocksDesk = built.colliders.some(
    (collider) =>
      STUDIO_ROW_FRONTAGE.booking.x >= collider.minX &&
      STUDIO_ROW_FRONTAGE.booking.x <= collider.maxX &&
      STUDIO_ROW_FRONTAGE.booking.z >= collider.minZ &&
      STUDIO_ROW_FRONTAGE.booking.z <= collider.maxZ,
  );
  assert.equal(blocksDesk, false);

  // Materials are animated, never transforms, so the static merge stays safe.
  built.animate(0.5);
  const bulb = built.materials.bulb.color;
  built.animate(0.5);
  assert.notEqual(bulb.getHex(), new THREE.Color('#ffdca6').getHex());
});

test('the mobile build is smaller than the desktop one', () => {
  const pc = stats(buildStudioRowFrontage({ quality: 'pc' }).group);
  const android = stats(buildStudioRowFrontage({ quality: 'android' }).group);
  assert.ok(android.meshes < pc.meshes, `android ${android.meshes} meshes vs pc ${pc.meshes}`);
  assert.ok(android.triangles < pc.triangles, `android ${android.triangles} tris vs pc ${pc.triangles}`);
});

test('the desk geometry and the venue record stand in the same place', () => {
  // The desk is drawn by this module and answered by the session through the
  // venue record; if the two drift apart the prompt never appears.
  const venue = venueById('studio-808');
  assert.ok(venue?.booking, 'Studio 808 has no booking desk');
  assert.equal(venue.booking.x, STUDIO_ROW_FRONTAGE.booking.x);
  assert.equal(venue.booking.z, STUDIO_ROW_FRONTAGE.booking.z);
  assert.equal(venue.booking.radius, STUDIO_ROW_FRONTAGE.booking.radius);

  // The frontage's door and the venue entrance are the same coordinate, and the
  // desk is close enough to the door to be found but outside its own colliders.
  assert.equal(venue.entrance.x, STUDIO_ROW_FRONTAGE.door.x);
  assert.equal(venue.entrance.z, STUDIO_ROW_FRONTAGE.door.z);
  const built = buildStudioRowFrontage();
  const inside = built.colliders.some(
    (box) =>
      STUDIO_ROW_FRONTAGE.booking.x >= box.minX &&
      STUDIO_ROW_FRONTAGE.booking.x <= box.maxX &&
      STUDIO_ROW_FRONTAGE.booking.z >= box.minZ &&
      STUDIO_ROW_FRONTAGE.booking.z <= box.maxZ,
  );
  assert.equal(inside, false);
});

test('Studio 808 upper facade adds architectural depth without entering the doorway', () => {
  const pc = buildStudioRowFrontage({ quality: 'pc' });
  const mobile = buildStudioRowFrontage({ quality: 'android' });
  const upper = pc.group.getObjectByName('studio-808-upper-facade');
  const small = mobile.group.getObjectByName('studio-808-upper-facade');
  assert.ok(upper && small);
  assert.equal(upper.children.filter(mesh => mesh.name === 'studio-upper-window-frame').length, 4);
  assert.equal(small.children.filter(mesh => mesh.name === 'studio-upper-glazing').length, 4);
  assert.ok(small.children.length < upper.children.length);
  const sill = upper.getObjectByName('studio-upper-window-sill');
  const glass = upper.getObjectByName('studio-upper-glazing');
  assert.ok(sill.position.z + sill.geometry.parameters.depth / 2 >
    glass.position.z + glass.geometry.parameters.depth / 2);
  assert.ok(upper.getObjectByName('studio-roof-coping').position.y > STUDIO_ROW_FRONTAGE.studio.height);
  assert.ok(new THREE.Box3().setFromObject(upper).min.y > 7.6);
  assert.deepEqual(pc.colliders, mobile.colliders);
});
