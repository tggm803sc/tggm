/**
 * Editable shader-graph state.
 *
 * The UI needs more than the compiler: node creation, typed connections,
 * deletion and per-editor undo/redo. Those rules live here, away from the DOM,
 * so they can be tested against the same node registry the compiler uses.
 */
import { nodeDefinition, SHADER_NODE_TYPES, subgraphDefaults, validateShaderGraph } from './shader-graph.js';

export const GRAPH_NODE_TYPES = SHADER_NODE_TYPES.filter((type) => type.id !== 'output');

/** Extra search words for nodes whose labels are too terse to find by name. */
const NODE_SEARCH_ALIASES = {
  uv: 'coordinates texture',
  time: 'seconds clock',
  fresnel: 'rim edge facing glow',
  noise: 'perlin random fractal texture',
  normal: 'surface direction facing',
  constant: 'number value scalar fixed',
  texture: 'image map sampler photo',
  comment: 'note annotation group frame label',
  color: 'colour swatch',
  tint: 'colour color multiply brightness',
  multiply: 'product times',
  add: 'sum plus',
  mix: 'blend lerp interpolate',
  subgraph: 'group nested reuse function',
  input: 'socket parameter argument',
};

/**
 * Palette search. Every whitespace-separated term must appear in the label,
 * id, socket names, socket types or aliases, so “vec3” and “perlin” both work.
 */
export function searchNodeTypes(types, query) {
  const terms = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [...types];
  return types.filter((type) => {
    const inputs = type.inputs || {};
    const outputs = type.outputs || {};
    const haystack = [
      type.label,
      type.id,
      ...Object.keys(inputs),
      ...Object.values(inputs),
      ...Object.keys(outputs),
      ...Object.values(outputs),
      NODE_SEARCH_ALIASES[type.id] || '',
    ].join(' ').toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export function cloneGraph(graph) {
  return JSON.parse(JSON.stringify(graph));
}

/** Give hand-authored or loaded graphs stable canvas positions. */
const SOURCE_TYPES = new Set(['uv', 'time', 'fresnel', 'normal', 'color', 'constant', 'comment']);

export function layoutGraph(graph) {
  const next = cloneGraph(graph);
  const columns = new Map();
  next.nodes.forEach((node) => {
    if (Number.isFinite(node.x) && Number.isFinite(node.y)) return;
    const column = node.type === 'output' ? 2 : SOURCE_TYPES.has(node.type) ? 0 : 1;
    const row = columns.get(column) || 0;
    columns.set(column, row + 1);
    node.x = 24 + column * 236;
    node.y = 24 + row * 132;
  });
  return next;
}

export function makeEditorState(graph, { historyLimit = 40 } = {}) {
  return {
    graph: layoutGraph(graph),
    undo: [],
    redo: [],
    limit: historyLimit,
    selection: [],
    pending: null,
  };
}

export function snapshot(state) {
  state.undo.push(cloneGraph(state.graph));
  if (state.undo.length > state.limit) state.undo.shift();
  state.redo.length = 0;
}

export function undo(state) {
  if (!state.undo.length) return false;
  state.redo.push(cloneGraph(state.graph));
  state.graph = state.undo.pop();
  state.selection = [];
  state.pending = null;
  return true;
}

export function redo(state) {
  if (!state.redo.length) return false;
  state.undo.push(cloneGraph(state.graph));
  state.graph = state.redo.pop();
  state.selection = [];
  state.pending = null;
  return true;
}

export function canUndo(state) {
  return state.undo.length > 0;
}

export function canRedo(state) {
  return state.redo.length > 0;
}

/* ------------------------------------------------------------------ *
 * Selection
 * ------------------------------------------------------------------ */

export function isNodeSelected(state, id) {
  return (state.selection || []).includes(id);
}

/** Replace the selection, or toggle `id` in and out of it when additive. */
export function selectNode(state, id, { additive = false } = {}) {
  if (!id || !state.graph.nodes.some((node) => node.id === id)) {
    state.selection = [];
    return state.selection;
  }
  const current = state.selection || [];
  state.selection = !additive
    ? [id]
    : current.includes(id)
      ? current.filter((entry) => entry !== id)
      : [...current, id];
  return state.selection;
}

export function clearSelection(state) {
  state.selection = [];
}

/**
 * Editing a nested graph suspends the parent's undo history: an undo inside a
 * subgraph must never restore an inner graph into the parent canvas. The frame
 * carries the suspended graph and stacks for `popGraphScope`.
 */
export function pushGraphScope(state, graph) {
  const frame = { graph: state.graph, undo: state.undo, redo: state.redo };
  state.graph = graph;
  state.undo = [];
  state.redo = [];
  state.selection = [];
  state.pending = null;
  return frame;
}

/**
 * Restore a suspended scope. `nodeId`/`inner` rebind every saved parent state
 * to the edited inner graph, so undoing a parent action later does not silently
 * revert work done inside the subgraph.
 */
export function popGraphScope(state, frame, { nodeId = null, inner = null } = {}) {
  if (!frame) return false;
  if (nodeId && inner) {
    const rebind = (saved) => {
      const node = saved.nodes?.find((entry) => entry.id === nodeId);
      if (node?.params) node.params.graph = cloneGraph(inner);
    };
    frame.undo.forEach(rebind);
    frame.redo.forEach(rebind);
  }
  state.graph = frame.graph;
  state.undo = frame.undo;
  state.redo = frame.redo;
  state.selection = nodeId ? [nodeId] : [];
  state.pending = null;
  return true;
}

function uniqueId(graph, type) {
  let index = 1;
  const used = new Set(graph.nodes.map((node) => node.id));
  while (used.has(`${type}_${index}`)) index += 1;
  return `${type}_${index}`;
}

export function defaultsFor(type) {
  if (type === 'color') return { color: '#4fd1c5', intensity: 1 };
  if (type === 'noise') return { scale: 6 };
  if (type === 'constant') return { value: 0, type: 'float' };
  if (type === 'texture') return { src: null, intensity: 1 };
  if (type === 'comment') return { text: 'Comment', members: [], width: 260, height: 140 };
  if (type === 'subgraph') return subgraphDefaults();
  if (type === 'input') return { name: 'value', type: 'float' };
  return {};
}

export function addNode(state, type, { x = 32, y = 32, select = true } = {}) {
  const def = nodeDefinition(type);
  if (!def) return { ok: false, message: `Unknown node type “${type}”.` };
  if (type === 'output' && state.graph.nodes.some((node) => node.type === 'output')) {
    return { ok: false, message: 'Only one Output node is allowed.' };
  }
  snapshot(state);
  const node = { id: uniqueId(state.graph, type), type, params: defaultsFor(type), x, y };
  if (type === 'input') {
    // Socket names become binding keys, so two input nodes must not collide.
    const used = new Set(state.graph.nodes.filter((entry) => entry.type === 'input').map((entry) => entry.params?.name));
    let index = 2;
    while (used.has(node.params.name)) {
      node.params.name = `value_${index}`;
      index += 1;
    }
  }
  state.graph.nodes.push(node);
  if (select) state.selection = [node.id];
  return { ok: true, node };
}

/** True when `from` already depends on `to`, so `from → to` would close a loop. */
export function wouldCycle(graph, fromId, toId) {
  if (fromId === toId) return true;
  const forward = new Map();
  (graph.edges || []).forEach((edge) => {
    if (!forward.has(edge.from)) forward.set(edge.from, []);
    forward.get(edge.from).push(edge.to);
  });
  const seen = new Set();
  const stack = [toId];
  while (stack.length) {
    const id = stack.pop();
    if (id === fromId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    (forward.get(id) || []).forEach((next) => stack.push(next));
  }
  return false;
}

export function connect(state, fromId, fromSocket, toId, toSocket) {
  const from = state.graph.nodes.find((node) => node.id === fromId);
  const to = state.graph.nodes.find((node) => node.id === toId);
  if (!from || !to) return { ok: false, message: 'Connection references a missing node.' };
  const fromDef = nodeDefinition(from.type, from);
  const toDef = nodeDefinition(to.type, to);
  const outputType = fromDef?.outputs?.[fromSocket || 'out'];
  if (!outputType) return { ok: false, message: `“${fromDef?.label || from.type}” has no output like that.` };
  if (!toDef?.inputs || !(toSocket in toDef.inputs)) {
    return { ok: false, message: `“${toDef?.label || to.type}” has no input “${toSocket}”.` };
  }
  const inputType = toDef.inputs[toSocket];
  if (inputType !== outputType) {
    return { ok: false, message: `Cannot connect ${outputType} to ${inputType} (${fromDef.label} → ${toDef.label}.${toSocket}).` };
  }
  if (wouldCycle(state.graph, fromId, toId)) {
    return { ok: false, message: 'That connection would create a cycle.' };
  }
  snapshot(state);
  state.graph.edges = (state.graph.edges || []).filter((edge) => !(edge.to === toId && edge.toSocket === toSocket));
  state.graph.edges.push({ from: fromId, ...(fromSocket && fromSocket !== 'out' ? { fromSocket } : {}), to: toId, toSocket });
  state.selection = [toId];
  state.pending = null;
  return { ok: true };
}

export function disconnect(state, toId, toSocket) {
  const edges = state.graph.edges || [];
  const next = edges.filter((edge) => !(edge.to === toId && edge.toSocket === toSocket));
  if (next.length === edges.length) return { ok: false, message: 'That input is already empty.' };
  snapshot(state);
  state.graph.edges = next;
  return { ok: true };
}

/** Remove several nodes and their edges as one undoable edit. */
export function removeNodes(state, ids) {
  const wanted = new Set(ids || []);
  const targets = state.graph.nodes.filter((node) => wanted.has(node.id));
  if (!targets.length) return { ok: false, message: 'Those nodes are gone.' };
  if (targets.some((node) => node.type === 'output')) return { ok: false, message: 'The Output node is required.' };
  snapshot(state);
  const removed = new Set(targets.map((node) => node.id));
  state.graph.nodes = state.graph.nodes.filter((node) => !removed.has(node.id));
  state.graph.edges = (state.graph.edges || []).filter((edge) => !removed.has(edge.from) && !removed.has(edge.to));
  // A comment only groups nodes that still exist.
  state.graph.nodes.forEach((node) => {
    if (node.type !== 'comment' || !Array.isArray(node.params?.members)) return;
    node.params.members = node.params.members.filter((id) => !removed.has(id));
  });
  state.selection = (state.selection || []).filter((id) => !removed.has(id));
  return { ok: true, removed: [...removed] };
}

export function removeNode(state, id) {
  return removeNodes(state, [id]);
}

/**
 * Wrap the selected nodes in a comment frame that sizes itself around them. The
 * frame is inserted first so it paints behind the nodes it groups.
 */
export function groupNodes(state, ids, { text = 'Group' } = {}) {
  const wanted = new Set(ids || []);
  const members = state.graph.nodes.filter((node) => wanted.has(node.id) && node.type !== 'comment');
  if (!members.length) return { ok: false, message: 'Select the nodes to group first.' };
  snapshot(state);
  const pad = 20;
  const left = Math.min(...members.map((node) => node.x));
  const top = Math.min(...members.map((node) => node.y)) - 30;
  const right = Math.max(...members.map((node) => node.x + 178));
  const bottom = Math.max(...members.map((node) => node.y + portGeometry(node).height));
  const node = {
    id: uniqueId(state.graph, 'comment'),
    type: 'comment',
    params: {
      text,
      members: members.map((member) => member.id),
      width: Math.max(240, Math.round(right - left + pad * 2)),
      height: Math.max(120, Math.round(bottom - top + pad)),
    },
    x: Math.max(0, Math.round(left - pad)),
    y: Math.max(0, Math.round(top)),
  };
  state.graph.nodes.unshift(node);
  state.selection = [node.id];
  return { ok: true, node };
}

export function setParam(state, id, key, value) {
  const node = state.graph.nodes.find((entry) => entry.id === id);
  if (!node) return { ok: false };
  if (node.params?.[key] === value) return { ok: false, message: 'No change.' };
  snapshot(state);
  node.params = { ...(node.params || {}), [key]: value };
  return { ok: true };
}

export function setGraphOpacity(state, value) {
  const next = Number(value);
  if (!Number.isFinite(next) || state.graph.opacity === next) return { ok: false };
  snapshot(state);
  state.graph.opacity = Math.max(0, Math.min(1, next));
  return { ok: true };
}

/** Move a node without recording history; the UI snapshots once per drag. */
export function moveNode(state, id, x, y) {
  const node = state.graph.nodes.find((entry) => entry.id === id);
  if (!node) return false;
  node.x = Math.max(0, Math.round(x));
  node.y = Math.max(0, Math.round(y));
  return true;
}

export function loadGraph(state, graph) {
  const next = layoutGraph(graph);
  snapshot(state);
  state.graph = next;
  state.selection = [];
  state.pending = null;
  return { ok: true };
}

/* ------------------------------------------------------------------ *
 * Clipboard
 * ------------------------------------------------------------------ */

export const GRAPH_CLIPBOARD_FORMAT = 'tgg-shader-graph-nodes';

/** Copy `ids` plus the edges entirely inside them into a clipboard payload. */
export function copyNodes(graph, ids) {
  const wanted = new Set(ids || []);
  const nodes = (graph.nodes || [])
    .filter((node) => wanted.has(node.id))
    .map((node) => JSON.parse(JSON.stringify(node)));
  if (!nodes.length) return null;
  const edges = (graph.edges || [])
    .filter((edge) => wanted.has(edge.from) && wanted.has(edge.to))
    .map((edge) => JSON.parse(JSON.stringify(edge)));
  return { format: GRAPH_CLIPBOARD_FORMAT, nodes, edges };
}

function freshId(used, type) {
  let index = 1;
  while (used.has(`${type}_${index}`)) index += 1;
  const id = `${type}_${index}`;
  used.add(id);
  return id;
}

/**
 * Insert a clipboard payload with fresh ids as one undo entry. An Output node is
 * never duplicated; `input` nodes only paste inside a subgraph, where they are
 * valid sockets.
 */
export function pasteNodes(state, clipboard, { dx = 24, dy = 24, allowInputs = false } = {}) {
  if (!clipboard || clipboard.format !== GRAPH_CLIPBOARD_FORMAT || !Array.isArray(clipboard.nodes)) {
    return { ok: false, message: 'The node clipboard is empty.' };
  }
  const usable = clipboard.nodes.filter((node) => node?.type && node.type !== 'output' && (node.type !== 'input' || allowInputs));
  if (!usable.length) return { ok: false, message: 'Nothing in the clipboard can be pasted here.' };
  snapshot(state);
  const used = new Set(state.graph.nodes.map((node) => node.id));
  const idMap = new Map();
  const nodes = usable.map((node) => {
    const copy = JSON.parse(JSON.stringify(node));
    copy.id = freshId(used, copy.type);
    copy.x = Math.max(0, Math.round((Number(copy.x) || 0) + dx));
    copy.y = Math.max(0, Math.round((Number(copy.y) || 0) + dy));
    idMap.set(node.id, copy.id);
    return copy;
  });
  // A copied group keeps only the members that were copied with it.
  nodes.forEach((copy) => {
    if (copy.type !== 'comment' || !Array.isArray(copy.params?.members)) return;
    copy.params.members = copy.params.members.map((id) => idMap.get(id)).filter(Boolean);
  });
  const edges = (clipboard.edges || [])
    .filter((edge) => idMap.has(edge.from) && idMap.has(edge.to))
    .map((edge) => ({ ...JSON.parse(JSON.stringify(edge)), from: idMap.get(edge.from), to: idMap.get(edge.to) }));
  state.graph.nodes.push(...nodes);
  state.graph.edges = [...(state.graph.edges || []), ...edges];
  state.selection = nodes.map((node) => node.id);
  state.pending = null;
  return { ok: true, nodes, edges };
}

export function validateState(state) {
  return validateShaderGraph(state.graph);
}

export function portGeometry(node) {
  const def = nodeDefinition(node.type, node);
  const inputs = Object.entries(def?.inputs || {});
  const outputs = Object.entries(def?.outputs || {});
  const header = 27;
  const row = 21;
  const x = Number.isFinite(node.x) ? node.x : 0;
  const y = Number.isFinite(node.y) ? node.y : 0;
  return {
    inputs: inputs.map(([socket, socketType], index) => ({
      socket,
      type: socketType,
      x,
      y: y + header + 11 + index * row,
    })),
    outputs: outputs.map(([socket, socketType], index) => ({
      socket,
      type: socketType,
      x: x + 178,
      y: y + header + 11 + (inputs.length + index) * row,
    })),
    height: header + (inputs.length + outputs.length) * row + 8,
  };
}
