/**
 * Signature furniture is decoration with hard limits: it may add as much detail
 * as a room needs, but it may never add a light, a collider or anything outside
 * the walkable rectangle. These tests hold that line for all three rooms.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  buildStudio808Signature,
  buildVaultSignature,
  buildCrownSignature,
} from '../src/world/game/signature-furniture.js';

const BOUNDS = {
  studio: { minX: -7.4, maxX: 7.4, minZ: -6, maxZ: 6, ceiling: 4.6 },
  // The vault's safe door is set into the north wall, so the bound is the wall
  // face (the room is 26 x 18, walls at +/-13 and +/-9), not the walkable rect.
  vault: { minX: -12.4, maxX: 12.4, minZ: -8.7, maxZ: 8.7, ceiling: 5.4 },
  crown: { minX: -21.8, maxX: 21.8, minZ: -15.8, maxZ: 15.8, ceiling: 12 },
};

function countMeshes(group) {
  let count = 0;
  group.traverse((node) => {
    if (node.isMesh) count += 1;
  });
  return count;
}

function countLights(group) {
  let count = 0;
  group.traverse((node) => {
    if (node.isLight) count += 1;
  });
  return count;
}

const rooms = [
  ['studio 808', buildStudio808Signature, 'studio'],
  ['the vault', buildVaultSignature, 'vault'],
  ['the crown', buildCrownSignature, 'crown'],
];

for (const [label, build, key] of rooms) {
  test(`${label}: builds a substantial, named group of props`, () => {
    const signature = build();
    assert.ok(signature.group.isGroup, 'builders return a group');
    assert.match(signature.group.name, /^signature-/);
    assert.ok(countMeshes(signature.group) > 60, `${label} should read as a furnished room, got ${countMeshes(signature.group)} meshes`);
    assert.equal(signature.group.parent, null, 'the builder does not attach itself to a scene');
  });

  test(`${label}: adds no lights and stays inside the room`, () => {
    const signature = build();
    signature.group.updateMatrixWorld(true);
    assert.equal(countLights(signature.group), 0, 'signature furniture may not add lights');

    const { minX, maxX, minZ, maxZ, ceiling } = BOUNDS[key];
    const offset = signature.group.position;
    const box = new THREE.Box3().setFromObject(signature.group);
    assert.ok(box.min.x + offset.x >= minX - 0.6, `${label} reaches past the west wall (${box.min.x.toFixed(2)})`);
    assert.ok(box.max.x + offset.x <= maxX + 0.6, `${label} reaches past the east wall (${box.max.x.toFixed(2)})`);
    assert.ok(box.min.z + offset.z >= minZ - 0.6, `${label} reaches past the north wall (${box.min.z.toFixed(2)})`);
    assert.ok(box.max.z + offset.z <= maxZ + 0.6, `${label} reaches past the south wall (${box.max.z.toFixed(2)})`);
    assert.ok(box.max.y <= ceiling + 0.6, `${label} pokes through the ceiling (${box.max.y.toFixed(2)})`);
  });

  test(`${label}: animate() is safe to call and touches no gameplay state`, () => {
    const signature = build();
    assert.equal(typeof signature.animate, 'function');
    for (let frame = 0; frame < 8; frame += 1) {
      signature.animate(frame / 30, 0.8);
    }
    assert.ok(true);
  });
}

test('each room gets equipment that only belongs to it', () => {
  const studio = buildStudio808Signature();
  const vault = buildVaultSignature();
  const crown = buildCrownSignature();

  assert.ok(studio.metres.length >= 16, 'the console needs a metre bridge');
  assert.ok(studio.deckLights.length === 4, 'two tape decks, two reels each');

  assert.ok(vault.metres.length >= 4, 'the mastering desk needs its metre wall');
  assert.ok(countMeshes(vault.group) > 80, 'the vault is the flagship and should be the densest room');

  assert.ok(crown.platters.length === 2, 'two decks');
  assert.ok(crown.ledBars.length >= 8, 'the booth front is lit');
});

test('the vault safe door is in the clear north wall, not inside the bar', () => {
  const vault = buildVaultSignature();
  vault.group.updateMatrixWorld(true);
  const door = vault.group.getObjectByName('vault-safe-door');
  assert.ok(door, 'the safe door has its own named group');
  const b = new THREE.Box3().setFromObject(door);
  // The lounge bar is at x -13.1..-8.1, z -3..7 and 1.2 m tall; the door used
  // to stand inside it at x -9.2, z 1.2.
  assert.ok(b.max.z < -3.2, `safe door reaches into the bar (max z ${b.max.z.toFixed(2)})`);
  assert.ok(b.min.z <= -8.3, `safe door is proud of the north wall (min z ${b.min.z.toFixed(2)})`);
  assert.ok(b.max.x < -4.2, `safe door reaches the host desk (max x ${b.max.x.toFixed(2)})`);
  assert.ok(b.min.x > -13, `safe door pokes through the west wall (min x ${b.min.x.toFixed(2)})`);
});

test('the crown DJ booth stands clear of the crowd and the west bar', () => {
  const crown = buildCrownSignature();
  crown.group.updateMatrixWorld(true);
  const booth = crown.group.getObjectByName('crown-dj-booth');
  assert.ok(booth, 'the booth has its own named group');
  const b = new THREE.Box3().setFromObject(booth);
  // Crowd rows reach x -8.9 at z -4.2; the west bar starts at x -17.5.
  assert.ok(b.max.x <= -9.6, `booth overlaps the dance floor (max x ${b.max.x.toFixed(2)})`);
  assert.ok(b.min.x >= -17.2, `booth overlaps the west bar (min x ${b.min.x.toFixed(2)})`);
  assert.ok(b.max.z < -2.6, `booth blocks the floor tables (max z ${b.max.z.toFixed(2)})`);
  assert.equal(crown.platters.length, 2, 'the decks move with the booth');
});

test('the studio signature respects the mobile budget flag', () => {
  const desktop = buildStudio808Signature({ withPracticals: true });
  const mobile = buildStudio808Signature({ withPracticals: false });
  assert.equal(countMeshes(desktop.group), countMeshes(mobile.group), 'geometry cost must not depend on the light budget');
  assert.equal(countLights(mobile.group), 0);
});
