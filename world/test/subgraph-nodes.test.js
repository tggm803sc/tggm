/**
 * W2-08 subgraph node type and W2-09 subgraph flatten/compile pass.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SHADER_GRAPH_FORMAT,
  SHADER_GRAPH_VERSION,
  compileShaderGraph,
  nodeDefinition,
  starterGraph,
  subgraphDefaults,
  syncSubgraphPorts,
  validateShaderGraph,
} from '../src/vfx/shader-graph.js';
import {
  addNode,
  canUndo,
  connect,
  makeEditorState,
  popGraphScope,
  portGeometry,
  pushGraphScope,
  undo,
} from '../src/vfx/graph-editor.js';

function outerGraph() {
  return {
    format: SHADER_GRAPH_FORMAT,
    version: SHADER_GRAPH_VERSION,
    name: 'Outer',
    nodes: [
      { id: 'uv', type: 'uv', params: {} },
      { id: 'noise', type: 'noise', params: { scale: 8 } },
      { id: 'sub', type: 'subgraph', params: subgraphDefaults('Tint'), x: 300, y: 20 },
      { id: 'out', type: 'output', params: {} },
    ],
    edges: [
      { from: 'uv', to: 'noise', toSocket: 'uv' },
      { from: 'noise', to: 'sub', toSocket: 'amount' },
      { from: 'sub', to: 'out', toSocket: 'color' },
    ],
  };
}

const subNode = (graph) => graph.nodes.find((node) => node.type === 'subgraph');

test('subgraph nodes expose declared sockets and inline their inner graph', () => {
  const graph = outerGraph();
  const sub = subNode(graph);
  const def = nodeDefinition('subgraph', sub);
  assert.deepEqual(def.inputs, { color: 'vec3', amount: 'float' });
  assert.equal(def.outputs.out, 'vec3');

  const check = validateShaderGraph(graph);
  assert.equal(check.ok, true, check.errors.join(' '));

  const compiled = compileShaderGraph(graph);
  assert.equal(compiled.ok, true, compiled.errors?.join(' '));
  assert.match(compiled.fragmentShader, /vec3 n_sub_tint = \(vec3\(1\.0\) \* n_noise\);/);
  assert.doesNotMatch(compiled.fragmentShader, /n_sub_in_/, 'input nodes do not emit declarations');
  assert.equal((compiled.fragmentShader.match(/gl_FragColor/g) || []).length, 1);
});

test('subgraph validation names undeclared, duplicated and mistyped sockets', () => {
  const undeclared = outerGraph();
  subNode(undeclared).params.graph.nodes.push({ id: 'in_extra', type: 'input', params: { name: 'extra', type: 'vec2' } });
  const extra = validateShaderGraph(undeclared);
  assert.equal(extra.ok, false);
  assert.match(extra.errors.join(' '), /input node “extra” is not declared/);

  const duplicate = outerGraph();
  subNode(duplicate).params.inputs.push({ name: 'color', type: 'vec3' });
  assert.match(validateShaderGraph(duplicate).errors.join(' '), /repeats the input “color”/);

  const mistyped = outerGraph();
  subNode(mistyped).params.inputs.push({ name: 'glow', type: 'int' });
  const wrongType = validateShaderGraph(mistyped);
  assert.equal(wrongType.ok, false);
  assert.match(wrongType.errors.join(' '), /needs a GLSL type/);

  const dangling = outerGraph();
  subNode(dangling).params.inputs.push({ name: 'glow', type: 'float' });
  assert.match(validateShaderGraph(dangling).errors.join(' '), /socket “glow” has no input node inside/);

  const floatOut = outerGraph();
  subNode(floatOut).params.outputType = 'float';
  assert.match(validateShaderGraph(floatOut).errors.join(' '), /Output\.alpha is not connected/);

  const topLevelInput = { ...starterGraph(), nodes: [...starterGraph().nodes, { id: 'stray', type: 'input', params: { name: 'x', type: 'float' } }] };
  assert.match(validateShaderGraph(topLevelInput).errors.join(' '), /only belong inside a subgraph/);
});

test('nested subgraphs flatten recursively with prefixed names', () => {
  const middle = {
    format: SHADER_GRAPH_FORMAT,
    version: SHADER_GRAPH_VERSION,
    name: 'Middle',
    nodes: [
      { id: 'in_a', type: 'input', params: { name: 'color', type: 'vec3' } },
      { id: 'nest', type: 'subgraph', params: subgraphDefaults('Inner') },
      { id: 'out', type: 'output', params: {} },
    ],
    edges: [
      { from: 'in_a', to: 'nest', toSocket: 'color' },
      { from: 'nest', to: 'out', toSocket: 'color' },
    ],
  };
  const graph = {
    format: SHADER_GRAPH_FORMAT,
    version: SHADER_GRAPH_VERSION,
    name: 'Nested',
    nodes: [
      {
        id: 'mid',
        type: 'subgraph',
        params: { name: 'Middle', inputs: [{ name: 'color', type: 'vec3' }], outputType: 'vec3', graph: middle },
      },
      { id: 'out', type: 'output', params: {} },
    ],
    edges: [{ from: 'mid', to: 'out', toSocket: 'color' }],
  };
  const check = validateShaderGraph(graph);
  assert.equal(check.ok, true, check.errors.join(' '));
  const compiled = compileShaderGraph(graph);
  assert.equal(compiled.ok, true, compiled.errors?.join(' '));
  assert.match(compiled.fragmentShader, /vec3 n_mid_nest_tint =/);

  const broken = JSON.parse(JSON.stringify(middle));
  broken.nodes.find((node) => node.id === 'nest').params.inputs = [{ name: 'color', type: 'float' }];
  const mismatch = { ...graph, nodes: [{ ...graph.nodes[0], params: { ...graph.nodes[0].params, graph: broken } }, graph.nodes[1]] };
  assert.match(validateShaderGraph(mismatch).errors.join(' '), /is vec2|is float on the node but vec3 inside/);
});

test('editor node creation uses live subgraph sockets', () => {
  const state = makeEditorState({ nodes: [{ id: 'out', type: 'output', params: {}, x: 520, y: 20 }], edges: [] });
  const added = addNode(state, 'subgraph', { x: 40, y: 40 });
  assert.equal(added.ok, true);
  assert.equal(added.node.params.outputType, 'vec3');
  assert.deepEqual(Object.keys(nodeDefinition('subgraph', added.node).inputs), ['color', 'amount']);

  const ports = portGeometry(added.node);
  assert.equal(ports.inputs.length, 2);
  assert.equal(ports.outputs.length, 1);
  assert.equal(ports.outputs[0].x, added.node.x + 178);

  const uv = addNode(state, 'uv', { x: 0, y: 0 }).node;
  const mismatch = connect(state, uv.id, 'out', added.node.id, 'color');
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.message, /Cannot connect vec2 to vec3/);

  const first = addNode(state, 'input').node;
  const second = addNode(state, 'input').node;
  assert.equal(first.params.name, 'value');
  assert.equal(second.params.name, 'value_2', 'input socket names stay unique');

  added.node.params.graph.nodes.push({ id: 'in_glow', type: 'input', params: { name: 'glow', type: 'float' } });
  syncSubgraphPorts(added.node);
  assert.deepEqual(added.node.params.inputs.map((port) => port.name), ['color', 'amount', 'glow']);
});

test('subgraph editing keeps its undo history out of the parent graph', () => {
  const state = makeEditorState(outerGraph());
  const parent = state.graph;
  addNode(state, 'uv', { x: 10, y: 10 });
  const sub = subNode(parent);
  const parentHistory = state.undo.length;
  const parentNodes = parent.nodes.length;
  const innerBefore = sub.params.graph.nodes.length;

  const frame = pushGraphScope(state, sub.params.graph);
  frame.node = sub;
  assert.equal(canUndo(state), false, 'the inner graph starts with a fresh history');
  addNode(state, 'uv', { x: 20, y: 20 });
  assert.equal(canUndo(state), true);
  undo(state);
  assert.equal(state.undo.length, 0, 'undo only pops the inner history');
  assert.equal(state.graph.nodes.length, innerBefore, 'undo restores the inner graph it snapshotted');
  assert.equal(parent.nodes.length, parentNodes, 'the parent graph node list is untouched');

  addNode(state, 'uv', { x: 30, y: 30 });
  const inner = state.graph;
  const innerNodes = inner.nodes.length;
  popGraphScope(state, frame, { nodeId: sub.id, inner });

  assert.equal(state.graph, parent, 'the parent graph is back');
  assert.equal(parent.nodes.length, parentNodes, 'the parent node list is untouched');
  assert.equal(state.undo.length, parentHistory, 'the parent history is restored');
  frame.undo.forEach((saved) => {
    const savedSub = saved.nodes.find((node) => node.id === sub.id);
    assert.equal(savedSub.params.graph.nodes.length, innerNodes, 'saved parent states keep the subgraph edit');
    assert.notEqual(savedSub.params.graph, inner, 'history entries hold copies, not the live graph');
  });

  undo(state);
  assert.equal(
    state.graph.nodes.find((node) => node.id === sub.id).params.graph.nodes.length,
    innerNodes,
    'undoing a parent action does not revert subgraph work',
  );
});
