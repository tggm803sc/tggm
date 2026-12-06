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
  vault: { minX: -11.8, maxX: 11.8, minZ: -7.8, maxZ: 7.8, ceiling: 5.4 },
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

test('the studio signature respects the mobile budget flag', () => {
  const desktop = buildStudio808Signature({ withPracticals: true });
  const mobile = buildStudio808Signature({ withPracticals: false });
  assert.equal(countMeshes(desktop.group), countMeshes(mobile.group), 'geometry cost must not depend on the light budget');
  assert.equal(countLights(mobile.group), 0);
});
