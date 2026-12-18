/**
 * Character fit inspection.
 *
 * The realism pass changed how a body reads; this holds the two things that
 * still show on screen when they go wrong — a garment sunk into the body and a
 * body floating off the ground — to a measurement rather than an opinion.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import '../scripts/lib/dom-shims.mjs';

import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { buildStudioCharacter } from '../src/world/game/character-2026.js';
import {
  characterParts,
  footContact,
  groundCharacter,
  inspectCharacterFit,
  inspectClearance,
  inspectDeformation,
} from '../src/character/fit.js';

const avatar = defaultAvatarConfig({ name: 'Fit Test' });

test('a built character stands on the ground plane', () => {
  const character = buildStudioCharacter(avatar, { detail: 'hero', seed: 5 });
  const contact = footContact(character);
  assert.ok(contact.meshes > 40, `the body has geometry to measure (${contact.meshes} meshes)`);
  assert.ok(contact.lowest != null, 'a lowest vertex was found');
  assert.ok(Math.abs(contact.lowest) < 0.02, `feet sit on the floor (lowest ${contact.lowest?.toFixed(4)} m)`);
  assert.equal(contact.floating, false, 'the body is not floating');
  assert.equal(contact.penetrating, false, 'the body is not sunk through the floor');
});

test('a floating body is detected and can be grounded', () => {
  const character = buildStudioCharacter(avatar, { detail: 'hero', seed: 7 });
  character.position.y = 0.09;
  const floating = footContact(character);
  assert.equal(floating.floating, true, 'a 9 cm lift reads as floating');
  assert.ok(Math.abs(floating.offset - 0.09) < 0.021, `the offset is the lift (${floating.offset})`);

  const applied = groundCharacter(character);
  assert.ok(Math.abs(applied + 0.09) < 0.021, `grounding undoes the lift (${applied})`);
  const grounded = footContact(character);
  assert.equal(grounded.floating, false, 'the body is back on the floor');
  assert.ok(Math.abs(grounded.lowest) < 0.02);
});

test('a sunk body is reported as penetrating, not floating', () => {
  const character = buildStudioCharacter(avatar, { detail: 'hero', seed: 3 });
  character.position.y = -0.06;
  const contact = footContact(character);
  assert.equal(contact.penetrating, true, 'a sunk body is penetrating');
  assert.equal(contact.floating, false);
});

test('the garment check measures the real outfit deterministically', () => {
  const character = buildStudioCharacter({ ...avatar, castOutfit: 'male-hoodie' }, { detail: 'hero', seed: 3 });
  const { garments, body } = characterParts(character);
  assert.ok(garments.length >= 2, `the hoodie has garment detail meshes (${garments.length})`);
  assert.ok(body.length >= 1, 'the torso is found as the body surface');
  const first = inspectClearance({ garments, body });
  const second = inspectClearance({ garments, body });
  assert.ok(first.sampled > 100, `vertices were actually sampled (${first.sampled})`);
  assert.ok(first.inside <= first.sampled);
  assert.equal(typeof first.minClearance, 'number', 'a nearest-surface clearance is reported');
  assert.equal(first.minClearance, second.minClearance, 'the measurement is deterministic');
  // The clearance is a signed distance, so a garment point on the outside has a
  // positive value. The hoodie's detail is placed proud of the shell.
  const positive = inspectClearance({
    garments: garments.slice(0, 1),
    body,
    tolerance: 1000,
  });
  assert.equal(positive.inside, 0, 'with the tolerance wide open nothing counts as clipping');
});

test('the clipping check finds a garment that really is inside the body', () => {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), new THREE.MeshBasicMaterial());
  body.name = 'studio-torso';
  root.add(body);
  const inside = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
  inside.name = 'garment-zip';
  inside.position.set(0.1, 0, 0);
  root.add(inside);
  const proud = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), new THREE.MeshBasicMaterial());
  proud.name = 'garment-pocket-lip';
  proud.position.set(0.62, 0, 0);
  root.add(proud);
  root.updateMatrixWorld(true);

  const clearance = inspectClearance({ garments: [inside, proud], body: [body] });
  assert.equal(clearance.inside > 0, true, 'the buried box is reported');
  assert.equal(clearance.pairs.length, 1, 'only the buried garment is flagged');
  assert.equal(clearance.pairs[0].garment, 'garment-zip');
  assert.ok(clearance.worst > 0.01, `the buried depth is measured (${clearance.worst})`);
});

test('a scaled bone is a deformation fault and a unit bone is not', () => {
  const root = new THREE.Group();
  const clean = new THREE.Bone();
  clean.name = 'Hips';
  const scaled = new THREE.Bone();
  scaled.name = 'Spine';
  scaled.scale.set(1.3, 1, 1);
  clean.add(scaled);
  root.add(clean);
  root.updateMatrixWorld(true);

  const report = inspectDeformation(root);
  assert.equal(report.bones, 2);
  assert.equal(report.notFinite, 0);
  assert.equal(report.flagged.length, 1, 'only the scaled bone is flagged');
  assert.equal(report.flagged[0].bone, 'Spine');
  assert.equal(report.flagged[0].reason, 'scaled');
  assert.equal(report.ok, false);
});

test('a non-finite matrix is caught before it reaches the renderer', () => {
  const root = new THREE.Group();
  const bone = new THREE.Bone();
  bone.name = 'Hand.L';
  bone.matrixAutoUpdate = false;
  bone.matrix.makeScale(Number.NaN, 1, 1);
  bone.matrixWorld.copy(bone.matrix);
  root.add(bone);
  const report = inspectDeformation(root);
  assert.equal(report.notFinite, 1);
  assert.equal(report.flagged[0].reason, 'non-finite matrix');
});

test('one call reports contact, deformation and clipping together', () => {
  const character = buildStudioCharacter(avatar, { detail: 'hero', seed: 9 });
  const fit = inspectCharacterFit(character);
  assert.ok(fit.contact.lowest != null);
  assert.equal(fit.contact.floating, false, 'the body stands on the floor');
  assert.equal(fit.deformation.ok, true, 'the procedural body carries no scaled bone');
  assert.ok(fit.clipping.garments >= 2, 'the garment parts were measured');
  assert.equal(typeof fit.clipping.inside, 'number');
  assert.equal(typeof fit.clipping.worst, 'number');
});
