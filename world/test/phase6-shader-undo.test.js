/**
 * Shader-graph apply/undo fidelity.
 *
 * Applying a graph replaces a material. Undo rebuilds the world from serialized
 * project data, so the material descriptor must carry everything the previous
 * material had — including textures, procedural metadata and other shader
 * graphs — or the restore is lossy.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { commit, registerObject, setSelection } from '../src/core/state.js';
import { view } from '../src/core/scene.js';
import { describeMaterial, makeMaterial } from '../src/create/materials.js';
import {
  applyShaderAsset,
  buildShaderMaterial,
  createShaderGraphAsset,
  starterGraph,
} from '../src/vfx/shader-graph.js';
import { applyWorld, initHistory, redo, serializeWorld, undo } from '../src/core/project.js';

const MAP = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function addMesh(name, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  mesh.name = name;
  view.world.add(mesh);
  registerObject(mesh);
  return mesh;
}

beforeEach(() => {
  setupStudio();
});

test('a PBR descriptor round-trips without losing metadata', () => {
  const material = makeMaterial({
    name: 'Warehouse Lacquer',
    color: '#ff8800',
    roughness: 0.23,
    metalness: 0.77,
    emissive: '#112233',
    emissiveIntensity: 1.8,
    transparent: true,
    opacity: 0.64,
    depthWrite: true,
    flatShading: true,
    wireframe: true,
    vertexColors: true,
    side: 'double',
    preset: 'gold',
  });
  material.userData.textures = { map: MAP };
  material.userData.procedural = { style: 'rust', seed: 42 };
  material.userData.asset = { format: 'tgg-material', version: 1, name: 'Rust Asset' };

  const descriptor = describeMaterial(material);
  const restored = makeMaterial(descriptor);
  assert.deepEqual(describeMaterial(restored), descriptor);
  assert.deepEqual(restored.userData.textures, { map: MAP });
  assert.deepEqual(restored.userData.procedural, { style: 'rust', seed: 42 });
  assert.equal(restored.depthWrite, true);
});

test('undoing a shader apply restores the exact previous PBR material', () => {
  const original = makeMaterial({
    name: 'Brushed Copper',
    color: '#b87333',
    roughness: 0.31,
    metalness: 0.92,
    emissive: '#2a1508',
    emissiveIntensity: 1.4,
    transparent: true,
    opacity: 0.72,
    depthWrite: true,
    flatShading: true,
    wireframe: false,
    side: 'double',
    preset: 'copper',
  });
  original.userData.textures = { map: MAP };
  original.userData.procedural = { style: 'rust', seed: 7 };
  const mesh = addMesh('Undo Prop', original);
  initHistory();
  const before = describeMaterial(mesh.material);

  setSelection([mesh]);
  const applied = applyShaderAsset(mesh, createShaderGraphAsset(starterGraph('Overlay')).payload);
  assert.equal(applied.ok, true);
  assert.equal(mesh.material.isShaderMaterial, true);
  commit('Apply shader graph');

  assert.equal(undo().ok, true);
  const restored = view.world.getObjectByName('Undo Prop');
  assert.ok(restored);
  assert.equal(restored.material.type, 'MeshStandardMaterial');
  assert.deepEqual(describeMaterial(restored.material), before, 'descriptor is byte-for-byte identical');
  assert.deepEqual(restored.material.userData.textures, { map: MAP });
  assert.deepEqual(restored.material.userData.procedural, { style: 'rust', seed: 7 });
  assert.equal(restored.material.depthWrite, true);
});

test('undo restores a previous shader graph and redo restores the new one', () => {
  const first = buildShaderMaterial(starterGraph('First Graph'));
  first.depthWrite = true;
  const mesh = addMesh('Graph Prop', first);
  initHistory();
  const beforeGraph = JSON.parse(JSON.stringify(mesh.material.userData.shaderGraph));

  setSelection([mesh]);
  applyShaderAsset(mesh, createShaderGraphAsset(starterGraph('Second Graph')).payload);
  commit('Apply second shader');
  assert.equal(mesh.material.userData.shaderGraph.name, 'Second Graph');

  assert.equal(undo().ok, true);
  let restored = view.world.getObjectByName('Graph Prop');
  assert.equal(restored.material.type, 'ShaderMaterial');
  assert.equal(restored.material.depthWrite, true, 'material flags survive too');
  assert.deepEqual(restored.material.userData.shaderGraph, beforeGraph, 'previous graph survives undo');

  assert.equal(redo().ok, true);
  restored = view.world.getObjectByName('Graph Prop');
  assert.equal(restored.material.type, 'ShaderMaterial');
  assert.equal(restored.material.userData.shaderGraph.name, 'Second Graph');
});

test('saved projects keep applied graphs on every object', () => {
  const graphAsset = createShaderGraphAsset(starterGraph('Shared Look')).payload;
  const meshes = ['A', 'B', 'C'].map((suffix) => addMesh(`Shared ${suffix}`, makeMaterial({ name: `Base ${suffix}` })));
  meshes.forEach((mesh) => {
    setSelection([mesh]);
    assert.equal(applyShaderAsset(mesh, graphAsset).ok, true);
  });
  commit('Apply shared shader');
  const data = serializeWorld();
  applyWorld(JSON.parse(JSON.stringify(data)), { silent: true });

  ['A', 'B', 'C'].forEach((suffix) => {
    const restored = view.world.getObjectByName(`Shared ${suffix}`);
    assert.ok(restored, `${suffix} restored`);
    assert.equal(restored.material.type, 'ShaderMaterial');
    assert.equal(restored.material.userData.shaderGraph.name, 'Shared Look');
    assert.equal(restored.material.userData.shaderGraph.nodes.length, 7);
  });
});

test('a missing or invalid shader graph falls back instead of breaking the load', () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    applyWorld(
      {
        format: 'tgg-creative-universe',
        name: 'Broken Shader Project',
        objects: [
          {
            id: 'broken1',
            type: 'mesh',
            name: 'Broken Prop',
            geometry: { kind: 'box', params: {} },
            material: { kind: 'shader-graph', name: 'Broken', graph: { nodes: [], edges: [] } },
          },
        ],
      },
      { silent: true },
    );
  } finally {
    console.warn = originalWarn;
  }
  const broken = view.world.getObjectByName('Broken Prop');
  assert.ok(broken, 'the object still loads');
  assert.equal(broken.material.type, 'MeshStandardMaterial');
  assert.ok(warnings.some((line) => /Shader graph could not be rebuilt/.test(line)));
});
