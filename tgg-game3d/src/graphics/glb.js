// GLB (glTF Binary) inspection and validation.
//
// The game retains its procedural baseline while authored GLBs are introduced
// through a validated runtime path. A model is checked for structure, cost and
// unsupported extensions before it reaches the renderer, with no WebGL required.
//
// It deliberately parses the container itself instead of trusting a loader: a
// malformed file that reaches three's GLTFLoader fails deep inside a promise, and
// a 40 MB asset fails by freezing the tab.

const MAGIC = 0x46546c67; // 'glTF' little-endian
const VERSION = 2;
const JSON_CHUNK = 0x4e4f534a; // 'JSON'
const BIN_CHUNK = 0x004e4942; // 'BIN\0'

export const GLB_LIMITS = {
  bytes: 8 * 1024 * 1024,
  triangles: 300000,
  materials: 24,
  images: 16,
  drawCalls: 40,
  maxImageDimension: 4096,
  maxImagePixels: 16 * 1024 * 1024,
};

// Extensions the runtime can honour, either natively in three.js or because the
// material work here already uses the same features.
const SUPPORTED_EXTENSIONS = new Set([
  'KHR_materials_clearcoat',
  'KHR_materials_ior',
  'KHR_materials_emissive_strength',
  'KHR_materials_unlit',
  'KHR_materials_specular',
  'KHR_materials_sheen',
  'KHR_texture_transform',
  'KHR_mesh_quantization',
  'EXT_texture_webp',
]);

// Compression needs a decoder shipped with the build. Without it the file loads as
// an empty mesh, which is worse than refusing it.
const DECODER_EXTENSIONS = new Set([
  'KHR_draco_mesh_compression',
  'EXT_meshopt_compression',
  'KHR_texture_basisu',
]);

export class GLBError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GLBError';
  }
}

function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  throw new GLBError('validateGLB expects an ArrayBuffer or a typed array');
}

// Returns the parsed JSON chunk and binary chunk, or throws with a readable reason.
export function parseGLB(input) {
  const bytes = toBytes(input);
  if (bytes.byteLength < 20) throw new GLBError('file is too small to be a GLB');

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== MAGIC) throw new GLBError('not a GLB: missing glTF magic');

  const version = view.getUint32(4, true);
  if (version !== VERSION) throw new GLBError(`unsupported glTF container version ${version}`);

  const declared = view.getUint32(8, true);
  if (declared !== bytes.byteLength) {
    throw new GLBError(`header length ${declared} does not match ${bytes.byteLength} bytes`);
  }

  let offset = 12;
  let json = null;
  let bin = null;
  while (offset + 8 <= bytes.byteLength) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + chunkLength;
    if (end > bytes.byteLength) throw new GLBError('chunk runs past the end of the file');

    if (chunkType === JSON_CHUNK) {
      const text = new TextDecoder().decode(bytes.subarray(start, end)).replace(/\0+$/, '').trim();
      try {
        json = JSON.parse(text);
      } catch (error) {
        throw new GLBError(`JSON chunk is not valid JSON: ${error.message}`);
      }
    } else if (chunkType === BIN_CHUNK) {
      bin = bytes.subarray(start, end);
    }
    // Chunks are padded to 4-byte boundaries.
    offset = end + ((4 - (chunkLength % 4)) % 4);
  }

  if (!json) throw new GLBError('no JSON chunk found');
  return { json, bin, version, bytes: bytes.byteLength };
}

// Triangle count for one mesh primitive, respecting indices and draw mode.
function primitiveTriangles(json, primitive) {
  const mode = primitive.mode ?? 4;
  if (mode !== 4) return 0; // only TRIANGLES is budgeted; strips/fans are rare
  if (primitive.indices != null) {
    const accessor = json.accessors?.[primitive.indices];
    if (!accessor) return 0;
    return Math.floor(accessor.count / 3);
  }
  const position = primitive.attributes?.POSITION;
  if (position == null) return 0;
  const accessor = json.accessors?.[position];
  return accessor ? Math.floor(accessor.count / 3) : 0;
}

export function measureGLB(json) {
  const meshes = json.meshes ?? [];
  const primitiveCounts = meshes.map((mesh) => (mesh.primitives ?? []).length);
  const trianglesPerMesh = meshes.map((mesh) =>
    (mesh.primitives ?? []).reduce((sum, primitive) => sum + primitiveTriangles(json, primitive), 0));
  const primitives = primitiveCounts.reduce((sum, count) => sum + count, 0);
  const uniqueMeshTriangles = trianglesPerMesh.reduce((sum, count) => sum + count, 0);
  const nodes = json.nodes ?? [];
  // A mesh referenced by several nodes is rendered several times. Budget the
  // scene instances, not only the unique mesh definitions in the GLB.
  const hasMeshInstances = nodes.some((node) => Number.isInteger(node.mesh));
  let triangles = uniqueMeshTriangles;
  let drawCallsEstimate = primitives;
  if (hasMeshInstances) {
    triangles = 0;
    drawCallsEstimate = 0;
    for (const node of nodes) {
      if (!Number.isInteger(node.mesh) || !meshes[node.mesh]) continue;
      triangles += trianglesPerMesh[node.mesh];
      drawCallsEstimate += primitiveCounts[node.mesh];
    }
  }
  return {
    meshes: meshes.length,
    primitives,
    triangles,
    nodes: nodes.length,
    materials: (json.materials ?? []).length,
    images: (json.images ?? []).length,
    textures: (json.textures ?? []).length,
    animations: (json.animations ?? []).length,
    drawCallsEstimate,
  };
}


function imageDimensions(bytes) {
  if (!bytes || bytes.length < 12) return null;
  const u8 = (i) => bytes[i];
  const ascii = (i, value) => value.split('').every((char, offset) => u8(i + offset) === char.charCodeAt(0));
  if (ascii(0, '\x89PNG\r\n\x1a\n') && bytes.length >= 24) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16, false), height: view.getUint32(20, false), format: 'png' };
  }
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) {
    if (ascii(12, 'VP8X') && bytes.length >= 30) {
      return { width: 1 + u8(24) + (u8(25) << 8) + (u8(26) << 16), height: 1 + u8(27) + (u8(28) << 8) + (u8(29) << 16), format: 'webp' };
    }
    if (ascii(12, 'VP8 ') && bytes.length >= 30 &&
        u8(23) === 0x9d && u8(24) === 0x01 && u8(25) === 0x2a) {
      return {
        width: ((u8(27) & 0x3f) << 8) | u8(26),
        height: ((u8(29) & 0x3f) << 8) | u8(28),
        format: 'webp',
      };
    }
    if (ascii(12, 'VP8L') && bytes.length >= 25 && u8(20) === 0x2f) {
      const b1 = u8(21), b2 = u8(22), b3 = u8(23), b4 = u8(24);
      return {
        width: 1 + b1 + ((b2 & 0x3f) << 8),
        height: 1 + ((b2 >> 6) & 0x03) + (b3 << 2) + ((b4 & 0x0f) << 10),
        format: 'webp',
      };
    }
    return null;
  }
  if (u8(0) !== 0xff || u8(1) !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (u8(offset) !== 0xff) { offset += 1; continue; }
    const marker = u8(offset + 1);
    offset += 2;
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) break;
    const length = (u8(offset) << 8) | u8(offset + 1);
    if (length < 2 || offset + length > bytes.length) break;
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker) && length >= 7) {
      return { height: (u8(offset + 3) << 8) | u8(offset + 4), width: (u8(offset + 5) << 8) | u8(offset + 6), format: 'jpeg' };
    }
    offset += length;
  }
  return null;
}

function inspectEmbeddedImages(json, bin) {
  return (json.images ?? []).map((image) => {
    const view = Number.isInteger(image.bufferView) ? json.bufferViews?.[image.bufferView] : null;
    if (!view || !bin) return null;
    const start = view.byteOffset ?? 0;
    const end = start + view.byteLength;
    if (start < 0 || end > bin.byteLength || end < start) return null;
    return imageDimensions(bin.subarray(start, end));
  });
}

// Full check. Never throws for bad content: callers get errors and warnings, so a
// studio report can show every problem in a file at once instead of one at a time.
export function validateGLB(input, limits = GLB_LIMITS) {
  const errors = [];
  const warnings = [];
  let stats = null;
  let used = [];

  try {
    const { json, bin, bytes } = parseGLB(input);
    used = [...(json.extensionsUsed ?? [])];

    if (!json.asset?.version) {
      errors.push('asset.version is missing');
    } else if (!String(json.asset.version).startsWith('2.')) {
      errors.push(`asset.version ${json.asset.version} is not glTF 2.x`);
    }

    for (const required of json.extensionsRequired ?? []) {
      if (DECODER_EXTENSIONS.has(required)) {
        errors.push(`${required} needs a decoder that this build does not ship`);
      } else if (!SUPPORTED_EXTENSIONS.has(required)) {
        errors.push(`required extension ${required} is not supported`);
      }
    }
    for (const usedExtension of used) {
      if (DECODER_EXTENSIONS.has(usedExtension)) {
        warnings.push(`${usedExtension} is present but optional; the compressed data will be ignored`);
      } else if (!SUPPORTED_EXTENSIONS.has(usedExtension)) {
        warnings.push(`extension ${usedExtension} is not recognised and may be ignored`);
      }
    }

    stats = measureGLB(json);
    const imageInfo = inspectEmbeddedImages(json, bin);
    stats.imageDimensions = imageInfo;
    stats.knownImages = imageInfo.filter(Boolean).length;
    for (const dimensions of imageInfo) {
      if (!dimensions) continue;
      const pixels = dimensions.width * dimensions.height;
      if (!Number.isSafeInteger(pixels) || dimensions.width <= 0 || dimensions.height <= 0) {
        errors.push('an embedded image has invalid dimensions');
      } else if (dimensions.width > limits.maxImageDimension || dimensions.height > limits.maxImageDimension) {
        errors.push(`an embedded image is ${dimensions.width}x${dimensions.height}, over the ${limits.maxImageDimension}px dimension limit`);
      } else if (pixels > limits.maxImagePixels) {
        errors.push(`an embedded image has ${pixels} pixels, over the ${limits.maxImagePixels} pixel budget`);
      }
    }
    if (stats.images > stats.knownImages) {
      warnings.push(`${stats.images - stats.knownImages} image(s) have dimensions that could not be inspected from an embedded PNG/JPEG/WebP bufferView`);
    }

    if (bytes > limits.bytes) errors.push(`file is ${bytes} bytes, over the ${limits.bytes} byte budget`);
    if (stats.triangles > limits.triangles) {
      errors.push(`${stats.triangles} triangles, over the ${limits.triangles} budget`);
    }
    if (stats.materials > limits.materials) {
      warnings.push(`${stats.materials} materials, over the ${limits.materials} recommendation`);
    }
    if (stats.images > limits.images) {
      warnings.push(`${stats.images} images, over the ${limits.images} recommendation`);
    }
    if (stats.drawCallsEstimate > limits.drawCalls) {
      warnings.push(`${stats.drawCallsEstimate} primitives means at least that many draw calls`);
    }
    if (!bin && (json.buffers ?? []).some((buffer) => !buffer.uri)) {
      errors.push('a buffer has neither a BIN chunk nor a uri');
    }
    if (stats.triangles === 0) warnings.push('no triangles found: the model would render empty');

    return {
      ok: errors.length === 0,
      errors,
      warnings,
      stats,
      bytes,
      extensions: used,
      summary: `${stats.meshes} meshes · ${stats.triangles} tris · ${stats.materials} materials`,
    };
  } catch (error) {
    return {
      ok: false,
      errors: [error.message],
      warnings,
      stats,
      bytes: 0,
      extensions: used,
      summary: 'unreadable GLB',
    };
  }
}

// Loads a GLB through three's loader. Imported lazily so the loader is only part of
// the bundle once an authored asset actually ships.
export async function loadGLB(url, { THREE, GLTFLoader, limits = GLB_LIMITS } = {}) {
  const three = THREE ?? (await import('three'));
  const loaderModule =
    GLTFLoader ?? (await import('three/examples/jsm/loaders/GLTFLoader.js')).GLTFLoader;
  const response = await fetch(url);
  if (!response.ok) throw new GLBError(`${url} returned ${response.status}`);
  const buffer = await response.arrayBuffer();
  const check = validateGLB(buffer, limits);
  if (!check.ok) throw new GLBError(`${url} failed validation: ${check.errors.join('; ')}`);
  const { json } = parseGLB(buffer);
  const externalUris = [
    ...(json.buffers ?? []).map((entry) => entry.uri),
    ...(json.images ?? []).map((entry) => entry.uri),
  ].filter((uri) => uri && !/^data:/i.test(uri));
  if (externalUris.length) {
    throw new GLBError('runtime GLB assets must embed buffers and images; external resource URIs are not allowed');
  }
  const loader = new loaderModule();
  const gltf = await loader.parseAsync(buffer, url.slice(0, url.lastIndexOf('/') + 1));
  return { scene: gltf.scene, animations: gltf.animations ?? [], report: check, three };
}

// Loads an in-memory GLB selected by the user. GLB embeds its binary and images,
// so the parser receives an empty resource base and never fetches sibling files.
export async function loadGLBBuffer(input, { THREE, GLTFLoader, limits = GLB_LIMITS } = {}) {
  const buffer = input instanceof ArrayBuffer
    ? input
    : ArrayBuffer.isView(input)
      ? input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength)
      : null;
  if (!buffer) throw new GLBError('loadGLBBuffer expects an ArrayBuffer or typed array');
  const check = validateGLB(buffer, limits);
  if (!check.ok) throw new GLBError(`uploaded GLB failed validation: ${check.errors.join('; ')}`);
  const { json } = parseGLB(buffer);
  const externalUris = [
    ...(json.buffers ?? []).map((entry) => entry.uri),
    ...(json.images ?? []).map((entry) => entry.uri),
  ].filter((uri) => uri && !/^data:/i.test(uri));
  if (externalUris.length) {
    throw new GLBError('local GLB imports must embed buffers and images; external resource URIs are not allowed');
  }
  const three = THREE ?? (await import('three'));
  const loaderModule =
    GLTFLoader ?? (await import('three/examples/jsm/loaders/GLTFLoader.js')).GLTFLoader;
  const loader = new loaderModule();
  const gltf = await loader.parseAsync(buffer, '');
  return { scene: gltf.scene, animations: gltf.animations ?? [], report: check, three };
}
