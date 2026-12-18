/**
 * Geometry, texture, rig and format validation for the Forge.
 *
 * A successful export requires both a valid container header and a reopened
 * scene that passes this inspection. The UI never reports “exported” from the
 * exporter callback alone.
 */
import * as THREE from 'three';

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;

function textureDimensions(texture) {
  const image = texture?.image;
  if (!image) return null;
  const width = Number(image.width || image.videoWidth || 0);
  const height = Number(image.height || image.videoHeight || 0);
  if (!width || !height) return null;
  return { width, height };
}

function materialTextures(material, textures, textureInfo) {
  if (!material) return;
  const mapKeys = [
    'map',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'emissiveMap',
    'aoMap',
    'alphaMap',
    'bumpMap',
    'displacementMap',
    'clearcoatMap',
    'sheenColorMap',
  ];
  for (const key of mapKeys) {
    const texture = material[key];
    if (!texture) continue;
    if (!textures.has(texture.uuid)) {
      textures.add(texture.uuid);
      textureInfo.push({
        uuid: texture.uuid,
        name: texture.name || key,
        slot: key,
        dimensions: textureDimensions(texture),
        colorSpace: texture.colorSpace || '',
      });
    }
  }
}

function validateSkin(mesh) {
  const geometry = mesh.geometry;
  const skinIndex = geometry?.attributes?.skinIndex;
  const skinWeight = geometry?.attributes?.skinWeight;
  if (!skinIndex || !skinWeight) {
    return ['A SkinnedMesh has no skinIndex or skinWeight attribute.'];
  }
  let bad = 0;
  const count = Math.min(skinWeight.count, 100);
  for (let index = 0; index < count; index += 1) {
    const sum = skinWeight.getX(index)
      + skinWeight.getY(index)
      + skinWeight.getZ(index)
      + skinWeight.getW(index);
    if (!Number.isFinite(sum) || sum < 0.98 || sum > 1.02) bad += 1;
  }
  return bad ? [`${bad} sampled skin vertices have weights outside 0.98–1.02.`] : [];
}

/**
 * Inspect a live Three.js root. This is deliberately the same function used
 * before export and after reopening the exported bytes.
 */
export function inspectObject(root, { animations = [] } = {}) {
  if (!root?.isObject3D) {
    return {
      ok: false,
      issues: ['No Three.js root was supplied.'],
      errors: ['No Three.js root was supplied.'],
      warnings: [],
      stats: null,
    };
  }
  let meshes = 0;
  let vertices = 0;
  let triangles = 0;
  let materials = 0;
  let skinnedMeshes = 0;
  let joints = 0;
  let hasUv = true;
  let hasSkin = false;
  const issues = [];
  const warnings = [];
  const materialSet = new Set();
  const textureSet = new Set();
  const textureInfo = [];
  const jointNames = new Set();
  const meshNames = [];
  const skinIssues = [];

  root.traverse((node) => {
    if (node.isMesh) {
      meshes += 1;
      meshNames.push(node.name || `mesh-${meshes}`);
      const geometry = node.geometry;
      if (geometry?.attributes?.position) vertices += geometry.attributes.position.count;
      if (geometry) {
        const count = geometry.index ? geometry.index.count : geometry.attributes?.position?.count || 0;
        triangles += Math.floor(count / 3);
        if (!geometry.attributes?.uv) {
          hasUv = false;
          if (warnings.length < 12) warnings.push(`${node.name || 'mesh'} has no UV attribute.`);
        }
      }
      const list = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of list) {
        if (!material) continue;
        if (!materialSet.has(material.uuid)) {
          materialSet.add(material.uuid);
          materials += 1;
          materialTextures(material, textureSet, textureInfo);
        }
      }
      if (node.isSkinnedMesh) {
        skinnedMeshes += 1;
        hasSkin = true;
        skinIssues.push(...validateSkin(node).map((message) => `${node.name || 'skinned mesh'}: ${message}`));
      }
    }
    if (node.isBone || node.userData?.rigJoint) {
      joints += 1;
      if (node.name && jointNames.size < 200) jointNames.add(node.name);
    }
  });

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const finite = Number.isFinite(size.x) && Number.isFinite(size.y) && Number.isFinite(size.z);
  if (!box.isEmpty() && !finite) issues.push('The asset bounds are not finite.');
  if (meshes === 0) issues.push('The asset contains no meshes.');
  if (vertices === 0) issues.push('The asset contains no vertices.');
  if (triangles === 0) issues.push('The asset contains no triangles.');
  if (!finite || size.x <= 0 || size.y <= 0 || size.z <= 0) issues.push('The asset has no usable dimensions.');
  if (textureSet.size === 0) {
    warnings.push('No textures are attached. The asset is geometry-only and should be textured before delivery.');
  }
  if (!hasUv) warnings.push('At least one mesh has no UVs, so a texture cannot map correctly to it.');
  if (skinIssues.length) warnings.push(...skinIssues);

  const clips = Array.isArray(animations) ? animations : [];
  const animationInfo = clips.map((clip) => ({
    name: clip?.name || 'untitled',
    duration: Number(clip?.duration || 0),
    tracks: Array.isArray(clip?.tracks) ? clip.tracks.length : 0,
  }));

  // Node-rigged exports lose custom userData through glTF. Animation track
  // node names still identify the rig targets, so count those as joints too.
  for (const clip of clips) {
    for (const track of clip?.tracks || []) {
      const match = /^([^.\[]+)(?:[.\[]|$)/.exec(String(track?.name || ''));
      if (!match) continue;
      const nodeName = match[1];
      if (!root.getObjectByName(nodeName)) continue;
      if (!jointNames.has(nodeName) && jointNames.size < 200) {
        jointNames.add(nodeName);
        joints += 1;
      }
    }
  }

  const stats = {
    meshes,
    vertices,
    triangles,
    materials,
    textures: textureSet.size,
    textureInfo,
    animations: animationInfo,
    animationCount: animationInfo.length,
    joints,
    jointNames: [...jointNames],
    skinnedMeshes,
    hasSkin,
    hasUV: hasUv && meshes > 0,
    meshNames,
    dimensions: {
      x: Number((finite ? size.x : 0).toFixed(4)),
      y: Number((finite ? size.y : 0).toFixed(4)),
      z: Number((finite ? size.z : 0).toFixed(4)),
    },
    center: {
      x: Number((finite ? center.x : 0).toFixed(4)),
      y: Number((finite ? center.y : 0).toFixed(4)),
      z: Number((finite ? center.z : 0).toFixed(4)),
    },
    boundsMin: finite ? { x: box.min.x, y: box.min.y, z: box.min.z } : null,
    boundsMax: finite ? { x: box.max.x, y: box.max.y, z: box.max.z } : null,
  };

  return {
    ok: issues.length === 0,
    issues,
    errors: issues,
    warnings,
    stats,
    checkedAt: new Date().toISOString(),
  };
}

export function validateGLBHeader(buffer) {
  try {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (bytes.byteLength < 20) return { ok: false, issues: ['GLB is smaller than its required header.'] };
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = view.getUint32(0, true);
    const version = view.getUint32(4, true);
    const declaredLength = view.getUint32(8, true);
    const issues = [];
    if (magic !== GLB_MAGIC) issues.push('GLB magic is not “glTF”.');
    if (version !== 2) issues.push(`Expected GLB version 2, received ${version}.`);
    if (declaredLength !== bytes.byteLength) {
      issues.push(`Declared GLB length ${declaredLength} does not match the ${bytes.byteLength}-byte payload.`);
    }
    const chunkLength = view.getUint32(12, true);
    const chunkType = view.getUint32(16, true);
    if (chunkType !== CHUNK_JSON) issues.push('First GLB chunk is not JSON.');
    if (chunkLength <= 0 || 20 + chunkLength > bytes.byteLength) issues.push('GLB JSON chunk length is invalid.');
    let document = null;
    if (chunkLength > 0 && 20 + chunkLength <= bytes.byteLength) {
      const jsonBytes = bytes.slice(20, 20 + chunkLength);
      const text = new TextDecoder().decode(jsonBytes).replace(/\u0000+$/g, '').trim();
      try {
        document = JSON.parse(text);
      } catch (error) {
        issues.push(`GLB JSON chunk could not be parsed: ${error.message}`);
      }
    }
    if (document) issues.push(...validateGLTFDocument(document).issues);
    return {
      ok: issues.length === 0,
      version,
      length: declaredLength,
      issues,
      document,
    };
  } catch (error) {
    return { ok: false, issues: [`GLB header could not be read: ${error.message}`] };
  }
}

export function validateGLTFDocument(document) {
  const issues = [];
  if (!document || typeof document !== 'object') {
    return { ok: false, issues: ['glTF document is missing.'] };
  }
  if (document.asset?.version !== '2.0') {
    issues.push(`Expected glTF asset.version 2.0, received ${document.asset?.version || 'missing'}.`);
  }
  if (!Array.isArray(document.meshes) || document.meshes.length === 0) {
    issues.push('glTF document has no meshes.');
  }
  if (!Array.isArray(document.buffers) || document.buffers.length === 0) {
    issues.push('glTF document has no buffers.');
  }
  if (Array.isArray(document.buffers)) {
    for (const [index, buffer] of document.buffers.entries()) {
      if (!buffer.uri && !Number.isFinite(buffer.byteLength)) {
        issues.push(`glTF buffer ${index} has neither a URI nor a byteLength.`);
      }
    }
  }
  return {
    ok: issues.length === 0,
    issues,
    meshes: Array.isArray(document.meshes) ? document.meshes.length : 0,
    materials: Array.isArray(document.materials) ? document.materials.length : 0,
    textures: Array.isArray(document.textures) ? document.textures.length : 0,
    images: Array.isArray(document.images) ? document.images.length : 0,
    animations: Array.isArray(document.animations) ? document.animations.length : 0,
    skins: Array.isArray(document.skins) ? document.skins.length : 0,
  };
}

export function summarizeValidation(result) {
  if (!result?.stats) return 'No valid geometry was inspected.';
  const stats = result.stats;
  const dims = `${stats.dimensions.x} × ${stats.dimensions.y} × ${stats.dimensions.z} m`;
  return `${stats.meshes} mesh${stats.meshes === 1 ? '' : 'es'} · ${stats.triangles.toLocaleString()} tris · ${stats.materials} materials · ${stats.textures} textures · ${stats.animations.length} clips · ${dims}`;
}

export function formatBytes(bytes) {
  const value = Number(bytes || 0);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}
