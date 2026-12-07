/**
 * The character realism pass is held to the same line as the rest of Studio
 * 2026: it may change how a person reads, but it may not blow the head budget,
 * add a light, or make the same save build a different body.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import '../scripts/lib/dom-shims.mjs';

import { defaultAvatarConfig, STUDIO_APPEARANCE } from '../src/world/avatar-config.js';
import { buildStudioCharacter } from '../src/world/game/character-2026.js';

const avatar = defaultAvatarConfig({ name: 'Realism Test' });

function counts(character) {
  let meshes = 0;
  let triangles = 0;
  let lights = 0;
  character.traverse((node) => {
    if (node.isLight) lights += 1;
    if (!node.isMesh || !node.geometry?.attributes?.position) return;
    meshes += 1;
    const geometry = node.geometry;
    triangles += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
  });
  return { meshes, triangles, lights };
}

test('the realism pass keeps the body and head budgets', () => {
  const character = buildStudioCharacter(avatar, { detail: 'hero', seed: 3 });
  const body = counts(character);
  assert.ok(body.meshes >= 60 && body.meshes <= 90, `body is ${body.meshes} meshes`);
  assert.equal(body.lights, 0, 'a body may not carry a light');

  const head = character.getObjectByName('studio-head');
  assert.ok(head, 'the head is a named group');
  let headMeshes = 0;
  let headTriangles = 0;
  head.traverse((node) => {
    if (!node.isMesh || !node.geometry?.attributes?.position) return;
    headMeshes += 1;
    const geometry = node.geometry;
    headTriangles += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
  });
  assert.ok(headTriangles <= 9500, `head is ${Math.round(headTriangles)} triangles`);
  assert.ok(headMeshes <= 28, `head is ${headMeshes} meshes`);
});

test('the skull carries form shading instead of one flat skin value', () => {
  const character = buildStudioCharacter(avatar, { detail: 'hero', seed: 3 });
  const head = character.getObjectByName('studio-head');
  let skull = null;
  head.traverse((node) => {
    if (node.isMesh && node.geometry?.attributes?.color && node.material?.vertexColors) skull = node;
  });
  assert.ok(skull, 'the skull has a vertex-coloured material');
  const colors = skull.geometry.getAttribute('color');
  let min = 1;
  let max = 0;
  for (let i = 0; i < colors.count; i += 1) {
    min = Math.min(min, colors.getX(i));
    max = Math.max(max, colors.getX(i));
  }
  assert.ok(min < 0.75, `shading never darkens (min ${min.toFixed(3)})`);
  // The brightest vertex sits at brow height, where the upper-face falloff is
  // still in play, so it lands just under full white rather than at 1.0.
  assert.ok(max > 0.9, `shading never reaches the light (max ${max.toFixed(3)})`);
});

test('eyes are narrowed and carry a wet iris, not a bare bead', () => {
  const character = buildStudioCharacter(avatar, { detail: 'hero', seed: 3 });
  const eyes = character.userData.rig.studio.eyes;
  assert.equal(eyes.length, 2);
  for (const eye of eyes) {
    assert.ok(Math.abs(eye.scale.y - 0.84) < 1e-6, 'the palpebral opening is narrowed');
    const sclera = eye.children.find((child) => child.isMesh && child.material?.clearcoat > 0);
    assert.ok(sclera, 'the eye has a wet sclera material');
    assert.ok(sclera.material.color.getHex() < 0xd6d0c4, 'the sclera is no longer paper white');
  }
});

test('hair reads as a fibre material, not a moulded cap', () => {
  const character = buildStudioCharacter(avatar, { detail: 'hero', seed: 3 });
  const hair = character.getObjectByName('studio-hair');
  assert.ok(hair, 'the hair group exists');
  const cap = hair.children.find((child) => child.isMesh && child.geometry?.attributes?.position);
  assert.equal(cap.material.type, 'MeshPhysicalMaterial');
  assert.ok(cap.material.sheen > 0.2, `sheen is ${cap.material.sheen}`);
});

test('clothing has real construction lines', () => {
  const hoodie = buildStudioCharacter({ ...avatar, castOutfit: 'male-hoodie' }, { detail: 'hero', seed: 3 });
  assert.equal(hoodie.getObjectsByProperty('name', 'garment-shoulder-seam').length, 2);
  assert.ok(hoodie.getObjectByName('garment-zip'), 'the hoodie has a zip');
  assert.ok(hoodie.getObjectByName('garment-pocket-lip'), 'the hoodie has a pocket lip');
  assert.ok(hoodie.getObjectByName('garment-hem-rib'), 'the hem is ribbed');
  // A suit keeps its seams and hem but not the casual zip.
  const suit = buildStudioCharacter(avatar, { detail: 'hero', seed: 3 });
  assert.ok(suit.getObjectByName('garment-shoulder-seam'));
  assert.equal(suit.getObjectByName('garment-zip'), undefined);
});

test('the same save rebuilds the same person', () => {
  const a = buildStudioCharacter(avatar, { detail: 'hero', seed: 11 });
  const b = buildStudioCharacter(avatar, { detail: 'hero', seed: 11 });
  const sample = (character) => {
    const rows = [];
    character.updateMatrixWorld(true);
    character.traverse((node) => {
      if (!node.isMesh) return;
      const p = node.position;
      rows.push(`${node.name}:${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`);
    });
    return rows.join('|');
  };
  assert.equal(sample(a), sample(b));
});

test('every authored look still builds after the realism pass', () => {
  for (const face of STUDIO_APPEARANCE.face) {
    for (const eyes of STUDIO_APPEARANCE.eyes) {
      const character = buildStudioCharacter({ ...avatar, face: face.id, eyes: eyes.id });
      assert.equal(character.userData.rig.studio.eyes.length, 2);
    }
  }
  for (const hair of ['fade', 'crop', 'curls', 'locs', 'waves', 'bun', 'bald']) {
    const character = buildStudioCharacter({ ...avatar, hair });
    assert.ok(character.getObjectByName('studio-hair'), `${hair} has no hair group`);
  }
});
