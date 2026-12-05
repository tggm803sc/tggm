/**
 * Visual shader graph foundation.
 *
 * A graph is plain JSON: typed nodes, typed connections and one output. It is
 * validated (missing output, unknown socket, type mismatch, cycles) and compiled
 * to a real GLSL fragment shader. Graphs are saved inside the material's
 * userData and can be stored as reusable asset payloads.
 */
import * as THREE from 'three';

export const SHADER_GRAPH_FORMAT = 'tgg-shader-graph';
export const SHADER_GRAPH_VERSION = 1;

let graphIdCounter = 0;

/**
 * Stable identity and format stamp so every object using a graph can be found,
 * updated and validated as a versioned document.
 */
export function ensureGraphId(graph) {
  if (!graph) return null;
  if (!graph.id) {
    graphIdCounter += 1;
    graph.id = `graph_${Date.now().toString(36)}_${graphIdCounter}`;
  }
  graph.format = graph.format || SHADER_GRAPH_FORMAT;
  graph.version = graph.version ?? SHADER_GRAPH_VERSION;
  return graph.id;
}

const VERTEX = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying vec2 vUv;
  varying vec3 vPosition;
  void main() {
    vUv = uv;
    vPosition = position;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT_HEADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying vec2 vUv;
  varying vec3 vPosition;

  float tggHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float tggNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(tggHash(i), tggHash(i + vec2(1.0, 0.0)), f.x),
      mix(tggHash(i + vec2(0.0, 1.0)), tggHash(i + vec2(1.0, 1.0)), f.x),
      f.y);
  }
`;

/**
 * Node registry. `inputs` is socket → GLSL type; `emit` receives resolved input
 * expressions and returns the GLSL expression for the node value.
 */
const NODES = {
  uv: { label: 'UV', inputs: {}, outputs: { out: 'vec2' }, emit: () => 'vUv' },
  time: { label: 'Time', inputs: {}, outputs: { out: 'float' }, emit: () => 'uTime' },
  fresnel: {
    label: 'Fresnel',
    inputs: {},
    outputs: { out: 'float' },
    emit: () => 'pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.0)',
  },
  normal: {
    label: 'Normal',
    inputs: {},
    outputs: { out: 'vec3' },
    emit: () => 'normalize(vNormalW)',
  },
  noise: {
    label: 'Noise',
    inputs: { uv: 'vec2' },
    outputs: { out: 'float' },
    emit: (node, inputs) => `tggNoise((${inputs.uv || 'vUv'}) * ${num(node.params?.scale, 6)})`,
  },
  color: {
    label: 'Color',
    inputs: {},
    outputs: { out: 'vec3' },
    emit: (node) => {
      const color = new THREE.Color(node.params?.color || '#4fd1c5');
      return `vec3(${color.r.toFixed(4)}, ${color.g.toFixed(4)}, ${color.b.toFixed(4)}) * ${num(node.params?.intensity, 1)}`;
    },
  },
  constant: {
    label: 'Constant',
    inputs: {},
    outputs: { out: 'float' },
    emit: (node) => glslConstant(node),
  },
  texture: {
    label: 'Texture',
    note: 'image map',
    inputs: { uv: 'vec2' },
    outputs: { out: 'vec3' },
    emit: (node, inputs, context) => {
      const sampler = context?.sampler?.(node) || 'uTex0';
      return `texture2D(${sampler}, ${inputs.uv || 'vUv'}).rgb * ${num(node.params?.intensity, 1)}`;
    },
  },
  tint: {
    label: 'Tint',
    inputs: { color: 'vec3', amount: 'float' },
    outputs: { out: 'vec3' },
    emit: (node, inputs) => `(${inputs.color || 'vec3(1.0)'} * ${inputs.amount || '1.0'})`,
  },
  multiply: {
    label: 'Multiply',
    inputs: { a: 'float', b: 'float' },
    outputs: { out: 'float' },
    emit: (node, inputs) => `(${inputs.a || '1.0'} * ${inputs.b || '1.0'})`,
  },
  add: {
    label: 'Add',
    inputs: { a: 'float', b: 'float' },
    outputs: { out: 'float' },
    emit: (node, inputs) => `(${inputs.a || '0.0'} + ${inputs.b || '0.0'})`,
  },
  mix: {
    label: 'Mix',
    inputs: { a: 'vec3', b: 'vec3', t: 'float' },
    outputs: { out: 'vec3' },
    emit: (node, inputs) => `mix(${inputs.a || 'vec3(0.0)'}, ${inputs.b || 'vec3(1.0)'}, clamp(${inputs.t || '0.5'}, 0.0, 1.0))`,
  },
  output: {
    label: 'Output',
    inputs: { color: 'vec3', alpha: 'float' },
    outputs: {},
    emit: () => null,
  },
  // Subgraph-only: stands for one socket of the enclosing subgraph node. The
  // flatten pass binds it to the parent expression.
  input: {
    label: 'Input',
    internal: true,
    inputs: {},
    outputs: { out: 'float' },
    emit: () => null,
  },
  // A reusable nested graph. Its sockets come from the node's declaration and
  // the compile pass inlines the inner graph instead of emitting a call.
  subgraph: {
    label: 'Subgraph',
    note: 'nested graph',
    inputs: {},
    outputs: { out: 'vec3' },
    emit: () => null,
  },
  // Canvas-only annotation. It never reaches the shader, and with `members` it
  // acts as a movable group around the nodes it lists.
  comment: {
    label: 'Comment',
    note: 'note / group',
    inputs: {},
    outputs: {},
    emit: () => null,
  },
};

export const GLSL_TYPES = Object.freeze(['float', 'vec2', 'vec3']);

export const SHADER_NODE_TYPES = Object.entries(NODES)
  .filter(([, def]) => !def.internal)
  .map(([id, def]) => ({ id, label: def.label, note: def.note || '', inputs: def.inputs, outputs: def.outputs }));

export const SUBGRAPH_INPUT_NODE = Object.freeze({ id: 'input', label: 'Input', inputs: {}, outputs: { out: 'float' } });

function num(value, fallback) {
  const parsed = Number(value);
  // GLSL ES does not convert int literals in arithmetic, so `vec2 * 9` fails to
  // compile. Always emit a float literal, even for whole numbers.
  return (Number.isFinite(parsed) ? parsed : fallback).toFixed(6);
}

/** A Constant node emits a scalar broadcast to its declared socket type. */
function glslConstant(node) {
  const literal = num(node.params?.value, 0);
  const type = GLSL_TYPES.includes(node?.params?.type) ? node.params.type : 'float';
  return type === 'float' ? literal : `${type}(${literal})`;
}

export function subgraphPorts(node) {
  const ports = {};
  (Array.isArray(node?.params?.inputs) ? node.params.inputs : []).forEach((entry) => {
    if (entry && GLSL_TYPES.includes(entry.type)) ports[String(entry.name)] = entry.type;
  });
  return ports;
}

export function subgraphOutputType(node) {
  return node?.params?.outputType === 'float' ? 'float' : 'vec3';
}

export function subgraphInputsFromGraph(graph) {
  return (graph?.nodes || [])
    .filter((node) => node.type === 'input')
    .map((node) => ({ name: node.params?.name || '', type: node.params?.type || 'float' }));
}

/** Re-derive a subgraph node's sockets after its inner graph changed. */
export function syncSubgraphPorts(node) {
  if (!node?.params) return null;
  node.params.inputs = subgraphInputsFromGraph(node.params.graph);
  return node.params.inputs;
}

/** Node definitions are per-node for subgraphs and subgraph input nodes. */
export function nodeDefinition(type, node) {
  const def = NODES[type];
  if (!def) return null;
  if (type === 'subgraph') {
    return { ...def, inputs: subgraphPorts(node), outputs: { out: subgraphOutputType(node) } };
  }
  if (type === 'input' || type === 'constant') {
    const socketType = GLSL_TYPES.includes(node?.params?.type) ? node.params.type : 'float';
    return { ...def, outputs: { out: socketType } };
  }
  return def;
}

/* ------------------------------------------------------------------ *
 * Validation
 * ------------------------------------------------------------------ */

function validateSubgraphNode(node, errors) {
  const inner = node.params?.graph;
  if (!inner || !Array.isArray(inner.nodes) || !inner.nodes.length) {
    errors.push(`Subgraph “${node.id}” has no inner graph.`);
    return;
  }
  const declared = node.params?.inputs;
  if (declared != null && !Array.isArray(declared)) {
    errors.push(`Subgraph “${node.id}” inputs must be a list of { name, type }.`);
  }
  const ports = subgraphPorts(node);
  const seen = new Set();
  (Array.isArray(declared) ? declared : []).forEach((entry) => {
    const name = String(entry?.name ?? '');
    if (!name.trim()) errors.push(`Subgraph “${node.id}” has an input without a name.`);
    else if (seen.has(name)) errors.push(`Subgraph “${node.id}” repeats the input “${name}”.`);
    else seen.add(name);
    if (!GLSL_TYPES.includes(entry?.type)) {
      errors.push(`Subgraph “${node.id}” input “${name}” needs a GLSL type (${GLSL_TYPES.join(', ')}).`);
    }
  });
  const check = validateShaderGraph(inner, { allowInputs: true });
  check.errors.forEach((error) => errors.push(`Subgraph “${node.id}”: ${error}`));
  if (!check.ok) return;
  const innerInputs = inner.nodes.filter((entry) => entry.type === 'input');
  innerInputs.forEach((entry) => {
    const name = entry.params?.name;
    if (!ports[name]) errors.push(`Subgraph input node “${name}” is not declared by the node.`);
    else if (ports[name] !== entry.params?.type) {
      errors.push(`Subgraph input “${name}” is ${ports[name]} on the node but ${entry.params?.type} inside.`);
    }
  });
  Object.keys(ports).forEach((name) => {
    if (!innerInputs.some((entry) => entry.params?.name === name)) {
      errors.push(`Subgraph socket “${name}” has no input node inside.`);
    }
  });
  const output = inner.nodes.find((entry) => entry.type === 'output');
  if (subgraphOutputType(node) === 'float' && !(inner.edges || []).some((edge) => edge.to === output?.id && edge.toSocket === 'alpha')) {
    errors.push(`Subgraph “${node.id}” has a float output but its Output.alpha is not connected.`);
  }
}

export function validateShaderGraph(graph, { allowInputs = false } = {}) {
  const errors = [];
  if (!graph || !Array.isArray(graph.nodes) || !graph.nodes.length) {
    return { ok: false, errors: ['Shader graph has no nodes.'] };
  }
  if (graph.format != null && graph.format !== SHADER_GRAPH_FORMAT) {
    errors.push(`Unsupported shader graph format “${graph.format}”.`);
  }
  const version = Number(graph.version ?? SHADER_GRAPH_VERSION);
  if (!Number.isInteger(version) || version < 1) {
    errors.push(`Unsupported shader graph version “${graph.version}”.`);
  } else if (version > SHADER_GRAPH_VERSION) {
    errors.push(`This shader graph uses version ${version}; this studio supports version ${SHADER_GRAPH_VERSION}.`);
  }
  const byId = new Map();
  graph.nodes.forEach((node) => {
    if (!node?.id) errors.push('Every node needs an id.');
    else if (byId.has(node.id)) errors.push(`Duplicate node id “${node.id}”.`);
    else byId.set(node.id, node);
    if (!NODES[node?.type]) errors.push(`Unknown node type “${node?.type}”.`);
    else if (node.type === 'input' && !allowInputs) errors.push('Input nodes only belong inside a subgraph.');
    else if (node.type === 'subgraph') validateSubgraphNode(node, errors);
    else if (node.type === 'constant') {
      if (!Number.isFinite(Number(node.params?.value ?? 0))) {
        errors.push(`Constant “${node.id}” needs a numeric value.`);
      }
      if (node.params?.type != null && !GLSL_TYPES.includes(node.params.type)) {
        errors.push(`Constant “${node.id}” has an unknown type “${node.params.type}”.`);
      }
    } else if (node.type === 'texture' && node.params?.src != null) {
      if (typeof node.params.src !== 'string' || !node.params.src.startsWith('data:image/')) {
        errors.push(`Texture “${node.id}” needs an image data URL.`);
      }
    }
  });
  // Comments are annotations; they only need their text and member ids to line up.
  graph.nodes.forEach((node) => {
    if (node?.type !== 'comment') return;
    if (node.params?.text != null && typeof node.params.text !== 'string') {
      errors.push(`Comment “${node.id}” text must be a string.`);
    }
    const members = node.params?.members;
    if (members != null && !Array.isArray(members)) {
      errors.push(`Comment “${node.id}” members must be a list of node ids.`);
      return;
    }
    (members || []).forEach((id) => {
      if (id === node.id || !byId.has(id)) errors.push(`Comment “${node.id}” groups a missing node “${id}”.`);
    });
  });
  const outputs = graph.nodes.filter((node) => node.type === 'output');
  if (outputs.length !== 1) errors.push(`Graph needs exactly one Output node (found ${outputs.length}).`);

  const incoming = new Map();
  (graph.edges || []).forEach((edge) => {
    const from = byId.get(edge?.from);
    const to = byId.get(edge?.to);
    if (!from || !to) {
      errors.push('Connection references a missing node.');
      return;
    }
    const fromDef = nodeDefinition(from.type, from);
    const toDef = nodeDefinition(to.type, to);
    const fromSocket = edge.fromSocket || 'out';
    const toSocket = edge.toSocket;
    if (!fromDef?.outputs?.[fromSocket]) {
      errors.push(`“${from.type}” has no output “${fromSocket}”.`);
      return;
    }
    if (!toDef?.inputs || !(toSocket in toDef.inputs)) {
      errors.push(`“${to.type}” has no input “${toSocket}”.`);
      return;
    }
    if (toDef.inputs[toSocket] !== fromDef.outputs[fromSocket]) {
      errors.push(`Cannot connect ${fromDef.outputs[fromSocket]} to ${toDef.inputs[toSocket]} (${from.type} → ${to.type}.${toSocket}).`);
      return;
    }
    incoming.set(`${to.id}:${toSocket}`, from.id);
  });

  // Cycle detection over the connection graph.
  const visiting = new Set();
  const visited = new Set();
  const edgesByTarget = new Map();
  incoming.forEach((fromId, key) => {
    const toId = key.split(':')[0];
    if (!edgesByTarget.has(toId)) edgesByTarget.set(toId, []);
    edgesByTarget.get(toId).push(fromId);
  });
  const visit = (id) => {
    if (visiting.has(id)) return false;
    if (visited.has(id)) return true;
    visiting.add(id);
    const parents = edgesByTarget.get(id) || [];
    for (const parent of parents) {
      if (!visit(parent)) return false;
    }
    visiting.delete(id);
    visited.add(id);
    return true;
  };
  for (const node of graph.nodes) {
    if (!visit(node.id)) {
      errors.push('Shader graph has a cycle.');
      break;
    }
  }
  if (outputs.length === 1 && !incoming.has(`${outputs[0].id}:color`)) {
    errors.push('Output.color is not connected.');
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Graph migrations, keyed by the version they upgrade from. Version 0 is a
 * legacy graph with no format/version fields; version 1 is current.
 */
const SHADER_GRAPH_MIGRATIONS = new Map([
  [
    0,
    (graph) => ({
      ...graph,
      format: SHADER_GRAPH_FORMAT,
      version: 1,
      opacity: Number.isFinite(graph.opacity) ? graph.opacity : 1,
      edges: Array.isArray(graph.edges) ? graph.edges : [],
    }),
  ],
]);

export function migrateShaderGraph(input) {
  if (!input || typeof input !== 'object') return { ok: false, message: 'The shader graph payload is missing.', applied: [] };
  const graph = JSON.parse(JSON.stringify(input));
  const from = Number.isInteger(graph.version) ? graph.version : 0;
  const applied = [];
  let version = from;
  while (version < SHADER_GRAPH_VERSION) {
    const migrate = SHADER_GRAPH_MIGRATIONS.get(version);
    if (!migrate) return { ok: false, message: `No shader graph migration from version ${version}.`, from, applied };
    Object.assign(graph, migrate(graph));
    applied.push(version);
    const next = Number(graph.version);
    if (!Number.isInteger(next) || next <= version) {
      return { ok: false, message: `Shader graph migration from version ${version} did not advance the version.`, from, applied };
    }
    version = next;
  }
  graph.format = graph.format || SHADER_GRAPH_FORMAT;
  graph.version = SHADER_GRAPH_VERSION;
  const check = validateShaderGraph(graph);
  if (!check.ok) return { ok: false, message: check.errors[0], errors: check.errors, from, applied };
  return { ok: true, graph, from, to: SHADER_GRAPH_VERSION, applied };
}

/* ------------------------------------------------------------------ *
 * Compilation
 * ------------------------------------------------------------------ */

export function compileShaderGraph(graph) {
  const check = validateShaderGraph(graph);
  if (!check.ok) return { ok: false, errors: check.errors };

  const lines = [];
  // `lineOrigins[i]` explains which node produced `lines[i]`, so a GLSL compile
  // error reported by the driver can be attributed back to a node.
  const lineOrigins = [];
  // One sampler uniform per Texture node, named in traversal order so nested
  // graphs never collide on a node id.
  const samplers = [];
  const samplerName = (node, prefix) => {
    const key = `${prefix}${node.id}`;
    const found = samplers.find((entry) => entry.key === key);
    if (found) return found.name;
    const name = `uTex${samplers.length}`;
    samplers.push({ key, name, src: typeof node.params?.src === 'string' ? node.params.src : null });
    return name;
  };

  // Flatten pass: a nested graph is compiled inline, with its nodes prefixed by
  // the subgraph node id and its input nodes bound to the parent expressions.
  const emitGraph = (current, bindings, prefix) => {
    const byId = new Map(current.nodes.map((node) => [node.id, node]));
    const incoming = new Map();
    (current.edges || []).forEach((edge) => {
      incoming.set(`${edge.to}:${edge.toSocket || 'color'}`, edge.from);
    });
    const emitted = new Map();
    const visiting = new Set();

    const expressionFor = (node, socket) => {
      const sourceId = incoming.get(`${node.id}:${socket}`);
      if (!sourceId) return null;
      return emitNode(byId.get(sourceId));
    };

    const emitNode = (node) => {
      if (emitted.has(node.id)) return emitted.get(node.id);
      if (visiting.has(node.id)) throw new Error('cycle');
      visiting.add(node.id);
      let expression = null;
      if (node.type === 'input') {
        expression = bindings?.[node.params?.name] ?? null;
      } else if (node.type === 'subgraph') {
        const innerBindings = {};
        Object.keys(subgraphPorts(node)).forEach((socket) => {
          const bound = expressionFor(node, socket);
          if (bound) innerBindings[socket] = bound;
        });
        const inner = emitGraph(node.params.graph, innerBindings, `${prefix}${node.id}_`);
        expression = subgraphOutputType(node) === 'float' ? inner.alpha : inner.color;
      } else {
        const def = nodeDefinition(node.type, node);
        const inputs = {};
        Object.keys(def.inputs || {}).forEach((socket) => {
          const value = expressionFor(node, socket);
          if (value) inputs[socket] = value;
        });
        const value = def.emit(node, inputs, { sampler: (target) => samplerName(target, prefix) });
        if (value != null) {
          const name = `n_${prefix}${node.id}`.replace(/[^a-zA-Z0-9_]/g, '_');
          lines.push(`  ${def.outputs.out} ${name} = ${value};`);
          lineOrigins.push({ node, prefix });
          expression = name;
        }
      }
      visiting.delete(node.id);
      emitted.set(node.id, expression);
      return expression;
    };

    const output = current.nodes.find((node) => node.type === 'output');
    return {
      color: expressionFor(output, 'color') || 'vec3(0.0)',
      alpha: expressionFor(output, 'alpha') || '1.0',
    };
  };

  const result = emitGraph(graph, null, '');
  lines.push(`  gl_FragColor = vec4(${result.color}, clamp(${result.alpha}, 0.0, 1.0) * uOpacity);`);
  lineOrigins.push({ node: graph.nodes.find((node) => node.type === 'output'), prefix: '' });
  const declarations = samplers.map((entry) => `  uniform sampler2D ${entry.name};`).join('\n');
  const header = declarations ? `${FRAGMENT_HEADER}\n${declarations}` : FRAGMENT_HEADER;
  // Line 1 is the first header line; `void main() {` follows the header and the
  // emitted statements start on the next line.
  const firstStatementLine = header.split('\n').length + 2;
  const lineMap = lineOrigins.map(({ node, prefix }, index) => ({
    line: firstStatementLine + index,
    nodeId: node?.id || null,
    nodeType: node?.type || null,
    label: node ? nodeDefinition(node.type, node)?.label || node.type : null,
    scope: prefix || '',
  }));

  return {
    ok: true,
    errors: [],
    vertexShader: VERTEX,
    fragmentShader: `${header}\nvoid main() {\n${lines.join('\n')}\n}`,
    uniforms: { uTime: 0, uOpacity: Number(graph.opacity ?? 1) },
    textures: samplers.map(({ name, src }) => ({ name, src })),
    lineMap,
  };
}

/**
 * Attribute driver GLSL errors (`ERROR: 0:LINE: message`) to the node that
 * emitted the line. Returns one entry per reported error.
 */
export function shaderErrorReport(compiled, log) {
  const entries = [];
  const text = String(log || '');
  const pattern = /ERROR:\s*\d+:(\d+):\s*([^\n]*)/g;
  let match = pattern.exec(text);
  while (match) {
    const line = Number(match[1]);
    const origin = (compiled?.lineMap || []).find((entry) => entry.line === line);
    entries.push({
      line,
      message: match[2].trim(),
      nodeId: origin?.nodeId || null,
      label: origin?.label || null,
      scope: origin?.scope || '',
    });
    match = pattern.exec(text);
  }
  return entries;
}

/** Readable one-line descriptions for the shader editor and diagnostics. */
export function describeShaderError(compiled, log) {
  const entries = shaderErrorReport(compiled, log);
  if (!entries.length) return null;
  return entries.map((entry) =>
    `GLSL line ${entry.line}${entry.label ? ` · ${entry.label}${entry.scope ? ` in ${entry.scope}` : ''}` : ''}: ${entry.message}`,
  );
}

let whiteTexture = null;
const textureCache = new Map();
const TEXTURE_CACHE_LIMIT = 12;

/** One shared 1×1 white sampler for unbound Texture nodes. */
function whiteDataTexture() {
  if (!whiteTexture) {
    whiteTexture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    whiteTexture.needsUpdate = true;
  }
  return whiteTexture;
}

/**
 * Sampler uniforms are cached per source URL, so rebuilding a material (any
 * structural graph edit) reuses the decoded image instead of loading it again.
 * Every material gets its own uniform object; the texture behind it is shared.
 */
function textureUniform(src) {
  if (!src) return { value: whiteDataTexture() };
  let entry = textureCache.get(src);
  if (!entry) {
    entry = { texture: whiteDataTexture(), uniforms: new Set(), ready: false };
    textureCache.set(src, entry);
    if (textureCache.size > TEXTURE_CACHE_LIMIT) {
      // The new key is the newest, so the first key is always a different one.
      textureCache.delete(textureCache.keys().next().value);
    }
    loadTextureInto(entry, src);
  }
  const uniform = { value: entry.texture };
  entry.uniforms.add(uniform);
  return uniform;
}

function loadTextureInto(entry, src) {
  if (typeof document === 'undefined') return;
  new THREE.TextureLoader().load(src, (loaded) => {
    loaded.colorSpace = THREE.SRGBColorSpace;
    loaded.wrapS = THREE.RepeatWrapping;
    loaded.wrapT = THREE.RepeatWrapping;
    entry.texture = loaded;
    entry.ready = true;
    entry.uniforms.forEach((uniform) => {
      uniform.value = loaded;
    });
    // Later uniforms read the decoded texture straight from the entry, so the
    // in-flight references do not need to be kept alive.
    entry.uniforms.clear();
  });
}

/** Cache contents for diagnostics; `src` is truncated so reports stay small. */
export function shaderTextureCacheInfo() {
  return [...textureCache.entries()].map(([src, entry]) => ({
    src: src.slice(0, 48),
    ready: entry.ready,
    uniforms: entry.uniforms.size,
  }));
}

export function clearShaderTextureCache() {
  textureCache.clear();
}

/** Build a live ShaderMaterial from a graph. */
export function buildShaderMaterial(graph, { transparent = true, blending = 'normal', side = 'front' } = {}) {
  const compiled = compileShaderGraph(graph);
  if (!compiled.ok) return null;
  const material = new THREE.ShaderMaterial({
    vertexShader: compiled.vertexShader,
    fragmentShader: compiled.fragmentShader,
    transparent,
    depthWrite: !transparent,
    side: side === 'double' ? THREE.DoubleSide : THREE.FrontSide,
    blending: blending === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: compiled.uniforms.uOpacity },
      ...Object.fromEntries(compiled.textures.map((entry) => [entry.name, textureUniform(entry.src)])),
    },
  });
  material.name = graph.name || 'TGG Shader Graph';
  // Every live shader material carries an id so later edits can find it.
  const stored = JSON.parse(JSON.stringify(graph));
  ensureGraphId(stored);
  material.userData.shaderGraph = stored;
  // The driver's GLSL line numbers survive on the material for error mapping.
  material.userData.shaderLineMap = compiled.lineMap;
  return material;
}

/* ------------------------------------------------------------------ *
 * Reusable assets
 * ------------------------------------------------------------------ */

export function createShaderGraphAsset(graph, { name } = {}) {
  ensureGraphId(graph);
  const check = validateShaderGraph(graph);
  if (!check.ok) return { ok: false, message: `Shader graph is invalid: ${check.errors[0]}`, errors: check.errors };
  return {
    ok: true,
    payload: {
      format: SHADER_GRAPH_FORMAT,
      version: SHADER_GRAPH_VERSION,
      name: name || graph.name || 'Shader Graph',
      graph: JSON.parse(JSON.stringify(graph)),
    },
  };
}

export function validateShaderGraphAsset(payload) {
  if (!payload || payload.format !== SHADER_GRAPH_FORMAT) {
    return { ok: false, errors: ['This is not a TGG shader graph asset.'] };
  }
  const errors = [];
  const version = Number(payload.version ?? SHADER_GRAPH_VERSION);
  if (!Number.isInteger(version) || version < 1) {
    errors.push(`Unsupported shader graph asset version “${payload.version}”.`);
  } else if (version > SHADER_GRAPH_VERSION) {
    errors.push(`This shader graph asset uses version ${version}; this studio supports version ${SHADER_GRAPH_VERSION}.`);
  }
  errors.push(...validateShaderGraph(payload.graph).errors);
  return { ok: errors.length === 0, errors };
}

export function shaderFromAsset(payload) {
  const check = validateShaderGraphAsset(payload);
  if (!check.ok) return null;
  const migrated = migrateShaderGraph(payload.graph);
  if (!migrated.ok) return null;
  ensureGraphId(migrated.graph);
  const material = buildShaderMaterial(migrated.graph);
  if (material) material.name = payload.name || material.name;
  return material;
}

/** Nested pattern used by a fresh subgraph node: tint its colour input by an amount. */
export function starterSubgraph(name = 'Subgraph') {
  return {
    format: SHADER_GRAPH_FORMAT,
    version: SHADER_GRAPH_VERSION,
    name,
    nodes: [
      { id: 'in_color', type: 'input', params: { name: 'color', type: 'vec3' } },
      { id: 'in_amount', type: 'input', params: { name: 'amount', type: 'float' } },
      { id: 'tint', type: 'tint', params: {} },
      { id: 'out', type: 'output', params: {} },
    ],
    edges: [
      { from: 'in_color', to: 'tint', toSocket: 'color' },
      { from: 'in_amount', to: 'tint', toSocket: 'amount' },
      { from: 'tint', to: 'out', toSocket: 'color' },
    ],
  };
}

/** Default params for a subgraph node created from the editor palette. */
export function subgraphDefaults(name = 'Subgraph') {
  const graph = starterSubgraph(name);
  return { name, inputs: subgraphInputsFromGraph(graph), outputType: 'vec3', graph };
}

/** A small, valid graph used by the UI as a starting point. */
export function starterGraph(name = 'Energy Pulse') {
  return {
    name,
    opacity: 0.9,
    nodes: [
      { id: 'uv', type: 'uv', params: {} },
      { id: 'noise', type: 'noise', params: { scale: 9 } },
      { id: 'fres', type: 'fresnel', params: {} },
      { id: 'base', type: 'color', params: { color: '#4fd1c5', intensity: 1.2 } },
      { id: 'tint', type: 'tint', params: {} },
      { id: 'alpha', type: 'multiply', params: {} },
      { id: 'out', type: 'output', params: {} },
    ],
    edges: [
      { from: 'uv', to: 'noise', toSocket: 'uv' },
      { from: 'noise', to: 'tint', toSocket: 'amount' },
      { from: 'fres', to: 'alpha', toSocket: 'a' },
      { from: 'base', to: 'tint', toSocket: 'color' },
      { from: 'tint', to: 'out', toSocket: 'color' },
      { from: 'alpha', to: 'out', toSocket: 'alpha' },
    ],
  };
}

/** Apply a shader graph asset to every non-skinned mesh under `root`. */
export function applyShaderAsset(root, payload) {
  const material = shaderFromAsset(payload);
  if (!material) return { ok: false, message: 'That shader graph asset is invalid.', changed: 0 };
  const meshes = [];
  const visit = (object) => {
    if (!object) return;
    if (object.isMesh && !object.userData?.helper) meshes.push(object);
    object.children?.forEach(visit);
  };
  visit(root);
  const targets = meshes.filter((mesh) => !mesh.isSkinnedMesh);
  if (!targets.length) {
    return { ok: false, message: 'Skinned characters keep PBR materials — select a prop, scan mesh or terrain.', changed: 0 };
  }
  targets.forEach((mesh, index) => {
    // Do not dispose the replaced material: it may be shared with meshes outside
    // the selection, and undo rebuilds the scene from serialized descriptors.
    mesh.material = index === 0 ? material : material.clone();
  });
  return { ok: true, changed: targets.length, message: `Applied “${payload.name || 'shader'}” to ${targets.length} mesh${targets.length === 1 ? '' : 'es'}.` };
}

function collectGraphMaterials(root, graphId) {
  const matches = [];
  if (!root || !graphId) return matches;
  const visit = (object) => {
    if (!object) return;
    if (object.isMesh && !object.userData?.helper && object.material?.userData?.shaderGraph?.id === graphId) {
      matches.push({ mesh: object, material: object.material });
    }
    object.children?.forEach(visit);
  };
  visit(root);
  return matches;
}

export function countShaderInstances(graphId, root) {
  return collectGraphMaterials(root, graphId).length;
}

/**
 * Rebuild every material that uses `graph.id` from the edited graph. Existing
 * per-material flags and names are kept, and each object gets its own instance.
 */
export function updateShaderInstances(graph, { root } = {}) {
  if (!root || !graph?.id) return { ok: false, changed: 0, message: 'No matching scene graph.' };
  let changed = 0;
  collectGraphMaterials(root, graph.id).forEach(({ mesh, material }) => {
    const next = buildShaderMaterial(graph, {
      transparent: !!material.transparent,
      side: material.side === THREE.DoubleSide ? 'double' : 'front',
      blending: material.blending === THREE.AdditiveBlending ? 'additive' : 'normal',
    });
    if (!next) return;
    next.name = material.name;
    next.depthWrite = material.depthWrite;
    mesh.material = next;
    changed += 1;
  });
  return { ok: true, changed };
}

/** Extract the saved graph from a live shader material. */
export function graphFromMaterial(material) {
  const graph = material?.userData?.shaderGraph;
  if (!graph) return null;
  return JSON.parse(JSON.stringify(graph));
}
