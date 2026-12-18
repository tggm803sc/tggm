/**
 * TGG Avatar Studio — GLB export.
 *
 * The studio builds the same procedural character the street renders and writes
 * it through three's own GLTFExporter. Nothing here downloads a converter or
 * calls a service. `describeGLB` re-opens the produced bytes and reads the
 * container, so an export is verified before it is offered as a download.
 */
import { validateGLBBuffer } from '../../assets/validate.js';

const GLB_MAGIC = 0x46546c67;
const GLB_JSON = 0x4e4f534a;

export const EXPORT_PROFILES = Object.freeze([
  Object.freeze({
    id: 'pc',
    label: 'PC / high detail',
    note: 'Full procedural figure with generated skin and hair textures.',
    detail: 'hero',
  }),
  Object.freeze({
    id: 'mobile',
    label: 'Mobile',
    note: 'Same character; exported bytes are the same today, the profile is kept for a future LOD pass.',
    detail: 'hero',
  }),
]);

function toBytes(input) {
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  return null;
}

function triangleCount(doc) {
  let triangles = 0;
  (doc?.meshes || []).forEach((mesh) => {
    (mesh.primitives || []).forEach((primitive) => {
      const indices = doc?.accessors?.[primitive.indices];
      if (indices?.count) {
        triangles += Math.round(indices.count / 3);
        return;
      }
      const position = doc?.accessors?.[primitive.attributes?.POSITION];
      if (position?.count) triangles += Math.round(position.count / 3);
    });
  });
  return triangles;
}

/**
 * Read a GLB container far enough to describe it. This does not prove the model
 * looks right; it proves the file is a GLB with a readable scene and that the
 * numbers match what the exporter reported.
 */
export function describeGLB(input) {
  const bytes = toBytes(input);
  if (!bytes || bytes.byteLength < 20) {
    return { ok: false, errors: ['The exported file is empty or too small to be a GLB.'], bytes: bytes?.byteLength || 0 };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC) {
    return { ok: false, errors: ['The file does not start with the GLB magic.'], bytes: bytes.byteLength };
  }
  const version = view.getUint32(4, true);
  const declared = view.getUint32(8, true);
  if (declared !== bytes.byteLength) {
    return {
      ok: false,
      errors: [`The GLB declares ${declared} bytes but the file is ${bytes.byteLength}.`],
      bytes: bytes.byteLength,
      version,
    };
  }
  const chunkLength = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  if (chunkType !== GLB_JSON) {
    return { ok: false, errors: ['The first GLB chunk is not JSON.'], bytes: bytes.byteLength, version };
  }
  let doc;
  try {
    doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + chunkLength)));
  } catch (error) {
    return { ok: false, errors: [`The GLB JSON chunk did not parse: ${error.message}`], bytes: bytes.byteLength, version };
  }
  const validation = validateGLBBuffer(bytes);
  const summary = {
    bytes: bytes.byteLength,
    version,
    generator: doc?.asset?.generator || '',
    gltfVersion: doc?.asset?.version || '',
    scenes: (doc?.scenes || []).length,
    nodes: (doc?.nodes || []).length,
    meshes: (doc?.meshes || []).length,
    materials: (doc?.materials || []).length,
    textures: (doc?.textures || []).length,
    animations: (doc?.animations || []).length,
    triangles: triangleCount(doc),
  };
  const errors = [...(validation.errors || [])];
  if (summary.scenes < 1) errors.push('The GLB has no scene.');
  if (summary.meshes < 1) errors.push('The GLB has no meshes.');
  return { ok: errors.length === 0, errors, ...summary, validation };
}

export function glbFileName(name = 'tgg-character') {
  const slug = String(name || 'tgg-character')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'tgg-character';
  return `${slug}-studio.glb`;
}

/**
 * Export a character to GLB bytes.
 *
 * Returns `{ ok:false, error }` outside a browser instead of throwing: the
 * studio can then show an honest message. In a browser it builds the procedural
 * figure, exports, and describes the result before reporting success.
 */
export async function exportAvatarGLB(avatar, { profile = 'pc', animations = [], name } = {}) {
  if (typeof document === 'undefined') {
    return { ok: false, error: 'GLB export needs a browser with WebGL and canvas support.' };
  }
  const selected = EXPORT_PROFILES.find((entry) => entry.id === profile) || EXPORT_PROFILES[0];
  let character = null;
  try {
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
    const { buildStudioCharacter } = await import('../game/character-2026.js');
    character = buildStudioCharacter(avatar, { detail: selected.detail });
    const exporter = new GLTFExporter();
    const buffer = await new Promise((resolve, reject) => {
      exporter.parse(
        character,
        (result) => resolve(result),
        (error) => reject(error),
        { binary: true, animations, onlyVisible: true },
      );
    });
    if (!(buffer instanceof ArrayBuffer)) {
      return { ok: false, error: 'The exporter did not return binary GLB data.' };
    }
    const summary = describeGLB(buffer);
    return {
      ...summary,
      buffer,
      filename: glbFileName(name || avatar?.name),
      profile: selected.id,
      note: selected.note,
    };
  } catch (error) {
    return { ok: false, error: error?.message || 'The character could not be exported.' };
  } finally {
    if (character) {
      character.traverse?.((node) => {
        node.geometry?.dispose?.();
        const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
        materials.forEach((material) => {
          Object.values(material).forEach((value) => {
            if (value && value.isTexture) value.dispose?.();
          });
          material.dispose?.();
        });
      });
    }
  }
}

/** A download URL for the bytes; the caller revokes it after the click. */
export function downloadUrl(buffer) {
  if (typeof URL === 'undefined' || typeof Blob === 'undefined') {
    throw new Error('Downloads need a browser.');
  }
  return URL.createObjectURL(new Blob([buffer], { type: 'model/gltf-binary' }));
}
