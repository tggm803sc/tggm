import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { pbrMaterial, pbrPresets, PBR_PRESET_NAMES, validatePresets } from '../src/world/reality/pbr-materials.js';
test('every PBR preset has valid roughness and metalness', () => {
  const problems = validatePresets();
  assert.equal(problems.length, 0, `invalid presets: ${problems.join(', ')}`);
});

test('pbrMaterial returns a MeshStandardMaterial', () => {
  const mat = pbrMaterial('concrete');
  assert.ok(mat instanceof THREE.MeshStandardMaterial);
  assert.equal(mat.envMapIntensity, 1);
});

test('pbrMaterial applies roughness and metalness from preset', () => {
  const mat = pbrMaterial('chrome');
  assert.equal(mat.metalness, 1.0);
  assert.equal(mat.roughness, 0.1);
});

test('pbrMaterial throws on unknown preset', () => {
  assert.throws(() => pbrMaterial('not-a-preset'), /Unknown PBR preset/);
});

test('pbrMaterial merges runtime overrides', () => {
  const mat = pbrMaterial('concrete', { color: 0xff0000, roughness: 0.2 });
  assert.equal(mat.color.getHex(), new THREE.Color(0xff0000).getHex());
  assert.equal(mat.roughness, 0.2);
});

test('glass preset is transparent', () => {
  const mat = pbrMaterial('glass');
  assert.equal(mat.transparent, true);
  assert.equal(mat.opacity, 0.42);
});

test('PBR_PRESET_NAMES lists every preset', () => {
  assert.equal(PBR_PRESET_NAMES.length, Object.keys(pbrPresets).length);
  assert.ok(PBR_PRESET_NAMES.includes('concrete'));
  assert.ok(PBR_PRESET_NAMES.includes('chrome'));
  assert.ok(PBR_PRESET_NAMES.includes('glass'));
});
