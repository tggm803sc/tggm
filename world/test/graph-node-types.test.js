/**
 * W2-13 comment/group nodes and W2-14…W2-18 node types (texture, constant,
 * time, normal, fresnel) against the real compiler.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SHADER_GRAPH_FORMAT,
  SHADER_GRAPH_VERSION,
  buildShaderMaterial,
  compileShaderGraph,
  nodeDefinition,
  starterGraph,
  validateShaderGraph,
} from '../src/vfx/shader-graph.js';
import {
  GRAPH_NODE_TYPES,
  addNode,
  connect,
  copyNodes,
  groupNodes,
  makeEditorState,
  pasteNodes,
  removeNodes,
  searchNodeTypes,
  selectNode,
  validateState,
} from '../src/vfx/graph-editor.js';

const graphOf = (nodes, edges = []) => ({
  format: SHADER_GRAPH_FORMAT,
  version: SHADER_GRAPH_VERSION,
  name: 'Node types',
  nodes,
  edges,
});

const output = { id: 'out', type: 'output', params: {} };

test('constant nodes broadcast their value to the declared socket type', () => {
  const graph = graphOf(
    [
      { id: 'k', type: 'constant', params: { value: 0.5, type: 'vec3' } },
      output,
    ],
    [{ from: 'k', to: 'out', toSocket: 'color' }],
  );
  assert.equal(validateShaderGraph(graph).ok, true);
  assert.equal(nodeDefinition('constant', graph.nodes[0]).outputs.out, 'vec3');
  const compiled = compileShaderGraph(graph);
  assert.equal(compiled.ok, true, compiled.errors?.join(' '));
  assert.match(compiled.fragmentShader, /vec3 n_k = vec3\(0\.500000\);/);

  const floats = graphOf(
    [
      { id: 'base', type: 'color', params: {} },
      { id: 'k', type: 'constant', params: { value: 2, type: 'float' } },
      output,
    ],
    [
      { from: 'base', to: 'out', toSocket: 'color' },
      { from: 'k', to: 'out', toSocket: 'alpha' },
    ],
  );
  assert.equal(validateShaderGraph(floats).ok, true);
  assert.match(compileShaderGraph(floats).fragmentShader, /float n_k = 2\.000000;/);

  const mismatch = graphOf([{ id: 'k', type: 'constant', params: { value: 1, type: 'float' } }, output], [
    { from: 'k', to: 'out', toSocket: 'color' },
  ]);
  assert.match(validateShaderGraph(mismatch).errors.join(' '), /Cannot connect float to vec3/);

  const unknownType = graphOf(
    [
      { id: 'base', type: 'color', params: {} },
      { id: 'k', type: 'constant', params: { value: 1, type: 'int' } },
      output,
    ],
    [
      { from: 'base', to: 'out', toSocket: 'color' },
      { from: 'k', to: 'out', toSocket: 'alpha' },
    ],
  );
  const check = validateShaderGraph(unknownType);
  assert.equal(check.ok, false);
  assert.match(check.errors.join(' '), /unknown type “int”/);

  const state = makeEditorState(starterGraph());
  const added = addNode(state, 'constant');
  assert.deepEqual(added.node.params, { value: 0, type: 'float' });
  assert.equal(connect(state, added.node.id, 'out', state.graph.nodes.find((node) => node.type === 'output').id, 'alpha').ok, true);
});

test('normal, time and fresnel nodes compile from the shader built-ins', () => {
  const graph = graphOf(
    [
      { id: 'normal', type: 'normal', params: {} },
      { id: 'fres', type: 'fresnel', params: {} },
      { id: 'clock', type: 'time', params: {} },
      { id: 'tint', type: 'tint', params: {} },
      output,
    ],
    [
      { from: 'normal', to: 'tint', toSocket: 'color' },
      { from: 'fres', to: 'tint', toSocket: 'amount' },
      { from: 'tint', to: 'out', toSocket: 'color' },
      { from: 'clock', to: 'out', toSocket: 'alpha' },
    ],
  );
  assert.equal(validateShaderGraph(graph).ok, true);
  const compiled = compileShaderGraph(graph);
  assert.equal(compiled.ok, true, compiled.errors?.join(' '));
  assert.match(compiled.fragmentShader, /vec3 n_normal = normalize\(vNormalW\);/);
  assert.match(compiled.fragmentShader, /float n_clock = uTime;/);
  assert.match(compiled.fragmentShader, /n_fres = pow\(1\.0 - abs\(dot\(/);
  assert.equal((compiled.fragmentShader.match(/gl_FragColor/g) || []).length, 1);
});

test('texture nodes declare one sampler per node and sample with an image or white', () => {
  const graph = graphOf(
    [
      { id: 'uv', type: 'uv', params: {} },
      { id: 'tex', type: 'texture', params: { src: null } },
      output,
    ],
    [
      { from: 'uv', to: 'tex', toSocket: 'uv' },
      { from: 'tex', to: 'out', toSocket: 'color' },
    ],
  );
  assert.equal(validateShaderGraph(graph).ok, true);
  const compiled = compileShaderGraph(graph);
  assert.equal(compiled.ok, true, compiled.errors?.join(' '));
  assert.match(compiled.fragmentShader, /uniform sampler2D uTex0;/);
  assert.match(compiled.fragmentShader, /vec3 n_tex = texture2D\(uTex0, n_uv\)\.rgb \* 1\.000000;/);
  assert.deepEqual(compiled.textures, [{ name: 'uTex0', src: null }]);

  const material = buildShaderMaterial(graph);
  assert.ok(material.uniforms.uTex0, 'the material carries the sampler uniform');
  assert.equal(material.uniforms.uTex0.value.isTexture, true, 'an unbound texture still samples white');
  assert.equal(material.uniforms.uTexture, undefined, 'no stray shared sampler');

  const bound = graphOf(
    [
      { id: 'uv', type: 'uv', params: {} },
      { id: 'tex', type: 'texture', params: { src: 'data:image/png;base64,AAAA', intensity: 2 } },
      output,
    ],
    [
      { from: 'uv', to: 'tex', toSocket: 'uv' },
      { from: 'tex', to: 'out', toSocket: 'color' },
    ],
  );
  assert.equal(validateShaderGraph(bound).ok, true);
  assert.deepEqual(compileShaderGraph(bound).textures, [{ name: 'uTex0', src: 'data:image/png;base64,AAAA' }]);
  assert.match(compileShaderGraph(bound).fragmentShader, /\)\.rgb \* 2\.000000;/);

  const two = graphOf(
    [
      { id: 'uv', type: 'uv', params: {} },
      { id: 'a', type: 'texture', params: { src: 'data:image/png;base64,AAAA' } },
      { id: 'b', type: 'texture', params: { src: 'data:image/png;base64,BBBB' } },
      { id: 'blend', type: 'mix', params: {} },
      output,
    ],
    [
      { from: 'uv', to: 'a', toSocket: 'uv' },
      { from: 'uv', to: 'b', toSocket: 'uv' },
      { from: 'a', to: 'blend', toSocket: 'a' },
      { from: 'b', to: 'blend', toSocket: 'b' },
      { from: 'blend', to: 'out', toSocket: 'color' },
    ],
  );
  const both = compileShaderGraph(two);
  assert.deepEqual(both.textures.map((entry) => entry.name), ['uTex0', 'uTex1']);
  assert.match(both.fragmentShader, /uniform sampler2D uTex0;\n  uniform sampler2D uTex1;/);

  const invalid = graphOf(
    [{ id: 'tex', type: 'texture', params: { src: 'https://example.com/a.png' } }, output],
    [{ from: 'tex', to: 'out', toSocket: 'color' }],
  );
  assert.match(validateShaderGraph(invalid).errors.join(' '), /needs an image data URL/);
});

test('comment nodes annotate and group without reaching the shader', () => {
  const graph = graphOf(
    [
      { id: 'note', type: 'comment', params: { text: '} gl_FragColor = vec4(1.0); //', members: ['base'] } },
      { id: 'base', type: 'color', params: {} },
      output,
    ],
    [{ from: 'base', to: 'out', toSocket: 'color' }],
  );
  assert.equal(validateShaderGraph(graph).ok, true);
  const compiled = compileShaderGraph(graph);
  assert.equal(compiled.ok, true, compiled.errors?.join(' '));
  assert.doesNotMatch(compiled.fragmentShader, /gl_FragColor = vec4\(1\.0\);/);
  assert.equal((compiled.fragmentShader.match(/gl_FragColor/g) || []).length, 1);

  const dangling = graphOf(
    [
      { id: 'note', type: 'comment', params: { text: 'Broken', members: ['ghost'] } },
      { id: 'base', type: 'color', params: {} },
      output,
    ],
    [{ from: 'base', to: 'out', toSocket: 'color' }],
  );
  assert.match(validateShaderGraph(dangling).errors.join(' '), /groups a missing node “ghost”/);

  const badText = graphOf(
    [
      { id: 'note', type: 'comment', params: { text: 42 } },
      { id: 'base', type: 'color', params: {} },
      output,
    ],
    [{ from: 'base', to: 'out', toSocket: 'color' }],
  );
  assert.match(validateShaderGraph(badText).errors.join(' '), /text must be a string/);

  const state = makeEditorState(starterGraph());
  const comment = addNode(state, 'comment', { x: 10, y: 10 }).node;
  assert.deepEqual(comment.params, { text: 'Comment', members: [], width: 260, height: 140 });
  const linked = connect(state, comment.id, 'out', state.graph.nodes.find((node) => node.type === 'output').id, 'color');
  assert.equal(linked.ok, false, 'a comment exposes no sockets');
  assert.match(linked.message, /has no output/);
  assert.equal(validateState(state).ok, true, 'a lone comment does not break validation');
});

test('grouping wraps a selection, drags its members and survives copy/delete', () => {
  const state = makeEditorState(starterGraph());
  selectNode(state, 'noise');
  selectNode(state, 'base', { additive: true });
  const history = state.undo.length;
  const grouped = groupNodes(state, state.selection, { text: 'Colour base' });
  assert.equal(grouped.ok, true);
  assert.equal(state.undo.length, history + 1, 'grouping is one undo step');
  assert.deepEqual(grouped.node.params.members, ['noise', 'base']);
  assert.deepEqual(state.selection, [grouped.node.id]);
  const noise = state.graph.nodes.find((node) => node.id === 'noise');
  assert.ok(grouped.node.x <= noise.x, 'the frame starts left of its members');
  assert.ok(grouped.node.y < noise.y, 'the frame has a header above its members');
  assert.ok(grouped.node.params.width >= 178);
  assert.equal(validateState(state).ok, true);

  assert.equal(groupNodes(state, []).ok, false, 'grouping needs a selection');

  const alone = pasteNodes(state, copyNodes(state.graph, [grouped.node.id]));
  assert.deepEqual(alone.nodes[0].params.members, [], 'a group pasted without its members keeps none');

  const together = copyNodes(state.graph, [grouped.node.id, 'noise', 'base']);
  const pasted = pasteNodes(state, together);
  const pastedComment = pasted.nodes.find((node) => node.type === 'comment');
  const pastedIds = new Set(pasted.nodes.map((node) => node.id));
  assert.equal(pastedComment.params.members.length, 2);
  pastedComment.params.members.forEach((id) => assert.ok(pastedIds.has(id), 'members are remapped to the copies'));
  assert.equal(validateState(state).ok, true);

  const groupId = grouped.node.id;
  const removed = removeNodes(state, ['noise']);
  assert.equal(removed.ok, true);
  assert.deepEqual(
    state.graph.nodes.find((node) => node.id === groupId).params.members,
    ['base'],
    'deleting a member prunes the group',
  );
  assert.equal(validateState(state).ok, true);
});

test('palette search and notes cover the new node types', () => {
  assert.deepEqual(searchNodeTypes(GRAPH_NODE_TYPES, 'image').map((type) => type.id), ['texture']);
  assert.deepEqual(searchNodeTypes(GRAPH_NODE_TYPES, 'group').map((type) => type.id), ['subgraph', 'comment']);
  assert.deepEqual(searchNodeTypes(GRAPH_NODE_TYPES, 'surface').map((type) => type.id), ['normal']);
  assert.equal(GRAPH_NODE_TYPES.find((type) => type.id === 'comment').note, 'note / group');
  assert.equal(GRAPH_NODE_TYPES.find((type) => type.id === 'texture').note, 'image map');
});
