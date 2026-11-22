/**
 * Visual shader graph editor.
 *
 * A node canvas on top of the existing compiler: nodes are created from the
 * same registry the compiler emits, connections are type-checked before they
 * become edges, and only valid graphs replace the material. The preview has its
 * own small renderer so a broken graph can never affect the scene.
 */
import * as THREE from 'three';
import { app, commit } from '../core/state.js';
import { view } from '../core/scene.js';
import { btn, colorField, h, numberField, openFilePicker, selectField, slider, textField } from './dom.js';
import { openModal } from './settings.js';
import { toast } from './toast.js';
import { listAssets, saveAsset } from '../assets/library.js';
import { readTextureFile } from '../create/materials.js';
import {
  GLSL_TYPES,
  SUBGRAPH_INPUT_NODE,
  applyShaderAsset,
  buildShaderMaterial,
  countShaderInstances,
  createShaderGraphAsset,
  describeShaderError,
  graphFromMaterial,
  nodeDefinition,
  shaderErrorReport,
  starterGraph,
  subgraphOutputType,
  subgraphPorts,
  syncSubgraphPorts,
  updateShaderInstances,
  validateShaderGraph,
} from '../vfx/shader-graph.js';
import {
  GRAPH_NODE_TYPES,
  addNode,
  canRedo,
  canUndo,
  clearSelection,
  connect,
  copyNodes,
  disconnect,
  groupNodes,
  isNodeSelected,
  loadGraph,
  makeEditorState,
  moveNode,
  pasteNodes,
  popGraphScope,
  portGeometry,
  pushGraphScope,
  redo,
  removeNode,
  removeNodes,
  searchNodeTypes,
  selectNode,
  snapshot,
  undo,
} from '../vfx/graph-editor.js';

const NS = 'http://www.w3.org/2000/svg';
const PORT_COLORS = { float: '#f5b544', vec2: '#5ad0e6', vec3: '#f472b6' };
const PREVIEW_W = 300;
const PREVIEW_H = 170;
const HINT_GRAPH = 'Click a node header to select · ⇧/⌘-click adds · drag moves the selection · ⌘C/⌘V copy and paste · Delete removes the selection.';
const HINT_SUBGRAPH = 'Editing a subgraph · Input nodes become sockets on the parent node · ⌘C/⌘V copy and paste · “Back to graph” returns';

function nodeById(state, id) {
  return state.graph.nodes.find((node) => node.id === id);
}

function findShaderMesh(root) {
  let found = null;
  const visit = (object) => {
    if (found || !object) return;
    if (object.isMesh && !object.userData?.helper && object.material?.userData?.shaderGraph) found = object;
    object.children?.forEach(visit);
  };
  visit(root);
  return found;
}

export function openShaderEditor({ graph = null, name = '' } = {}) {
  const state = makeEditorState(graph || starterGraph(name || 'Shader graph'));
  let paramGesture = false;
  let previewMaterial = null;
  let previewMesh = null;
  let previewRenderer = null;
  let previewScene = null;
  let previewCamera = null;
  let previewKey = null;
  let previewAmbient = null;
  let raf = 0;
  let keyHandler = null;
  let previewValid = false;
  // Outer graphs while the canvas is editing a nested subgraph.
  const graphStack = [];
  let paletteQuery = '';
  let clipboard = null;
  let pasteCount = 0;

  const edgesSvg = document.createElementNS(NS, 'svg');
  edgesSvg.setAttribute('class', 'graph-edges');
  edgesSvg.setAttribute('width', '2400');
  edgesSvg.setAttribute('height', '1400');

  const nodesLayer = h('div', { class: 'graph-nodes' });
  const hint = h('p', { class: 'graph-hint', text: HINT_GRAPH });
  const nodeCanvas = h('div', { class: 'node-canvas', tabindex: '0', 'data-shader-canvas': 'true' }, edgesSvg, nodesLayer, hint);
  nodeCanvas.addEventListener('pointerdown', (event) => {
    if (event.target.closest('.graph-node')) return;
    clearSelection(state);
    state.pending = null;
    render();
  });

  const previewCanvas = h('canvas', { class: 'graph-preview-canvas', width: PREVIEW_W, height: PREVIEW_H });
  const previewStatus = h('div', { class: 'graph-preview-status', text: 'Starting preview…' });
  const syncNote = h('p', { class: 'muted tiny', text: 'No scene objects use this graph yet — apply it to the selection.' });
  const inspector = h('div', { class: 'graph-inspector' });
  const errorsHost = h('div', { class: 'graph-errors' });
  const assetSelectHost = h('div', { class: 'graph-assets' });
  const nameField = textField({
    label: 'Graph name',
    value: state.graph.name || 'Shader graph',
    onChange: (value) => {
      if (value && value !== state.graph.name) {
        snapshot(state);
        state.graph.name = value;
      }
    },
  });

  const undoBtn = btn('Undo', () => doUndo(), { icon: '↶' });
  const redoBtn = btn('Redo', () => doRedo(), { icon: '↷' });
  const copyBtn = btn('Copy', () => copySelection(), { icon: '⧉', title: 'Copy the selected nodes' });
  const pasteBtn = btn('Paste', () => pasteClipboard(), { icon: '⇩', title: 'Paste copied nodes' });
  const saveBtn = btn('Save shader asset', () => saveShader(), { icon: '❒', variant: 'primary' });
  const applyBtn = btn('Apply to selection', () => applyToSelection(), { icon: '◈' });
  const loadSelectionBtn = btn('Load from selection', () => loadFromSelection(), { icon: '⤓' });
  const nameInput = () => nameField.querySelector('input');

  const paletteGrid = h('div', { class: 'graph-palette-grid' });
  const paletteSearch = h('input', {
    type: 'search',
    class: 'input graph-search',
    placeholder: 'Search nodes…',
    'aria-label': 'Search nodes',
    oninput: (event) => {
      paletteQuery = event.target.value;
      renderPalette();
    },
  });
  const backBtn = btn('Back to graph', () => exitSubgraph(), { icon: '◂' });

  function addPaletteNode(type) {
    if (type.id === 'comment' && state.selection.length) {
      const grouped = groupNodes(state, state.selection);
      if (!grouped.ok) {
        toast(grouped.message, 'error');
        return;
      }
      render();
      pushGraphToScene();
      return;
    }
    const count = state.graph.nodes.length;
    const result = addNode(state, type.id, { x: 30 + (count % 3) * 24, y: 30 + (count % 4) * 24 });
    if (!result.ok) {
      toast(result.message, 'error');
      return;
    }
    if (type.id === 'subgraph') {
      enterSubgraph(result.node);
      toast('Subgraph added — wire its sockets, then “Back to graph”.', 'info', 3200);
      return;
    }
    render();
    pushGraphToScene();
  }

  function renderPalette() {
    const types = graphStack.length ? [...GRAPH_NODE_TYPES, SUBGRAPH_INPUT_NODE] : GRAPH_NODE_TYPES;
    const matches = searchNodeTypes(types, paletteQuery);
    paletteGrid.replaceChildren(
      ...matches.map((type) =>
        h(
          'button',
          {
            type: 'button',
            class: 'graph-palette-btn',
            title: `Add ${type.label} node`,
            onclick: () => addPaletteNode(type),
          },
          h('span', { text: type.label }),
          h('small', {
            text: type.note || `${Object.keys(type.inputs).length} in · ${Object.keys(type.outputs).length} out`,
          }),
        ),
      ),
    );
    if (!matches.length) paletteGrid.appendChild(h('p', { class: 'muted tiny', text: `No node matches “${paletteQuery.trim()}”.` }));
    backBtn.hidden = graphStack.length === 0;
    copyBtn.disabled = state.selection.length === 0;
    pasteBtn.disabled = !clipboard;
  }

  function copySelection() {
    const payload = copyNodes(state.graph, state.selection);
    if (!payload) {
      toast('Select a node to copy.', 'info', 2200);
      return;
    }
    clipboard = payload;
    pasteCount = 0;
    toast(`Copied ${payload.nodes.length} node${payload.nodes.length === 1 ? '' : 's'}.`, 'success', 1800);
    renderPalette();
  }

  function pasteClipboard() {
    if (!clipboard) return;
    const result = pasteNodes(state, clipboard, {
      dx: 26 * (pasteCount + 1),
      dy: 26 * (pasteCount + 1),
      allowInputs: graphStack.length > 0,
    });
    if (!result.ok) {
      toast(result.message, 'error');
      return;
    }
    pasteCount += 1;
    toast(`Pasted ${result.nodes.length} node${result.nodes.length === 1 ? '' : 's'}.`, 'success', 1800);
    render();
    pushGraphToScene();
  }

  const palette = h(
    'aside',
    { class: 'graph-palette' },
    h('span', { class: 'field-label', text: 'Add node' }),
    paletteSearch,
    paletteGrid,
    h('div', { class: 'graph-palette-actions' }, undoBtn, redoBtn, copyBtn, pasteBtn, backBtn),
    h('p', { class: 'muted tiny', text: 'Node positions and parameters are saved with the graph asset. Applying is a normal undoable scene change.' }),
  );

  const side = h(
    'aside',
    { class: 'graph-side' },
    h(
      'div',
      { class: 'graph-preview' },
      previewCanvas,
      previewStatus,
      h(
        'div',
        { class: 'graph-preview-lights' },
        h('span', { class: 'field-label', text: 'Preview light' }),
        slider({
          label: 'Key',
          min: 0,
          max: 6,
          step: 0.1,
          value: 2.2,
          onInput: (value) => {
            if (previewKey) previewKey.intensity = value;
          },
        }),
        slider({
          label: 'Ambient',
          min: 0,
          max: 2,
          step: 0.05,
          value: 0.6,
          onInput: (value) => {
            if (previewAmbient) previewAmbient.intensity = value;
          },
        }),
      ),
    ),
    syncNote,
    inspector,
    errorsHost,
    assetSelectHost,
    nameField,
    h('div', { class: 'row gap wrap' }, [saveBtn, applyBtn, loadSelectionBtn]),
    h('p', { class: 'muted tiny', text: 'Shaders use ShaderMaterial without skinning, so applying to a skinned character is refused rather than breaking the rig.' }),
  );

  const root = h('div', { class: 'shader-editor' }, palette, h('section', { class: 'graph-canvas-wrap' }, nodeCanvas), side);

  function currentValidation() {
    return validateShaderGraph(state.graph, { allowInputs: graphStack.length > 0 });
  }

  function enterSubgraph(node) {
    const inner = node?.params?.graph;
    if (!inner?.nodes?.length) {
      toast('This subgraph has no inner graph to edit.', 'error');
      return false;
    }
    if (graphStack.length >= 4) {
      toast('Subgraphs nest up to four levels.', 'error');
      return false;
    }
    const frame = pushGraphScope(state, inner);
    frame.node = node;
    graphStack.push(frame);
    render();
    return true;
  }

  function exitSubgraph() {
    const frame = graphStack.pop();
    if (!frame) return;
    // Undo inside a subgraph swaps in a clone, so write the live graph back
    // before the parent graph is restored.
    frame.node.params.graph = state.graph;
    syncSubgraphPorts(frame.node);
    popGraphScope(state, frame, { nodeId: frame.node.id, inner: state.graph });
    render();
    pushGraphToScene();
  }

  function refreshCompile() {
    const check = currentValidation();
    previewValid = check.ok;
    if (graphStack.length) {
      // The inner graph has input sockets with no parent values, so the preview
      // keeps the parent graph until the editor returns to it.
      previewStatus.textContent = 'Editing a subgraph · preview continues in the parent graph';
      previewStatus.dataset.valid = String(check.ok);
    } else if (check.ok) {
      const next = buildShaderMaterial(state.graph, { transparent: false });
      if (next && previewMesh) {
        const previous = previewMesh.material;
        previewMesh.material = next;
        previous?.dispose?.();
        previewMaterial = next;
        previewStatus.textContent = 'Live preview · colour output on an opaque ball';
        previewStatus.dataset.valid = 'true';
      }
    } else {
      previewStatus.textContent = `Showing last valid graph · ${check.errors.length} error${check.errors.length === 1 ? '' : 's'}`;
      previewStatus.dataset.valid = 'false';
    }
    renderErrors(check);
    undoBtn.disabled = !canUndo(state);
    redoBtn.disabled = !canRedo(state);
    const inner = graphStack.length > 0;
    saveBtn.disabled = !check.ok || inner;
    applyBtn.disabled = !check.ok || inner;
  }

  function renderErrors(check = currentValidation()) {
    errorsHost.replaceChildren();
    errorsHost.appendChild(h('span', { class: 'field-label', text: `Validation · ${check.ok ? 'valid' : `${check.errors.length} error${check.errors.length === 1 ? '' : 's'}`}` }));
    const list = h('ul', { class: 'graph-error-list' });
    if (check.ok) list.appendChild(h('li', { class: 'ok', text: 'Graph compiles to GLSL.' }));
    else check.errors.forEach((error) => list.appendChild(h('li', { text: error })));
    errorsHost.appendChild(list);
  }

  function nodeHead(node, def, subtitle) {
    return h(
      'div',
      {
        class: 'graph-node-head',
        onpointerdown: (event) => {
          event.stopPropagation();
          if (event.button !== 0) return;
          const additive = event.shiftKey || event.metaKey || event.ctrlKey;
          if (additive) selectNode(state, node.id, { additive: true });
          else if (!isNodeSelected(state, node.id)) selectNode(state, node.id);
          render();
          startDrag(event, node);
        },
      },
      h('span', { text: def?.label || node.type }),
      h('small', { text: subtitle }),
      node.type !== 'output'
        ? h('button', {
            type: 'button',
            class: 'graph-node-del',
            title: `Delete ${def?.label || node.type}`,
            onclick: (event) => {
              event.stopPropagation();
              const result = removeNode(state, node.id);
              if (!result.ok) toast(result.message, 'error');
              render();
              pushGraphToScene();
            },
          }, '×')
        : null,
    );
  }

  function renderCommentNode(node) {
    const members = Array.isArray(node.params?.members) ? node.params.members : [];
    return h(
      'div',
      {
        class: `graph-node graph-comment ${isNodeSelected(state, node.id) ? 'selected' : ''}`,
        style: {
          left: `${node.x}px`,
          top: `${node.y}px`,
          width: `${Math.max(160, Number(node.params?.width) || 260)}px`,
          height: `${Math.max(90, Number(node.params?.height) || 140)}px`,
        },
        'data-node-id': node.id,
        'data-node-type': 'comment',
      },
      nodeHead(node, nodeDefinition(node.type, node), members.length ? `${members.length} grouped` : 'note'),
      h('p', { class: 'graph-comment-text', text: node.params?.text || 'Comment' }),
    );
  }

  function renderNodes() {
    nodesLayer.replaceChildren();
    state.graph.nodes.forEach((node) => {
      if (node.type === 'comment') {
        nodesLayer.appendChild(renderCommentNode(node));
        return;
      }
      const def = nodeDefinition(node.type, node);
      const ports = portGeometry(node);
      const element = h(
        'div',
        {
          class: `graph-node ${node.type === 'output' ? 'is-output' : ''} ${isNodeSelected(state, node.id) ? 'selected' : ''}`,
          style: { left: `${node.x}px`, top: `${node.y}px` },
          'data-node-id': node.id,
          'data-node-type': node.type,
        },
        nodeHead(node, def, node.type === 'output' ? 'root' : node.id),
        h(
          'div',
          { class: 'graph-node-body' },
          ports.inputs.map((port) =>
            h(
              'button',
              {
                type: 'button',
                class: `graph-port in ${hasEdge(node.id, port.socket) ? 'linked' : ''} ${pendingMatches(node, port) ? 'compatible' : ''}`,
                'data-port': `in:${node.id}:${port.socket}`,
                title: `${port.type} input — click to connect${hasEdge(node.id, port.socket) ? ' or disconnect' : ''}`,
                onclick: (event) => {
                  event.stopPropagation();
                  onInputClick(node, port);
                },
              },
              h('span', { class: 'port-dot', style: { '--port': PORT_COLORS[port.type] || '#aaa' } }),
              h('span', { class: 'port-name', text: port.socket }),
              h('small', { class: 'port-type', text: port.type }),
            ),
          ),
          ports.outputs.map((port) =>
            h(
              'button',
              {
                type: 'button',
                class: `graph-port out ${state.pending?.fromId === node.id && state.pending?.fromSocket === port.socket ? 'pending' : ''}`,
                'data-port': `out:${node.id}:${port.socket}`,
                title: `${port.type} output — click to start a connection`,
                onclick: (event) => {
                  event.stopPropagation();
                  state.pending = { fromId: node.id, fromSocket: port.socket };
                  selectNode(state, node.id);
                  render();
                },
              },
              h('small', { class: 'port-type', text: port.type }),
              h('span', { class: 'port-name', text: port.socket }),
              h('span', { class: 'port-dot', style: { '--port': PORT_COLORS[port.type] || '#aaa' } }),
            ),
          ),
        ),
      );
      nodesLayer.appendChild(element);
    });
  }

  function hasEdge(nodeId, socket) {
    return (state.graph.edges || []).some((edge) => edge.to === nodeId && edge.toSocket === socket);
  }

  function pendingMatches(node, port) {
    if (!state.pending) return false;
    const from = nodeById(state, state.pending.fromId);
    if (!from) return false;
    const def = nodeDefinition(from.type, from);
    return def?.outputs?.[state.pending.fromSocket] === port.type;
  }

  function onInputClick(node, port) {
    if (state.pending) {
      const result = connect(state, state.pending.fromId, state.pending.fromSocket, node.id, port.socket);
      if (!result.ok) toast(result.message, 'error', 4200);
      state.pending = null;
      render();
      pushGraphToScene();
      return;
    }
    const existing = (state.graph.edges || []).find((edge) => edge.to === node.id && edge.toSocket === port.socket);
    if (existing) {
      disconnect(state, node.id, port.socket);
      render();
      pushGraphToScene();
      return;
    }
    toast('Start from an output dot, then click this input.', 'info', 2600);
  }

  function renderEdges() {
    const paths = [];
    (state.graph.edges || []).forEach((edge) => {
      const from = nodeById(state, edge.from);
      const to = nodeById(state, edge.to);
      if (!from || !to) return;
      const fromPort = portGeometry(from).outputs.find((port) => port.socket === (edge.fromSocket || 'out'));
      const toPort = portGeometry(to).inputs.find((port) => port.socket === edge.toSocket);
      if (!fromPort || !toPort) return;
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', `M ${fromPort.x} ${fromPort.y} C ${fromPort.x + 55} ${fromPort.y}, ${toPort.x - 55} ${toPort.y}, ${toPort.x} ${toPort.y}`);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', PORT_COLORS[fromPort.type] || '#9aa');
      path.setAttribute('stroke-width', '2');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('opacity', '0.85');
      paths.push(path);
    });
    edgesSvg.replaceChildren(...paths);
  }

  function renderInspector() {
    inspector.replaceChildren();
    const ids = state.selection;
    const node = ids.length === 1 ? nodeById(state, ids[0]) : null;
    inspector.appendChild(h('span', { class: 'field-label', text: node ? `Node · ${node.id}` : ids.length ? `${ids.length} nodes selected` : 'Graph' }));
    if (!node) {
      inspector.appendChild(h('p', {
        class: 'muted tiny',
        text: ids.length
          ? 'Drag any selected header to move the group, ⌘C copies the group, Delete removes them together.'
          : 'Select a node on the canvas to edit its parameters. Shift/⌘-click adds to the selection.',
      }));
    } else {
      const def = nodeDefinition(node.type, node);
      inspector.appendChild(h('p', { class: 'muted tiny', text: `${def?.label || node.type} — ${Object.entries(def?.inputs || {}).map(([socket, type]) => `${socket}: ${type}`).join(', ') || 'no inputs'}` }));
      if (node.type === 'input') {
        inspector.appendChild(
          textField({
            label: 'Socket name',
            value: node.params?.name || '',
            onChange: (value) => {
              const name = value.trim();
              if (!name || name === node.params?.name) return;
              snapshot(state);
              node.params = { ...(node.params || {}), name };
              render();
            },
          }),
        );
        inspector.appendChild(
          selectField({
            label: 'Socket type',
            value: node.params?.type || 'float',
            options: GLSL_TYPES.map((type) => ({ value: type, label: type })),
            onChange: (value) => {
              snapshot(state);
              node.params = { ...(node.params || {}), type: value };
              render();
            },
          }),
        );
      } else if (node.type === 'subgraph') {
        const count = Object.keys(subgraphPorts(node)).length;
        inspector.appendChild(
          h('p', {
            class: 'muted tiny',
            text: `${node.params?.graph?.nodes?.length || 0} inner nodes · ${count} socket${count === 1 ? '' : 's'}. Edit the inner graph, then return to wire it up.`,
          }),
        );
        inspector.appendChild(
          selectField({
            label: 'Output',
            value: subgraphOutputType(node),
            options: [
              { value: 'vec3', label: 'Colour (vec3)' },
              { value: 'float', label: 'Alpha (float)' },
            ],
            onChange: (value) => {
              snapshot(state);
              node.params = { ...(node.params || {}), outputType: value };
              render();
            },
          }),
        );
        inspector.appendChild(btn('Edit inner graph', () => enterSubgraph(node), { icon: '⤵' }));
      } else if (node.type === 'color') {
        inspector.appendChild(
          colorField({
            label: 'Color',
            value: node.params?.color || '#4fd1c5',
            onInput: (value) => {
              beginParam();
              node.params = { ...(node.params || {}), color: value };
              refreshCompile();
            },
            onChange: () => endParam(),
          }),
        );
        inspector.appendChild(
          slider({
            label: 'Intensity',
            min: 0,
            max: 4,
            step: 0.05,
            value: Number(node.params?.intensity ?? 1),
            onInput: (value) => {
              beginParam();
              node.params = { ...(node.params || {}), intensity: value };
              refreshCompile();
            },
            onChange: () => endParam(),
          }),
        );
      } else if (node.type === 'noise') {
        inspector.appendChild(
          slider({
            label: 'Scale',
            min: 1,
            max: 24,
            step: 0.5,
            value: Number(node.params?.scale ?? 6),
            onInput: (value) => {
              beginParam();
              node.params = { ...(node.params || {}), scale: value };
              refreshCompile();
            },
            onChange: () => endParam(),
          }),
        );
      } else if (node.type === 'constant') {
        inspector.appendChild(
          selectField({
            label: 'Type',
            value: node.params?.type || 'float',
            options: GLSL_TYPES.map((type) => ({ value: type, label: type })),
            onChange: (value) => {
              snapshot(state);
              node.params = { ...(node.params || {}), type: value };
              render();
            },
          }),
        );
        inspector.appendChild(
          numberField({
            label: 'Value',
            value: Number(node.params?.value ?? 0),
            step: 0.05,
            onChange: (value) => {
              if (!Number.isFinite(value) || value === Number(node.params?.value)) return;
              snapshot(state);
              node.params = { ...(node.params || {}), value };
              render();
            },
          }),
        );
      } else if (node.type === 'texture') {
        const bound = typeof node.params?.src === 'string';
        inspector.appendChild(h('p', {
          class: 'muted tiny',
          text: bound ? 'Image bound to this node’s sampler.' : 'No image yet — the node samples white until you choose one.',
        }));
        inspector.appendChild(btn(bound ? 'Replace image…' : 'Choose image…', () => chooseTexture(node), { icon: '▣' }));
        if (bound) {
          inspector.appendChild(btn('Clear image', () => {
            snapshot(state);
            node.params = { ...(node.params || {}), src: null };
            render();
            pushGraphToScene();
          }, { icon: '×' }));
        }
        inspector.appendChild(
          slider({
            label: 'Brightness',
            min: 0,
            max: 4,
            step: 0.05,
            value: Number(node.params?.intensity ?? 1),
            onInput: (value) => {
              beginParam();
              node.params = { ...(node.params || {}), intensity: value };
              refreshCompile();
            },
            onChange: () => endParam(),
          }),
        );
      } else if (node.type === 'comment') {
        const members = Array.isArray(node.params?.members) ? node.params.members : [];
        inspector.appendChild(
          h(
            'label',
            { class: 'field' },
            h('span', { class: 'field-label', text: 'Note' }),
            h('textarea', {
              class: 'input graph-comment-input',
              rows: 3,
              value: node.params?.text || '',
              onchange: (event) => {
                const text = event.target.value;
                if (text === node.params?.text) return;
                snapshot(state);
                node.params = { ...(node.params || {}), text };
                render();
              },
            }),
          ),
        );
        inspector.appendChild(h('p', {
          class: 'muted tiny',
          text: members.length
            ? `Groups ${members.length} node${members.length === 1 ? '' : 's'}; dragging this comment moves them.`
            : 'Add a Comment with nodes selected to group them.',
        }));
        inspector.appendChild(
          slider({
            label: 'Width',
            min: 160,
            max: 900,
            step: 10,
            value: Number(node.params?.width ?? 260),
            format: (value) => `${Math.round(value)} px`,
            onInput: (value) => {
              beginParam();
              node.params = { ...(node.params || {}), width: value };
              const element = nodesLayer.querySelector(`[data-node-id="${node.id}"]`);
              if (element) element.style.width = `${value}px`;
            },
            onChange: () => endParam(),
          }),
        );
        inspector.appendChild(
          slider({
            label: 'Height',
            min: 90,
            max: 600,
            step: 10,
            value: Number(node.params?.height ?? 140),
            format: (value) => `${Math.round(value)} px`,
            onInput: (value) => {
              beginParam();
              node.params = { ...(node.params || {}), height: value };
              const element = nodesLayer.querySelector(`[data-node-id="${node.id}"]`);
              if (element) element.style.height = `${value}px`;
            },
            onChange: () => endParam(),
          }),
        );
        if (members.length) {
          inspector.appendChild(btn('Release members', () => {
            snapshot(state);
            node.params = { ...(node.params || {}), members: [] };
            render();
          }, { icon: '⇱' }));
        }
      } else {
        inspector.appendChild(h('p', { class: 'muted tiny', text: 'This node has no editable parameters; its value comes from the shader built-ins.' }));
      }
    }
    inspector.appendChild(
      slider({
        label: 'Graph opacity',
        min: 0.05,
        max: 1,
        step: 0.01,
        value: Number(state.graph.opacity ?? 1),
        onInput: (value) => {
          beginParam();
          state.graph.opacity = value;
          if (previewMaterial) previewMaterial.uniforms.uOpacity.value = value;
        },
        onChange: () => endParam(),
      }),
    );
  }

  function beginParam() {
    if (paramGesture) return;
    snapshot(state);
    paramGesture = true;
  }

  function endParam() {
    paramGesture = false;
    render();
    pushGraphToScene();
  }

  function updateSyncNote() {
    const count = countShaderInstances(state.graph.id, view.world);
    syncNote.dataset.syncCount = String(count);
    syncNote.textContent = count
      ? `${count} scene object${count === 1 ? ' uses' : 's use'} this graph — edits update all of them.`
      : 'No scene objects use this graph yet — apply it to the selection.';
  }

  /** Push the edited graph to every object that already uses its id. */
  function pushGraphToScene(label = 'Edit shader graph') {
    if (!previewValid) return 0;
    const result = updateShaderInstances(state.graph, { root: view.world });
    if (result.changed) commit(label);
    updateSyncNote();
    return result.changed;
  }

  function render() {
    renderPalette();
    renderEdges();
    renderNodes();
    renderInspector();
    refreshCompile();
    updateSyncNote();
    hint.textContent = graphStack.length ? HINT_SUBGRAPH : HINT_GRAPH;
  }

  function renderAssets(assets) {
    assetSelectHost.replaceChildren();
    const options = [{ value: '', label: assets.length ? 'Load a shader asset…' : 'No shader assets saved yet' }, ...assets.map((asset) => ({ value: asset.id, label: `${asset.name} · ${new Date(asset.createdAt).toLocaleDateString()}` }))];
    const field = selectField({
      label: 'Saved shader assets',
      value: '',
      options,
      onChange: async (id) => {
        if (!id) return;
        if (graphStack.length) {
          toast('Return to the parent graph before loading another graph.', 'error');
          return;
        }
        const asset = assets.find((entry) => entry.id === id);
        if (!asset) return;
        loadGraph(state, asset.payload.graph);
        state.graph.name = asset.payload.name || state.graph.name;
        nameInput().value = state.graph.name;
        render();
        toast(`Loaded shader “${asset.payload.name}”.`, 'success');
      },
    });
    assetSelectHost.appendChild(field);
  }

  async function refreshAssets() {
    try {
      renderAssets(await listAssets({ kind: 'shader' }));
    } catch (error) {
      assetSelectHost.replaceChildren(h('p', { class: 'muted tiny', text: `Library unavailable: ${error.message}` }));
    }
  }

  function doUndo() {
    if (!undo(state)) return;
    nameInput().value = state.graph.name || nameInput().value;
    render();
    pushGraphToScene('Undo shader graph edit');
  }

  function doRedo() {
    if (!redo(state)) return;
    nameInput().value = state.graph.name || nameInput().value;
    render();
    pushGraphToScene('Redo shader graph edit');
  }

  async function saveShader() {
    if (graphStack.length) {
      toast('Return to the parent graph before saving.', 'error');
      return;
    }
    const result = createShaderGraphAsset(state.graph, { name: nameInput().value.trim() || state.graph.name });
    if (!result.ok) {
      toast(result.message, 'error', 4200);
      return;
    }
    try {
      const saved = await saveAsset({ kind: 'shader', name: result.payload.name, payload: result.payload });
      state.graph.name = saved.name;
      nameInput().value = saved.name;
      toast(`Saved “${saved.name}” — apply it from the Library or this editor.`, 'success', 4200);
      refreshAssets();
    } catch (error) {
      toast(`Shader save failed: ${error.message}`, 'error', 4200);
    }
  }

  function applyToSelection() {
    if (graphStack.length) {
      toast('Return to the parent graph before applying.', 'error');
      return;
    }
    const root = app.selection[0];
    if (!root) {
      toast('Select a mesh or group in the scene first.', 'error');
      return;
    }
    const result = createShaderGraphAsset(state.graph, { name: nameInput().value.trim() || state.graph.name });
    if (!result.ok) {
      toast(result.message, 'error', 4200);
      return;
    }
    const applied = applyShaderAsset(root, result.payload);
    toast(applied.message, applied.ok ? 'success' : 'error', 4200);
    if (applied.ok) {
      commit('Apply shader graph');
      updateSyncNote();
    }
  }

  function loadFromSelection() {
    if (graphStack.length) {
      toast('Return to the parent graph before loading another graph.', 'error');
      return;
    }
    const mesh = findShaderMesh(app.selection[0]);
    const graph = graphFromMaterial(mesh?.material);
    if (!graph) {
      toast('The selection has no saved shader graph.', 'error');
      return;
    }
    loadGraph(state, graph);
    nameInput().value = state.graph.name || 'Shader graph';
    render();
    toast('Loaded the graph from the selected mesh.', 'success');
  }

  function chooseTexture(node) {
    openFilePicker({
      accept: 'image/*',
      onFiles: async (files) => {
        try {
          const dataUrl = await readTextureFile(files[0]);
          snapshot(state);
          node.params = { ...(node.params || {}), src: dataUrl };
          render();
          pushGraphToScene();
        } catch (error) {
          toast(`Texture failed: ${error.message}`, 'error', 4200);
        }
      },
    });
  }

  function startDrag(event, node) {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    // A drag moves the whole selection, not only the header that was grabbed,
    // and a comment drags the nodes it groups.
    const selected = state.selection.length
      ? state.graph.nodes.filter((entry) => state.selection.includes(entry.id))
      : [node];
    const moving = [...selected];
    const seen = new Set(moving.map((entry) => entry.id));
    const byId = new Map(state.graph.nodes.map((entry) => [entry.id, entry]));
    selected.forEach((entry) => {
      if (entry.type !== 'comment' || !Array.isArray(entry.params?.members)) return;
      entry.params.members.forEach((id) => {
        const member = byId.get(id);
        if (!member || seen.has(id)) return;
        seen.add(id);
        moving.push(member);
      });
    });
    const origins = moving.map((entry) => ({
      node: entry,
      x: entry.x,
      y: entry.y,
      element: nodesLayer.querySelector(`[data-node-id="${entry.id}"]`),
    }));
    let moved = false;
    const move = (moveEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      if (!moved) {
        snapshot(state);
        moved = true;
      }
      origins.forEach((entry) => {
        moveNode(state, entry.node.id, entry.x + dx, entry.y + dy);
        if (!entry.element) return;
        entry.element.style.left = `${entry.node.x}px`;
        entry.element.style.top = `${entry.node.y}px`;
      });
      renderEdges();
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      if (moved) render();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }

  function setupPreview() {
    try {
      previewRenderer = new THREE.WebGLRenderer({ canvas: previewCanvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
      previewRenderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      previewRenderer.setSize(PREVIEW_W, PREVIEW_H, false);
      // A driver GLSL error names a line; map it back to the node that emitted it.
      if (previewRenderer.debug) {
        previewRenderer.debug.onShaderError = (gl, program, vertexShader, fragmentShader) => {
          const compiled = { lineMap: previewMaterial?.userData?.shaderLineMap || [] };
          const log = gl.getShaderInfoLog(fragmentShader) || '';
          const entries = shaderErrorReport(compiled, log);
          const errors = describeShaderError(compiled, log) || ['The preview shader failed to compile.'];
          previewStatus.dataset.valid = 'false';
          previewStatus.textContent = entries.length
            ? `GLSL compile failed · ${entries[0].label || `line ${entries[0].line}`}`
            : 'GLSL compile failed';
          renderErrors({ ok: false, errors });
        };
      }
      previewScene = new THREE.Scene();
      previewCamera = new THREE.PerspectiveCamera(38, PREVIEW_W / PREVIEW_H, 0.1, 20);
      previewCamera.position.set(0, 0.25, 2.7);
      // A neutral backdrop keeps very transparent graphs readable in the preview.
      const backdrop = new THREE.Mesh(
        new THREE.CircleGeometry(2.8, 48),
        new THREE.MeshBasicMaterial({ color: '#1c242d' }),
      );
      backdrop.position.set(0, 0, -1.6);
      previewScene.add(backdrop);
      // A matte preview ball under the shader so low-alpha graphs still read as
      // a material instead of disappearing into the panel.
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.9, 48, 32),
        new THREE.MeshStandardMaterial({ color: '#3a4553', roughness: 0.85, metalness: 0.05 }),
      );
      previewScene.add(ball);
      previewAmbient = new THREE.AmbientLight('#8fa3b8', 0.6);
      previewKey = new THREE.DirectionalLight('#ffffff', 2.2);
      previewKey.position.set(2.2, 2.6, 2.4);
      previewScene.add(previewAmbient, previewKey);
      const geometry = new THREE.SphereGeometry(0.93, 48, 32);
      // Preview the colour output on an opaque ball; the material applied to the
      // scene keeps its own alpha/transparency.
      previewMaterial = buildShaderMaterial(state.graph, { transparent: false }) || new THREE.MeshStandardMaterial({ color: '#4fd1c5' });
      previewMesh = new THREE.Mesh(geometry, previewMaterial);
      previewScene.add(previewMesh);
      const started = performance.now();
      const animate = () => {
        raf = requestAnimationFrame(animate);
        const time = (performance.now() - started) / 1000;
        if (previewMaterial?.uniforms?.uTime) previewMaterial.uniforms.uTime.value = time;
        previewMesh.rotation.y = time * 0.35;
        previewStatus.dataset.time = time.toFixed(2);
        previewRenderer.render(previewScene, previewCamera);
      };
      animate();
    } catch (error) {
      previewStatus.textContent = `Preview unavailable: ${error.message}`;
      previewStatus.dataset.valid = 'false';
    }
  }

  setupPreview();
  render();
  refreshAssets();
  undoBtn.disabled = !canUndo(state);
  redoBtn.disabled = !canRedo(state);

  const overlay = openModal('Shader graph editor', root, {
    className: 'graph',
    onClose: () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (keyHandler) document.removeEventListener('keydown', keyHandler);
      keyHandler = null;
      previewMesh?.geometry?.dispose?.();
      previewMaterial?.dispose?.();
      previewMesh = null;
      previewMaterial = null;
      previewKey = null;
      previewAmbient = null;
      previewRenderer?.dispose?.();
      previewRenderer?.forceContextLoss?.();
      previewRenderer = null;
      previewScene = null;
      previewCamera = null;
    },
  });

  keyHandler = (event) => {
    if (!overlay.isConnected) return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const meta = event.metaKey || event.ctrlKey;
    if (meta && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) doRedo();
      else doUndo();
      return;
    }
    if (meta && event.key.toLowerCase() === 'c') {
      event.preventDefault();
      copySelection();
      return;
    }
    if (meta && event.key.toLowerCase() === 'v') {
      event.preventDefault();
      pasteClipboard();
      return;
    }
    if (event.key === 'Escape' && graphStack.length) {
      event.preventDefault();
      exitSubgraph();
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (!state.selection.length) return;
      event.preventDefault();
      const result = removeNodes(state, state.selection);
      if (!result.ok) toast(result.message, 'error');
      render();
      pushGraphToScene();
    }
  };
  document.addEventListener('keydown', keyHandler);
  nodeCanvas.focus?.();

  // Keep the canvas usable without making the modal body scroll as a whole.
  nodeCanvas.addEventListener('click', () => nodeCanvas.focus?.());
  return { state };
}
