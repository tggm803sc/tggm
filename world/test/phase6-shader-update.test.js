/**
 * Shared shader-graph identity and live propagation.
 *
 * Objects using the same graph carry its stable id; editing the graph rebuilds
 * every matching material, and undo restores all of them at once.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { commit, registerObject } from '../src/core/state.js';
import { view } from '../src/core/scene.js';
import { makeMaterial } from '../src/create/materials.js';
import { applyWorld, initHistory, redo, serializeWorld, undo } from '../src/core/project.js';
import {
  applyShaderAsset,
  countShaderInstances,
  createShaderGraphAsset,
  ensureGraphId,
  starterGraph,
  updateShaderInstances,
} from '../src/vfx/shader-graph.js';
import { addNode, connect, makeEditorState } from '../src/vfx/graph-editor.js';

function addMesh(name) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), makeMaterial({ name: `Base ${name}` }));
  mesh.name = name;
  view.world.add(mesh);
  registerObject(mesh);
  return mesh;
}

function colorNode(graph) {
  return graph.nodes.find((node) => node.type === 'color');
}

beforeEach(() => {
  setupStudio();
});

test('one graph id is shared by every applied object and survives save/load', () => {
  const graph = starterGraph('Shared Identity');
  const asset = createShaderGraphAsset(graph).payload;
  const id = ensureGraphId(graph);
  assert.ok(id);
  const meshes = ['Identity A', 'Identity B', 'Identity C'].map(addMesh);
  meshes.forEach((mesh) => assert.equal(applyShaderAsset(mesh, asset).ok, true));

  assert.equal(countShaderInstances(id, view.world), 3);
  meshes.forEach((mesh) => assert.equal(mesh.material.userData.shaderGraph.id, id));

  const data = serializeWorld();
  applyWorld(JSON.parse(JSON.stringify(data)), { silent: true });
  assert.equal(countShaderInstances(id, view.world), 3, 'ids survive project serialization');
  ['Identity A', 'Identity B', 'Identity C'].forEach((name) => {
    assert.equal(view.world.getObjectByName(name).material.userData.shaderGraph.id, id);
  });
});

test('editing a graph rebuilds every object that uses it', () => {
  const graph = starterGraph('Live Look');
  const asset = createShaderGraphAsset(graph).payload;
  const meshes = ['Live A', 'Live B', 'Live C'].map(addMesh);
  meshes.forEach((mesh) => applyShaderAsset(mesh, asset));
  const previous = meshes.map((mesh) => mesh.material);

  const node = colorNode(graph);
  assert.ok(node, 'starter graph has a colour node');
  node.params = { ...(node.params || {}), color: '#ff0044' };

  const result = updateShaderInstances(graph, { root: view.world });
  assert.equal(result.ok, true);
  assert.equal(result.changed, 3);
  assert.equal(countShaderInstances(graph.id, view.world), 3);
  meshes.forEach((mesh, index) => {
    assert.notEqual(mesh.material, previous[index], 'each object got a rebuilt material');
    assert.equal(mesh.material.type, 'ShaderMaterial');
    assert.equal(mesh.material.userData.shaderGraph.id, graph.id);
    assert.equal(colorNode(mesh.material.userData.shaderGraph).params.color, '#ff0044');
  });
  assert.equal(previous[0].userData.shaderGraph.nodes.length, 7, 'old material was not mutated');
});

test('a structural graph edit rebuilds every applied object', () => {
  const state = makeEditorState(starterGraph('Structural Look'));
  const asset = createShaderGraphAsset(state.graph).payload;
  const meshes = ['Struct A', 'Struct B', 'Struct C'].map(addMesh);
  meshes.forEach((mesh) => applyShaderAsset(mesh, asset));
  const previous = meshes.map((mesh) => mesh.material);
  const output = state.graph.nodes.find((node) => node.type === 'output');

  const added = addNode(state, 'color', { x: 20, y: 20 });
  assert.equal(added.ok, true);
  const linked = connect(state, added.node.id, 'out', output.id, 'color');
  assert.equal(linked.ok, true, linked.message);

  const result = updateShaderInstances(state.graph, { root: view.world });
  assert.equal(result.changed, 3);
  meshes.forEach((mesh, index) => {
    assert.notEqual(mesh.material, previous[index], 'material was rebuilt');
    const graph = mesh.material.userData.shaderGraph;
    assert.equal(graph.id, state.graph.id);
    assert.equal(graph.nodes.length, 8, 'new node is in every copy');
    assert.equal(graph.edges.length, state.graph.edges.length);
    assert.ok(
      graph.edges.some((edge) => edge.from === added.node.id && edge.to === output.id && edge.toSocket === 'color'),
      'every copy has the new connection',
    );
  });
  assert.equal(previous[0].userData.shaderGraph.nodes.length, 7, 'old materials are untouched');
});

test('undo and redo move all three instances to the edited graph and back', () => {
  const graph = starterGraph('Three Object Undo');
  const asset = createShaderGraphAsset(graph).payload;
  const meshes = ['Undo A', 'Undo B', 'Undo C'].map(addMesh);
  meshes.forEach((mesh) => applyShaderAsset(mesh, asset));
  initHistory();
  commit('Apply shared shader');
  const originalColor = colorNode(graph).params.color;

  const node = colorNode(graph);
  node.params = { ...(node.params || {}), color: '#00ff88' };
  assert.equal(updateShaderInstances(graph, { root: view.world }).changed, 3);
  commit('Edit shared shader');

  assert.equal(undo().ok, true);
  ['Undo A', 'Undo B', 'Undo C'].forEach((name) => {
    const material = view.world.getObjectByName(name).material;
    assert.equal(material.type, 'ShaderMaterial');
    assert.equal(material.userData.shaderGraph.id, graph.id);
    assert.equal(colorNode(material.userData.shaderGraph).params.color, originalColor);
  });

  assert.equal(redo().ok, true);
  ['Undo A', 'Undo B', 'Undo C'].forEach((name) => {
    const material = view.world.getObjectByName(name).material;
    assert.equal(colorNode(material.userData.shaderGraph).params.color, '#00ff88');
  });
});
