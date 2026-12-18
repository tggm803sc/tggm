/**
 * Phase 6 — shader graph editor rules (node creation, typed connections,
 * deletion, params and editor-local undo/redo) against the real compiler.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addNode,
  canRedo,
  canUndo,
  connect,
  disconnect,
  makeEditorState,
  moveNode,
  portGeometry,
  redo,
  removeNode,
  setGraphOpacity,
  setParam,
  undo,
  validateState,
  wouldCycle,
} from '../src/vfx/graph-editor.js';
import { starterGraph } from '../src/vfx/shader-graph.js';

test('editor state lays out a starter graph and compiles', () => {
  const state = makeEditorState(starterGraph('Editable'));
  assert.equal(state.graph.nodes.length, 7);
  assert.ok(state.graph.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y)));
  assert.equal(validateState(state).ok, true);
  assert.equal(canUndo(state), false);
  assert.equal(canRedo(state), false);
});

test('node creation enforces one output node and unique ids', () => {
  const state = makeEditorState(starterGraph());
  const color = addNode(state, 'color', { x: 40, y: 300 });
  assert.equal(color.ok, true);
  assert.equal(color.node.id, 'color_1');
  assert.equal(color.node.params.color, '#4fd1c5');
  assert.equal(addNode(state, 'output').ok, false, 'second output is rejected');

  const second = addNode(state, 'color', { x: 260, y: 300 });
  assert.equal(second.node.id, 'color_2');
  assert.equal(canUndo(state), true);
});

test('connections enforce socket types, replace inputs and reject cycles', () => {
  const state = makeEditorState(starterGraph());
  const out = state.graph.nodes.find((node) => node.type === 'output');
  const color = addNode(state, 'color', { x: 40, y: 300 }).node;
  const mismatchNode = addNode(state, 'mix', { x: 40, y: 420 }).node;

  const mismatch = connect(state, color.id, 'out', mismatchNode.id, 't');
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.message, /Cannot connect vec3 to float/);

  const valid = connect(state, color.id, 'out', out.id, 'color');
  assert.equal(valid.ok, true);
  assert.equal(state.graph.edges.filter((edge) => edge.to === out.id && edge.toSocket === 'color').length, 1, 'input has one edge');
  assert.equal(validateState(state).ok, true);

  const mix1 = addNode(state, 'mix', { x: 20, y: 360 }).node;
  const mix2 = addNode(state, 'mix', { x: 240, y: 360 }).node;
  assert.equal(connect(state, mix1.id, 'out', mix2.id, 'a').ok, true);
  assert.equal(wouldCycle(state.graph, mix2.id, mix1.id), true);
  const cyclic = connect(state, mix2.id, 'out', mix1.id, 'a');
  assert.equal(cyclic.ok, false);
  assert.match(cyclic.message, /cycle/i);
});

test('deletion, disconnects, params and editor undo/redo', () => {
  const state = makeEditorState(starterGraph());
  const base = state.graph.nodes.find((node) => node.type === 'color');
  const output = state.graph.nodes.find((node) => node.type === 'output');

  assert.equal(removeNode(state, output.id).ok, false, 'output cannot be deleted');
  assert.equal(setParam(state, base.id, 'color', '#ff0000').ok, true);
  assert.equal(setParam(state, base.id, 'color', '#ff0000').ok, false, 'no-op edits are not recorded');
  assert.equal(setGraphOpacity(state, 0.4).ok, true);
  assert.equal(state.graph.opacity, 0.4);

  assert.equal(disconnect(state, output.id, 'alpha').ok, true);
  assert.equal(validateState(state).ok, true, 'alpha is optional');

  const before = JSON.parse(JSON.stringify(state.graph));
  const removed = removeNode(state, base.id);
  assert.equal(removed.ok, true);
  assert.equal(state.graph.edges.some((edge) => edge.from === base.id), false, 'edges are removed with the node');
  assert.equal(state.graph.nodes.some((node) => node.id === base.id), false);

  assert.equal(undo(state), true);
  assert.deepEqual(state.graph, before, 'undo restores nodes and edges');
  assert.equal(redo(state), true);
  assert.equal(state.graph.nodes.some((node) => node.id === base.id), false, 'redo removes it again');

  const y = state.graph.nodes[0].y;
  const historyDepth = state.undo.length;
  assert.equal(moveNode(state, state.graph.nodes[0].id, 60, y + 40), true);
  assert.equal(state.undo.length, historyDepth, 'pointer moves do not push history');
  assert.equal(state.graph.nodes[0].y, y + 40);
});

test('port geometry matches the rendered row layout', () => {
  const state = makeEditorState(starterGraph());
  const tint = state.graph.nodes.find((node) => node.type === 'tint');
  const ports = portGeometry(tint);
  assert.equal(ports.inputs.length, 2);
  assert.equal(ports.outputs.length, 1);
  assert.equal(ports.inputs[1].y - ports.inputs[0].y, 21);
  assert.ok(ports.outputs[0].y > ports.inputs[1].y);
  assert.equal(ports.outputs[0].x, tint.x + 178);
});
