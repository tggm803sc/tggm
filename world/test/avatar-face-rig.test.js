/**
 * Character Studio 2026 — the face rig.
 *
 * The studio offered 24 shape controls, but most of them were only registry
 * entries: the character builder never read them, so dragging the slider moved
 * a number in a save and nothing on the face. This test builds the real Studio
 * 2026 body twice — once at the defaults, once with a single control at its
 * extreme — and compares everything the renderer would draw. A control that
 * changes nothing fails here instead of shipping as a dead knob.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import '../scripts/lib/dom-shims.mjs';

import { FACE_RIG_CONTROLS, FACE_RIG_DEFAULTS, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { buildStudioCharacter } from '../src/world/game/character-2026.js';

/** Geometry, pose and visible skin color are all editable. */
function signature(avatar) {
  const character = buildStudioCharacter(avatar, { detail: 'hero', seed: 7 });
  const root = character.group || character.root || character;
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse((node) => {
    const transform = `${node.type}:${node.position.x.toFixed(4)},${node.position.y.toFixed(4)},${node.position.z.toFixed(4)}`
      + `:${node.scale.x.toFixed(4)},${node.scale.y.toFixed(4)},${node.scale.z.toFixed(4)}`
      + `:${node.rotation.x.toFixed(4)},${node.rotation.y.toFixed(4)},${node.rotation.z.toFixed(4)}`;
    parts.push(transform);
    if(node.material?.color)parts.push(node.material.color.getHexString());
    const position = node.geometry?.attributes?.position;
    if (!position) return;
    let sum = 0;
    for (let i = 0; i < position.count; i += 1) {
      sum += position.getX(i) + position.getY(i) * 3 + position.getZ(i) * 7;
    }
    parts.push(`${node.name || 'mesh'}:${position.count}:${sum.toFixed(3)}`);
  });
  return parts.join('|');
}

const BASE = defaultAvatarConfig({ name: 'Rig Test', faceRig: { ...FACE_RIG_DEFAULTS } });

test('the face rig has twenty-nine shape and appearance controls', () => {
  // The number is part of the promise the studio makes to the player.
  assert.equal(Object.keys(FACE_RIG_CONTROLS).length, 29);
});

test('every face control changes the built character', () => {
  const base = signature(BASE);
  const dead = [];
  for (const [key, control] of Object.entries(FACE_RIG_CONTROLS)) {
    // Move each control to the far end from its default, so a control whose
    // default sits at max is tested at min and still has to do something.
    const value = Math.abs(control.max - control.default) >= Math.abs(control.min - control.default)
      ? control.max
      : control.min;
    if (value === control.default) continue;
    const moved = signature(defaultAvatarConfig({ name: 'Rig Test', faceRig: { ...FACE_RIG_DEFAULTS, [key]: value } }));
    if (moved === base) dead.push(key);
  }
  assert.deepEqual(dead, [], `these controls do not change the built character: ${dead.join(', ')}`);
});

test('the head stays inside the stylised triangle budget', () => {
  // The look is stylised on purpose (docs/TGG-AVATAR-STUDIO.md). That decision is
  // only real if it caps the geometry: without a budget every future "make it
  // more realistic" pass adds triangles to a head that cannot reach realism.
  // Raising these numbers is a decision to revisit the style, not a tidy-up.
  const character = buildStudioCharacter(BASE, { detail: 'hero', seed: 3 });
  const root = character.group || character.root || character;
  let head = null;
  root.traverse((node) => { if (node.name === 'studio-head') head = node; });
  assert.ok(head, 'the head is a named group');
  let triangles = 0;
  let meshes = 0;
  const count = (node) => {
    if (!node.isMesh || !node.geometry?.attributes?.position) return;
    meshes += 1;
    const geometry = node.geometry;
    triangles += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
  };
  head.traverse(count);
  assert.ok(triangles <= 9500, `head is ${Math.round(triangles)} triangles, budget is 9500`);
  assert.ok(meshes <= 28, `head is ${meshes} meshes, budget is 28`);
});

test('a rigged face still matches the unrigged one at the defaults', () => {
  // The default rig must be a no-op, or every old save would silently get a new
  // face the day the controls were connected.
  const explicit = signature(BASE);
  const implicit = signature(defaultAvatarConfig({ name: 'Rig Test' }));
  assert.equal(explicit, implicit);
});
