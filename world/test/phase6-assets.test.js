/**
 * Phase 6 — reusable material, shader, effect and light-rig assets, plus the
 * orbit input locks that keep tool gestures from freezing the viewport.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { orbitLocked, releaseOrbitLocks, setOrbitLock, view } from '../src/core/scene.js';
import { makeMaterial } from '../src/create/materials.js';
import {
  applyMaterialAsset,
  createMaterialAsset,
  materialFromAsset,
  proceduralMaterial,
  validateMaterialDescriptor,
} from '../src/create/material-assets.js';
import {
  applyShaderAsset,
  buildShaderMaterial,
  compileShaderGraph,
  createShaderGraphAsset,
  shaderFromAsset,
  starterGraph,
  validateShaderGraph,
} from '../src/vfx/shader-graph.js';
import {
  applyLightRig,
  createEffectAsset,
  createLightRigAsset,
  effectFromAsset,
  validateLightRig,
} from '../src/vfx/effect-assets.js';
import { addLight } from '../src/create/lights.js';
import { setTerrainSculptActive } from '../src/create/terrain.js';
import { director, stopFilm } from '../src/film/director.js';
import { createVfx } from '../src/vfx/particles.js';

beforeEach(() => {
  setupStudio();
});

test('orbit locks are independent and always release', () => {
  view.controls = { target: new THREE.Vector3(), enabled: true };
  setOrbitLock('film', true);
  assert.equal(view.controls.enabled, false);
  assert.equal(orbitLocked(), true, 'a held lock reports locked');

  setOrbitLock('terrain', true);
  setOrbitLock('film', false);
  assert.equal(view.controls.enabled, false, 'a second lock keeps orbit off');

  setOrbitLock('terrain', false);
  assert.equal(view.controls.enabled, true, 'orbit returns when the last lock releases');
  assert.equal(orbitLocked(), false);

  // A cancelled playback that skips restore must still release the lock.
  setOrbitLock('film', true);
  releaseOrbitLocks();
  assert.equal(view.controls.enabled, true);

  // Switching/disarming a tool releases only that tool's lock.
  setOrbitLock('terrain', true);
  assert.equal(view.controls.enabled, false);
  setTerrainSculptActive(false);
  assert.equal(view.controls.enabled, true, 'disarming terrain releases its lock');
});

test('cancelled film playback restores orbit and pointer input', () => {
  view.controls = { target: new THREE.Vector3(), enabled: true };
  director.active = true;
  director.playing = true;
  director.resolve = null;
  view.enabled = false;
  setOrbitLock('film', true);
  assert.equal(view.controls.enabled, false);

  stopFilm({ restore: false });
  assert.equal(director.active, false);
  assert.equal(view.controls.enabled, true, 'orbit is usable after a cancelled take');
  assert.equal(view.enabled, true, 'viewport pointer input is restored too');
});

test('material assets validate, rebuild and apply to nested meshes', () => {
  assert.equal(validateMaterialDescriptor({ kind: 'standard', roughness: 2 }).ok, false);
  assert.equal(validateMaterialDescriptor({ kind: 'standard', textures: { glow: 'data:image/png;base64,AA' } }).ok, false);

  const a = proceduralMaterial({ style: 'rust', seed: 42 });
  const b = proceduralMaterial({ style: 'rust', seed: 42 });
  const c = proceduralMaterial({ style: 'rust', seed: 43 });
  assert.deepEqual(a, b, 'procedural output is deterministic per seed');
  assert.notEqual(`${a.color}${a.roughness}`, `${c.color}${c.roughness}`, 'different seeds change the result');
  assert.deepEqual(a.procedural, { style: 'rust', seed: 42 });

  const source = makeMaterial({ ...a, name: 'Rust 42', textures: { map: 'data:image/png;base64,AAAA' } });
  source.userData.procedural = { ...a.procedural };
  const asset = createMaterialAsset({ material: source });
  assert.equal(asset.ok, true);
  assert.equal(asset.payload.material.procedural.style, 'rust');
  assert.equal(asset.payload.material.textures.map, 'data:image/png;base64,AAAA');

  const rebuilt = materialFromAsset(asset.payload);
  assert.ok(rebuilt);
  assert.equal(rebuilt.name, asset.payload.name);
  assert.ok(Math.abs(rebuilt.roughness - a.roughness) < 1e-6);
  assert.equal(rebuilt.userData.textures.map, 'data:image/png;base64,AAAA');

  const group = new THREE.Group();
  const first = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  const nested = new THREE.Group();
  const second = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  nested.add(second);
  group.add(first, nested);

  const applied = applyMaterialAsset(group, asset.payload);
  assert.equal(applied.ok, true);
  assert.equal(applied.changed, 2);
  assert.equal(first.material.userData.asset.name, asset.payload.name);
  assert.notEqual(first.material, second.material, 'each mesh owns its material instance');
});

test('shader graphs validate, reject cycles and compile to GLSL', () => {
  const graph = starterGraph('Test Pulse');
  const check = validateShaderGraph(graph);
  assert.equal(check.ok, true, check.errors.join('; '));

  const compiled = compileShaderGraph(graph);
  assert.equal(compiled.ok, true);
  assert.match(compiled.fragmentShader, /gl_FragColor/);
  assert.match(compiled.fragmentShader, /tggNoise/);
  assert.match(compiled.fragmentShader, /uniform float uTime/);
  // GLSL rejects int literals in float/vec arithmetic, so numerics must be floats.
  assert.match(compiled.fragmentShader, /tggNoise\(\(n_uv\) \* \d+\.\d+\)/);
  assert.doesNotMatch(compiled.fragmentShader, /\*\s\d+\s*\)/);

  const material = buildShaderMaterial(graph);
  assert.ok(material.isShaderMaterial);
  assert.ok(material.userData.shaderGraph);
  assert.equal(material.uniforms.uTime.value, 0);

  const noOutput = { nodes: [{ id: 'a', type: 'color', params: {} }], edges: [] };
  assert.equal(validateShaderGraph(noOutput).ok, false, 'graph without an output is rejected');

  const cyclic = {
    nodes: [
      { id: 'out', type: 'output', params: {} },
      { id: 'm1', type: 'mix', params: {} },
      { id: 'm2', type: 'mix', params: {} },
    ],
    edges: [
      { from: 'm1', to: 'm2', toSocket: 'a' },
      { from: 'm2', to: 'm1', toSocket: 'a' },
      { from: 'm1', to: 'out', toSocket: 'color' },
    ],
  };
  const cycleCheck = validateShaderGraph(cyclic);
  assert.equal(cycleCheck.ok, false);
  assert.ok(cycleCheck.errors.some((error) => /cycle/i.test(error)), 'cycle is reported');

  const asset = createShaderGraphAsset(graph, { name: 'Pulse Asset' });
  assert.equal(asset.ok, true);
  const rebuilt = shaderFromAsset(asset.payload);
  assert.ok(rebuilt.isShaderMaterial);

  const group = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  group.add(mesh);
  const applied = applyShaderAsset(group, asset.payload);
  assert.equal(applied.ok, true);
  assert.equal(applied.changed, 1);
  assert.equal(mesh.material.userData.shaderGraph.name, 'Test Pulse');
});

test('effect and light-rig assets round-trip into a scene', () => {
  const fx = createVfx('sparks', { colorA: '#ff3300' });
  fx.position.set(2, 0, -1);
  const asset = createEffectAsset(fx, { name: 'Sparks Red' });
  assert.equal(asset.ok, true);
  assert.equal(asset.payload.preset, 'sparks');
  assert.equal(asset.payload.params.colorA, '#ff3300');

  const rebuilt = effectFromAsset(asset.payload);
  assert.ok(rebuilt.isPoints);
  assert.equal(rebuilt.name, 'Sparks Red');
  assert.ok(Math.abs(rebuilt.position.x - 2) < 1e-6);

  const key = addLight('spot', { name: 'Rig Key' });
  key.intensity = 42;
  const rig = createLightRigAsset([key], { name: 'Key Rig' });
  assert.equal(rig.ok, true);
  assert.equal(validateLightRig(rig.payload).ok, true);

  const applied = applyLightRig(rig.payload);
  assert.equal(applied.ok, true);
  assert.equal(applied.lights.length, 1);
  assert.equal(applied.lights[0].isSpotLight, true);
  assert.ok(Math.abs(applied.lights[0].intensity - 42) < 1e-6);
  assert.ok(view.world.children.includes(applied.lights[0]));

  assert.equal(validateLightRig({ format: 'tgg-light-rig', lights: [{ type: 'nope' }] }).ok, false);
});
