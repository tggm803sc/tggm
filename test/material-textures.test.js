/**
 * PBR texture persistence and reusable asset foundations. Textures are stored
 * as data URLs so they survive project save/load and library serialization
 * without a server.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { app } from '../src/core/state.js';
import { view } from '../src/core/scene.js';
import {
  addPrimitive,
} from '../src/create/primitives.js';
import {
  describeMaterial,
  makeMaterial,
  setMaterialTexture,
} from '../src/create/materials.js';
import {
  insertSerialized,
  loadLocal,
  saveLocal,
  serializeObjectForLibrary,
} from '../src/core/project.js';
import { validateAssetPayload } from '../src/assets/validate.js';
import { setupStudio } from '../test-support/studio-harness.js';

const TEXTURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLzWQAAAABJRU5ErkJggg==';

let studio;

beforeEach(() => {
  studio = setupStudio();
});

test('material texture descriptors are serialized and survive save/load', () => {
  const mesh = addPrimitive('box', { name: 'Textured Crate' });
  const material = makeMaterial({ color: '#8b6b4a', roughness: 0.58, metalness: 0.1 });
  setMaterialTexture(material, 'map', TEXTURE);
  setMaterialTexture(material, 'normalMap', TEXTURE);
  mesh.material = material;
  const described = describeMaterial(material);
  assert.equal(described.textures.map, TEXTURE);
  assert.equal(described.textures.normalMap, TEXTURE);

  const saved = saveLocal();
  assert.equal(saved.ok, true);

  // Wipe the live material before restoring the exact same project.
  view.world.remove(mesh);
  app.registry.delete(mesh.userData.id);

  const loaded = loadLocal();
  assert.equal(loaded.ok, true);
  const restored = view.world.children.find((node) => node.name === 'Textured Crate');
  assert.ok(restored, 'the textured object must be restored');
  assert.equal(restored.material.userData.textures.map, TEXTURE);
  assert.equal(restored.material.userData.textures.normalMap, TEXTURE);
  assert.equal(restored.material.roughness, 0.58);
});

test('textured object payloads carry PBR maps through library insertion', () => {
  const mesh = addPrimitive('sphere', { name: 'Textured Orb' });
  const material = makeMaterial({ color: '#4fd1c5' });
  setMaterialTexture(material, 'map', TEXTURE);
  setMaterialTexture(material, 'emissiveMap', TEXTURE);
  mesh.material = material;

  const payload = serializeObjectForLibrary(mesh);
  assert.equal(payload.type, 'mesh');
  assert.equal(payload.material.textures.map, TEXTURE);
  const validation = validateAssetPayload(payload);
  assert.equal(validation.ok, true);

  const inserted = insertSerialized(payload, { select: false });
  assert.ok(inserted);
  assert.notEqual(inserted.userData.id, mesh.userData.id);
  assert.equal(inserted.material.userData.textures.map, TEXTURE);
  assert.equal(inserted.material.userData.textures.emissiveMap, TEXTURE);
  assert.equal(inserted.material.color.getHexString(), '4fd1c5');
});

test('character and clip payload foundations remain reusable and validated', () => {
  const characterPayload = serializeObjectForLibrary(studio.char.group);
  assert.equal(characterPayload.type, 'character');
  assert.equal(characterPayload.params.name, 'Nova');
  assert.equal(validateAssetPayload(characterPayload).ok, true);

  const inserted = insertSerialized(characterPayload, { select: false });
  assert.ok(inserted);
  assert.ok(inserted.userData.characterInstance);
  assert.notEqual(inserted.userData.id, studio.char.id);
  assert.equal(app.characters.get(inserted.userData.id)?.params.name, 'Nova');
  const second = insertSerialized(characterPayload, { select: false });
  assert.notEqual(second.userData.id, inserted.userData.id);
  assert.ok(app.characters.get(second.userData.id));

  const clipValidation = validateAssetPayload(studio.baseClip);
  assert.equal(clipValidation.ok, true);
  assert.equal(validateAssetPayload({ tracks: [], duration: 0 }).ok, false);
});

test('clearMaterialTextures removes both live maps and descriptors', async () => {
  const { clearMaterialTextures } = await import('../src/create/materials.js');
  const material = new THREE.MeshStandardMaterial();
  setMaterialTexture(material, 'map', TEXTURE);
  assert.equal(material.userData.textures.map, TEXTURE);
  clearMaterialTextures(material);
  assert.deepEqual(material.userData.textures, {});
  assert.equal(material.map, null);
});
