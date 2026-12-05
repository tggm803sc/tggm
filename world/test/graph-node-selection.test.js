/**
 * W2-10 palette search, W2-11 graph node multi-select and W2-12 graph copy/paste.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GRAPH_NODE_TYPES,
  addNode,
  clearSelection,
  copyNodes,
  isNodeSelected,
  makeEditorState,
  pasteNodes,
  removeNode,
  removeNodes,
  searchNodeTypes,
  selectNode,
  undo,
  validateState,
} from '../src/vfx/graph-editor.js';
import { starterGraph } from '../src/vfx/shader-graph.js';

const typeIds = (types) => types.map((type) => type.id).sort();

test('palette search matches labels, sockets, types and aliases', () => {
  assert.equal(searchNodeTypes(GRAPH_NODE_TYPES, '').length, GRAPH_NODE_TYPES.length, 'an empty query keeps the palette');
  assert.equal(searchNodeTypes(GRAPH_NODE_TYPES, '   ').length, GRAPH_NODE_TYPES.length);

  assert.deepEqual(typeIds(searchNodeTypes(GRAPH_NODE_TYPES, 'vec3')), ['color', 'mix', 'normal', 'subgraph', 'texture', 'tint']);
  assert.deepEqual(typeIds(searchNodeTypes(GRAPH_NODE_TYPES, 'NOIS')), ['noise'], 'matching is case-insensitive');
  assert.deepEqual(typeIds(searchNodeTypes(GRAPH_NODE_TYPES, 'MULT')), ['multiply', 'tint'], 'aliases match too');
  assert.deepEqual(typeIds(searchNodeTypes(GRAPH_NODE_TYPES, 'perlin')), ['noise'], 'aliases find nodes by intent');
  assert.deepEqual(typeIds(searchNodeTypes(GRAPH_NODE_TYPES, 'rim')), ['fresnel']);
  assert.deepEqual(typeIds(searchNodeTypes(GRAPH_NODE_TYPES, 'nested')), ['subgraph']);
  assert.deepEqual(typeIds(searchNodeTypes(GRAPH_NODE_TYPES, 'float noise')), ['noise'], 'all terms must match');

  const extras = [...GRAPH_NODE_TYPES, { id: 'input', label: 'Input', inputs: {}, outputs: { out: 'float' } }];
  assert.deepEqual(typeIds(searchNodeTypes(extras, 'socket')), ['input'], 'search covers the subgraph-only palette');
  assert.deepEqual(searchNodeTypes(GRAPH_NODE_TYPES, 'no-such-node'), []);
});

test('selection replaces, toggles and clears, while edits keep it coherent', () => {
  const state = makeEditorState(starterGraph());
  assert.deepEqual(state.selection, [], 'a fresh editor starts with nothing selected');

  selectNode(state, 'noise');
  assert.deepEqual(state.selection, ['noise']);
  assert.equal(isNodeSelected(state, 'noise'), true);

  selectNode(state, 'base');
  assert.deepEqual(state.selection, ['base'], 'a plain click replaces the selection');

  selectNode(state, 'noise', { additive: true });
  assert.deepEqual(state.selection, ['base', 'noise']);
  selectNode(state, 'base', { additive: true });
  assert.deepEqual(state.selection, ['noise'], 'additive click toggles a node back out');

  selectNode(state, 'missing');
  assert.deepEqual(state.selection, [], 'a stale id clears the selection');
  selectNode(state, 'uv');
  clearSelection(state);
  assert.deepEqual(state.selection, []);

  const added = addNode(state, 'color');
  assert.deepEqual(state.selection, [added.node.id], 'a new node becomes the selection');
  undo(state);
  assert.deepEqual(state.selection, [], 'undo does not leave a selection on an id that just vanished');
});

test('deleting a multi-node selection removes nodes and their edges in one edit', () => {
  const state = makeEditorState(starterGraph());
  selectNode(state, 'noise');
  selectNode(state, 'base', { additive: true });
  const before = state.graph.nodes.length;
  const history = state.undo.length;

  const result = removeNodes(state, state.selection);
  assert.equal(result.ok, true);
  assert.deepEqual(result.removed.sort(), ['base', 'noise']);
  assert.equal(state.graph.nodes.length, before - 2);
  assert.equal(state.graph.edges.some((edge) => edge.from === 'base' || edge.from === 'noise'), false);
  assert.deepEqual(state.selection, [], 'removed nodes leave the selection');
  assert.equal(state.undo.length, history + 1, 'the whole group is one undo step');
  assert.equal(validateState(state).ok, true, 'the remaining graph still compiles');

  undo(state);
  assert.equal(state.graph.nodes.length, before, 'one undo restores the whole group');

  const refused = removeNodes(state, ['out', 'uv']);
  assert.equal(refused.ok, false);
  assert.match(refused.message, /Output node is required/);
  assert.equal(state.graph.nodes.length, before, 'a refused delete removes nothing');
  assert.equal(removeNode(state, 'out').ok, false);

  selectNode(state, 'uv');
  assert.equal(removeNode(state, 'uv').ok, true);
  assert.deepEqual(state.selection, [], 'a single delete also prunes the selection');
});

test('copied nodes paste with fresh ids, remapped internal edges and an offset', () => {
  const state = makeEditorState(starterGraph());
  const tint = state.graph.nodes.find((node) => node.id === 'tint');
  const clip = copyNodes(state.graph, ['noise', 'tint', 'base']);
  assert.equal(clip.nodes.length, 3);
  assert.equal(clip.edges.length, 2, 'only edges inside the selection are copied');
  assert.equal(copyNodes(state.graph, []), null, 'an empty selection copies nothing');

  const pasted = pasteNodes(state, clip, { dx: 40, dy: 20 });
  assert.equal(pasted.ok, true);
  assert.equal(pasted.nodes.length, 3);
  assert.deepEqual(state.selection, pasted.nodes.map((node) => node.id), 'the paste becomes the selection');

  const ids = state.graph.nodes.map((node) => node.id);
  assert.equal(new Set(ids).size, ids.length, 'pasted ids stay unique');
  const pastedTint = pasted.nodes.find((node) => node.type === 'tint');
  assert.notEqual(pastedTint.id, 'tint');
  assert.equal(pastedTint.x, tint.x + 40);
  assert.equal(pastedTint.y, tint.y + 20);

  const pastedNoise = pasted.nodes.find((node) => node.type === 'noise');
  const amountEdge = state.graph.edges.find((edge) => edge.to === pastedTint.id && edge.toSocket === 'amount');
  assert.equal(amountEdge.from, pastedNoise.id, 'internal edges follow the new ids');
  assert.equal(validateState(state).ok, true);

  const count = state.graph.nodes.length;
  const second = pasteNodes(state, clip, { dx: 80, dy: 40 });
  assert.equal(second.ok, true);
  assert.equal(state.graph.nodes.length, count + 3);
  const allIds = state.graph.nodes.map((node) => node.id);
  assert.equal(new Set(allIds).size, allIds.length, 'pasting twice never collides');

  undo(state);
  assert.equal(state.graph.nodes.length, count, 'a paste is one undo step');
});

test('paste refuses output duplication and keeps input nodes inside subgraphs', () => {
  const state = makeEditorState(starterGraph());
  const outputOnly = copyNodes(state.graph, ['out']);
  assert.equal(outputOnly.nodes.length, 1);
  assert.equal(pasteNodes(state, outputOnly).ok, false, 'the Output node is never duplicated');

  const withBase = copyNodes(state.graph, ['out', 'base']);
  const pastedBase = pasteNodes(state, withBase);
  assert.equal(pastedBase.ok, true);
  assert.deepEqual(pastedBase.nodes.map((node) => node.type), ['color'], 'output is dropped, the rest pastes');

  const inner = {
    name: 'Inner',
    nodes: [
      { id: 'in_a', type: 'input', params: { name: 'color', type: 'vec3' } },
      { id: 'out', type: 'output', params: {} },
    ],
    edges: [{ from: 'in_a', to: 'out', toSocket: 'color' }],
  };
  const inputClip = copyNodes(inner, ['in_a']);
  assert.equal(pasteNodes(state, inputClip).ok, false, 'input nodes cannot paste into a parent graph');

  const inside = pasteNodes(state, inputClip, { allowInputs: true });
  assert.equal(inside.ok, true);
  assert.equal(inside.nodes[0].type, 'input');
  assert.equal(inside.nodes[0].params.name, 'color');

  assert.equal(pasteNodes(state, null).ok, false);
  assert.equal(pasteNodes(state, { format: 'other', nodes: [] }).ok, false);
  assert.equal(pasteNodes(state, { format: 'tgg-shader-graph-nodes', nodes: [] }).ok, false);
});
