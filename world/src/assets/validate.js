/**
 * Practical glTF/GLB and editable-asset validation.
 *
 * These checks are deliberately structural: they catch corrupt containers,
 * unsupported versions, dangling references, empty scenes and non-finite
 * geometry before a file reaches the viewport or an asset is persisted.
 */
import { inspectSkinWeights, validateRigDescriptor } from '../character/rig.js';

const GLB_MAGIC = 0x46546c67;
const GLB_JSON = 0x4e4f534a;
const GLB_BIN = 0x004e4942;
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const GLTF_OBJECT_LISTS = ['scenes', 'nodes', 'meshes', 'buffers', 'bufferViews', 'accessors',
  'materials', 'textures', 'images', 'samplers', 'cameras', 'skins', 'animations'];

function validateDocumentShape(doc) {
  if (!isRecord(doc)) return ['The glTF JSON must be an object.'];
  if (!isRecord(doc.asset)) return ['asset must be an object containing the glTF version.'];

  function list(owner, key, prefix = '', objects = true) {
    if (!Object.hasOwn(owner, key)) return null;
    const path = prefix + key;
    if (!Array.isArray(owner[key])) return `${path} must be an array.`;
    if (objects) {
      for (const [index, item] of owner[key].entries()) {
        if (!isRecord(item)) return `${path}[${index}] must be an object.`;
      }
    }
    return null;
  }

  for (const key of GLTF_OBJECT_LISTS) {
    const error = list(doc, key);
    if (error) return [error];
  }
  const nested = [
    ['scenes', 'nodes', false], ['nodes', 'children', false], ['skins', 'joints', false],
    ['meshes', 'primitives', true], ['animations', 'samplers', true], ['animations', 'channels', true],
  ];
  for (const [parent, key, objects] of nested) {
    for (const [index, item] of (doc[parent] || []).entries()) {
      const error = list(item, key, `${parent}[${index}].`, objects);
      if (error) return [error];
    }
  }
  for (const [i, mesh] of (doc.meshes || []).entries()) {
    for (const [j, primitive] of (mesh.primitives || []).entries()) {
      if (Object.hasOwn(primitive, 'attributes') && !isRecord(primitive.attributes)) {
        return [`meshes[${i}].primitives[${j}].attributes must be an object.`];
      }
    }
  }
  for (const key of ['buffers', 'images']) {
    for (const [index, resource] of (doc[key] || []).entries()) {
      if (Object.hasOwn(resource, 'uri') && typeof resource.uri !== 'string') {
        return [`${key}[${index}].uri must be a string.`];
      }
    }
  }
  return [];
}

function toBytes(input) {
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  return null;
}

function asDocument(input) {
  if (!input) return null;
  if (typeof input === 'string') {
    try {
      return JSON.parse(input);
    } catch {
      return null;
    }
  }
  if (typeof input === 'object') return input;
  return null;
}

function documentStats(doc) {
  const count = (value) => (Array.isArray(value) ? value.length : 0);
  let vertices = 0;
  let triangles = 0;
  (doc?.meshes || []).forEach((mesh) => {
    (mesh.primitives || []).forEach((primitive) => {
      const position = doc?.accessors?.[primitive.attributes?.POSITION];
      if (position?.count) vertices += position.count;
      const indices = doc?.accessors?.[primitive.indices];
      if (indices?.count) triangles += Math.round(indices.count / 3);
      else if (position?.count) triangles += Math.round(position.count / 3);
    });
  });
  return {
    vertices,
    triangles,
    version: doc?.asset?.version || '',
    generator: doc?.asset?.generator || '',
    scenes: count(doc?.scenes),
    nodes: count(doc?.nodes),
    meshes: count(doc?.meshes),
    materials: count(doc?.materials),
    textures: count(doc?.textures),
    images: count(doc?.images),
    animations: count(doc?.animations),
    skins: count(doc?.skins),
    accessors: count(doc?.accessors),
    buffers: count(doc?.buffers),
  };
}

function externalResources(doc) {
  const uris = [];
  const add = (entry) => {
    const uri = entry?.uri;
    if (uri && !String(uri).startsWith('data:')) uris.push(String(uri));
  };
  (doc?.buffers || []).forEach(add);
  (doc?.images || []).forEach(add);
  return [...new Set(uris)];
}

function validateDocument(doc, { container = 'gltf', binChunk = 0 } = {}) {
  const errors = [];
  const warnings = [];
  const shapeErrors = validateDocumentShape(doc);
  if (shapeErrors.length) {
    return { ok: false, container, errors: shapeErrors, warnings, external: [], stats: documentStats(null) };
  }
  if (String(doc.asset?.version || '') !== '2.0') {
    errors.push(`Unsupported glTF version "${doc.asset?.version || 'missing'}"; version 2.0 is required.`);
  }
  if (!Array.isArray(doc.scenes) || !doc.scenes.length) warnings.push('No scenes are declared.');
  if (!Array.isArray(doc.nodes) || !doc.nodes.length) warnings.push('No nodes are declared.');
  if (!Array.isArray(doc.meshes) || !doc.meshes.length) warnings.push('No meshes are declared.');
  if (!Array.isArray(doc.buffers) || !doc.buffers.length) warnings.push('No buffers are declared.');
  if (container === 'glb' && !binChunk) warnings.push('The GLB has no BIN chunk; geometry buffers may be missing.');

  const nodeCount = doc.nodes?.length || 0;
  (doc.scenes || []).forEach((scene, index) => {
    (scene.nodes || []).forEach((nodeIndex) => {
      if (!Number.isInteger(nodeIndex) || nodeIndex < 0 || nodeIndex >= nodeCount) {
        errors.push(`Scene ${index} references missing node ${nodeIndex}.`);
      }
    });
  });
  (doc.nodes || []).forEach((node, index) => {
    if (node.mesh != null && (!Number.isInteger(node.mesh) || node.mesh < 0 || node.mesh >= (doc.meshes?.length || 0))) {
      errors.push(`Node ${index} references missing mesh ${node.mesh}.`);
    }
    if (node.skin != null && (!Number.isInteger(node.skin) || node.skin < 0 || node.skin >= (doc.skins?.length || 0))) {
      errors.push(`Node ${index} references missing skin ${node.skin}.`);
    }
  });
  (doc.skins || []).forEach((skin, index) => {
    if (!Array.isArray(skin.joints) || !skin.joints.length) {
      errors.push(`Skin ${index} has no joints.`);
      return;
    }
    skin.joints.forEach((joint) => {
      if (!Number.isInteger(joint) || joint < 0 || joint >= nodeCount) {
        errors.push(`Skin ${index} references missing joint node ${joint}.`);
      }
    });
    if (skin.inverseBindMatrices != null) {
      const accessor = doc.accessors?.[skin.inverseBindMatrices];
      if (!accessor) errors.push(`Skin ${index} references missing inverseBindMatrices accessor.`);
      else if (accessor.type !== 'MAT4' || accessor.count !== skin.joints.length) {
        errors.push(`Skin ${index} inverseBindMatrices must be MAT4 with one matrix per joint.`);
      }
    }
    if (skin.skeleton != null && (skin.skeleton < 0 || skin.skeleton >= nodeCount)) {
      errors.push(`Skin ${index} references missing skeleton node ${skin.skeleton}.`);
    }
  });
  (doc.animations || []).forEach((animation, index) => {
    if (!Array.isArray(animation.channels) || !animation.channels.length) {
      warnings.push(`Animation ${index} has no channels.`);
    }
    if (!Array.isArray(animation.samplers) || !animation.samplers.length) {
      errors.push(`Animation ${index} has no samplers.`);
    }
    (animation.samplers || []).forEach((sampler, samplerIndex) => {
      const input = doc.accessors?.[sampler.input];
      const output = doc.accessors?.[sampler.output];
      if (!input || !Number.isFinite(input.count)) errors.push(`Animation ${index} sampler ${samplerIndex} has no input accessor.`);
      if (!output) errors.push(`Animation ${index} sampler ${samplerIndex} has no output accessor.`);
    });
    (animation.channels || []).forEach((channel, channelIndex) => {
      if (!Number.isInteger(channel.sampler) || channel.sampler < 0 || channel.sampler >= (animation.samplers?.length || 0)) {
        errors.push(`Animation ${index} channel ${channelIndex} references a missing sampler.`);
      }
      if (!Number.isInteger(channel.target?.node) || channel.target.node < 0 || channel.target.node >= nodeCount) {
        errors.push(`Animation ${index} channel ${channelIndex} targets a missing node.`);
      }
      if (!['translation', 'rotation', 'scale', 'weights'].includes(channel.target?.path)) {
        errors.push(`Animation ${index} channel ${channelIndex} has unsupported path "${channel.target?.path}".`);
      }
    });
  });
  (doc.meshes || []).forEach((mesh, index) => {
    (mesh.primitives || []).forEach((primitive, primitiveIndex) => {
      if (!primitive.attributes || primitive.attributes.POSITION == null) {
        errors.push(`Mesh ${index} primitive ${primitiveIndex} has no POSITION attribute.`);
      }
      Object.values(primitive.attributes || {}).forEach((accessorIndex) => {
        if (!Number.isInteger(accessorIndex) || accessorIndex < 0 || accessorIndex >= (doc.accessors?.length || 0)) {
          errors.push(`Mesh ${index} references missing accessor ${accessorIndex}.`);
        }
      });
      if (primitive.indices != null && (primitive.indices < 0 || primitive.indices >= (doc.accessors?.length || 0))) {
        errors.push(`Mesh ${index} references missing index accessor ${primitive.indices}.`);
      }
    });
  });

  const external = externalResources(doc);
  if (external.length) {
    warnings.push(`External resources are not embedded: ${external.slice(0, 4).join(', ')}${external.length > 4 ? '…' : ''}.`);
  }

  return {
    ok: errors.length === 0,
    container,
    errors,
    warnings,
    external,
    stats: documentStats(doc),
    doc,
  };
}

/** Validate a .gltf JSON document or string. */
export function validateGLTF(input) {
  const doc = asDocument(input);
  if (!doc) {
    return { ok: false, container: 'gltf', errors: ['The .gltf file is not valid JSON.'], warnings: [], external: [], stats: documentStats(null) };
  }
  return validateDocument(doc, { container: 'gltf' });
}

/** Validate a binary GLB container, including its JSON and BIN chunks. */
export function validateGLBBuffer(input) {
  const bytes = toBytes(input);
  if (!bytes || bytes.byteLength < 20) {
    return { ok: false, container: 'glb', errors: ['The GLB file is too small to be a valid binary glTF asset.'], warnings: [], external: [], stats: documentStats(null) };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const declaredLength = view.getUint32(8, true);
  const errors = [];
  const warnings = [];
  if (magic !== GLB_MAGIC) errors.push('Not a GLB file (invalid magic header).');
  if (version !== 2) errors.push(`Unsupported GLB container version ${version}; version 2 is required.`);
  if (declaredLength !== bytes.byteLength) errors.push(`GLB length mismatch: header says ${declaredLength} bytes, received ${bytes.byteLength}.`);

  let offset = 12;
  let json = null;
  let binChunk = 0;
  let chunkIndex = 0;
  while (offset + 8 <= bytes.byteLength) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkLength;
    if (dataEnd > bytes.byteLength) {
      errors.push(`Chunk ${chunkIndex} extends past the end of the file.`);
      break;
    }
    if (chunkType === GLB_JSON) {
      if (json) errors.push('The GLB contains more than one JSON chunk.');
      else {
        try {
          json = JSON.parse(new TextDecoder().decode(bytes.subarray(dataStart, dataEnd)).replace(/\0+$/, '').trim());
        } catch (err) {
          errors.push(`The GLB JSON chunk is invalid: ${err.message}`);
        }
      }
    } else if (chunkType === GLB_BIN) {
      binChunk += chunkLength;
    } else {
      warnings.push(`Unknown GLB chunk type 0x${chunkType.toString(16)} ignored.`);
    }
    offset = dataEnd + (chunkLength % 4 === 0 ? 0 : 4 - (chunkLength % 4));
    chunkIndex += 1;
  }
  if (!json) errors.push('The GLB has no JSON chunk.');
  const documentResult = json ? validateDocument(json, { container: 'glb', binChunk }) : null;

  if (documentResult) {
    errors.push(...documentResult.errors);
    warnings.push(...documentResult.warnings);
  }
  return {
    ok: errors.length === 0,
    container: 'glb',
    errors,
    warnings,
    external: documentResult?.external || [],
    stats: { ...(documentResult?.stats || documentStats(json)), binBytes: binChunk },
    doc: json,
  };
}

export const GLTF_EXTENSIONS = Object.freeze({
  clearcoat: 'KHR_materials_clearcoat',
  transmission: 'KHR_materials_transmission',
  anisotropy: 'KHR_materials_anisotropy',
  emissiveStrength: 'KHR_materials_emissive_strength',
  lights: 'KHR_lights_punctual',
});

/**
 * Which glTF extensions a live selection needs and which features have no glTF
 * representation at all. Used by the validation panel and the GLB export report.
 */
export function assetExtensionReport(root) {
  const used = new Map();
  const unsupported = [];
  const mark = (id, detail) => {
    if (!used.has(id)) used.set(id, { id, detail });
  };
  const addUnsupported = (object, feature, reason) => {
    unsupported.push({ object: object || 'unnamed object', feature, reason });
  };
  if (!root) {
    return { extensions: [], required: [], unsupported: [], warnings: [], count: 0, supported: true };
  }
  root.traverse?.((node) => {
    if (!node || node.userData?.helper) return;
    if (node.isLight) mark(GLTF_EXTENSIONS.lights, node.type);
    if (node.isPoints) addUnsupported(node.name, 'Points geometry', 'glTF points are not exported by the studio GLB path.');
    if (!node.isMesh && !node.isSkinnedMesh) return;
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    materials.forEach((material) => {
      if (!material) return;
      if (material.isShaderMaterial) {
        addUnsupported(node.name, 'Custom shader material', 'No glTF extension represents it; export substitutes a PBR fallback.');
        return;
      }
      if (material.clearcoat > 0) mark(GLTF_EXTENSIONS.clearcoat, `clearcoat ${material.clearcoat}`);
      if (material.transmission > 0) mark(GLTF_EXTENSIONS.transmission, `transmission ${material.transmission}`);
      if (material.anisotropy > 0) mark(GLTF_EXTENSIONS.anisotropy, `anisotropy ${material.anisotropy}`);
      if ((material.emissiveIntensity ?? 1) > 1) {
        mark(GLTF_EXTENSIONS.emissiveStrength, `emissive intensity ${material.emissiveIntensity}`);
      }
    });
  });
  const extensions = [...used.values()];
  return {
    extensions,
    required: extensions.map((entry) => entry.id),
    unsupported,
    warnings: unsupported.map((entry) => `“${entry.object}” ${entry.feature}: ${entry.reason}`),
    count: extensions.length,
    supported: unsupported.length === 0,
  };
}

/** Validate live Three.js objects before an exchange export. */
export function validateObject3D(root) {
  const errors = [];
  const warnings = [];
  const stats = {
    nodes: 0,
    meshes: 0,
    points: 0,
    lights: 0,
    skinned: 0,
    bones: 0,
    vertices: 0,
    triangles: 0,
    materials: 0,
    textures: 0,
  };
  if (!root) {
    return { ok: false, errors: ['Nothing is selected for validation.'], warnings, stats };
  }
  root.traverse((node) => {
    if (!node || node.userData?.helper) return;
    stats.nodes += 1;
    if (node.isLight) stats.lights += 1;
    if (node.isPoints) stats.points += 1;
    if (!node.isMesh && !node.isSkinnedMesh) return;
    stats.meshes += 1;
    if (node.isSkinnedMesh) {
      stats.skinned += 1;
      stats.bones += node.skeleton?.bones?.length || 0;
      if (!node.skeleton?.bones?.length) {
        errors.push(`Skinned mesh "${node.name || 'Mesh'}" has no skeleton bones.`);
      } else {
        const skin = inspectSkinWeights(node, node.skeleton.bones.length);
        if (!skin.ok) errors.push(`Skinned mesh "${node.name || 'Mesh'}": ${skin.errors[0]}`);
        skin.warnings.forEach((warning) => warnings.push(`Skinned mesh "${node.name || 'Mesh'}": ${warning}`));
      }
    }
    const position = node.geometry?.attributes?.position;
    if (!position) {
      errors.push(`"${node.name || 'Mesh'}" has no position attribute.`);
      return;
    }
    stats.vertices += position.count;
    stats.triangles += node.geometry.index ? Math.round(node.geometry.index.count / 3) : Math.round(position.count / 3);
    const sampleStep = Math.max(1, Math.floor(position.count / 5000));
    for (let i = 0; i < position.count; i += sampleStep) {
      if (!Number.isFinite(position.getX(i)) || !Number.isFinite(position.getY(i)) || !Number.isFinite(position.getZ(i))) {
        errors.push(`"${node.name || 'Mesh'}" contains non-finite geometry.`);
        break;
      }
    }
    node.geometry.computeBoundingBox?.();
    const box = node.geometry.boundingBox;
    if (box && (!Number.isFinite(box.min.x) || !Number.isFinite(box.max.x))) {
      errors.push(`"${node.name || 'Mesh'}" has an invalid bounding box.`);
    }
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    stats.materials += materials.length;
    if (!materials.length) warnings.push(`"${node.name || 'Mesh'}" has no material.`);
    materials.forEach((material) => {
      Object.keys(material || {}).forEach((key) => {
        if (material[key]?.isTexture) stats.textures += 1;
      });
    });
  });
  if (!stats.meshes && !stats.points) errors.push('The selection contains no mesh or point geometry.');
  if (stats.meshes > 0 && !stats.vertices) errors.push('The selection has no vertices.');
  return { ok: errors.length === 0, errors, warnings, stats, extensions: assetExtensionReport(root) };
}

/** Validate serialized editable assets used by the shared library. */
export function validateAssetPayload(payload) {
  const errors = [];
  const warnings = [];
  if (!payload || typeof payload !== 'object') {
    return { ok: false, errors: ['The asset payload is missing.'], warnings };
  }
  if (payload.type === 'mesh') {
    if (!payload.geometry) errors.push('Mesh assets need geometry data.');
    if (!payload.material) warnings.push('This mesh has no material; a studio default will be used.');
  } else if (payload.type === 'group' || payload.type === 'character' || payload.type === 'vfx' || payload.type === 'light') {
    // These types are valid by shape; character parameters are checked below.
  } else if (payload.type === 'clip' || Array.isArray(payload.tracks)) {
    if (!Number.isFinite(payload.duration) || payload.duration <= 0) errors.push('Clips need a positive duration.');
    if (!Array.isArray(payload.tracks)) errors.push('Clips need a tracks array.');
  } else if (payload.type === 'film' || Array.isArray(payload.shots)) {
    if (!Array.isArray(payload.shots) || !payload.shots.length) errors.push('Films need at least one shot.');
  } else if (!payload.format && !payload.kind) {
    warnings.push('The payload has no recognizable asset type.');
  }
  if (payload.type === 'character') {
    if (!payload.params) errors.push('Character assets need parameters.');
    if (payload.rig) {
      const rig = validateRigDescriptor(payload.rig);
      errors.push(...rig.errors.map((error) => `Character rig: ${error}`));
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

export function formatValidation(result, { includeWarnings = true } = {}) {
  if (!result) return 'No validation report.';
  if (!result.ok) {
    const detail = result.errors?.[0] || 'Unknown asset error.';
    return `Invalid asset: ${detail}`;
  }
  const s = result.stats || {};
  const parts = [];
  if (s.meshes != null) parts.push(`${s.meshes} mesh${s.meshes === 1 ? '' : 'es'}`);
  if (s.vertices != null) parts.push(`${Number(s.vertices).toLocaleString()} verts`);
  if (s.animations) parts.push(`${s.animations} animation${s.animations === 1 ? '' : 's'}`);
  if (s.skins) parts.push(`${s.skins} skin${s.skins === 1 ? '' : 's'}`);
  if (s.textures) parts.push(`${s.textures} texture${s.textures === 1 ? '' : 's'}`);
  if (s.binBytes) parts.push(`${(s.binBytes / 1024).toFixed(1)} KiB binary`);
  const summary = parts.length ? parts.join(' · ') : 'Valid asset';
  if (includeWarnings && result.warnings?.length) return `${summary} · ${result.warnings[0]}`;
  return summary;
}
