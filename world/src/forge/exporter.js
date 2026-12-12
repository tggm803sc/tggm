/**
 * Real GLB/glTF export with a mandatory reopen-validation step.
 *
 * The exporter callback alone is not evidence. The bytes are parsed again with
 * GLTFLoader, inspected with the same validator used by the UI, and only then
 * returned to the caller as a successful export.
 */
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { inspectObject, validateGLBHeader, validateGLTFDocument } from './validate.js';

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function hashBytes(bytes) {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return `sha256:${toHex(digest)}`;
    }
  } catch {
    // Fall through to a deterministic local checksum when WebCrypto is absent.
  }
  let hash = 2166136261;
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let index = 0; index < view.length; index += 1) {
    hash ^= view[index];
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function bytesToArrayBuffer(bytes) {
  if (bytes instanceof ArrayBuffer) return bytes.slice(0);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function exportAndValidate(root, clips = [], { format = 'glb', name = 'Forge asset' } = {}) {
  if (!root?.isObject3D) throw new Error('There is no 3D root to export.');
  const binary = format !== 'gltf';
  const exporter = new GLTFExporter();
  const exported = await exporter.parseAsync(root, {
    binary,
    animations: Array.isArray(clips) ? clips : [],
    onlyVisible: true,
    trs: false,
    maxTextureSize: 2048,
    embedImages: true,
  });
  let bytes;
  let document = null;
  let header = null;
  if (binary) {
    bytes = exported;
    header = validateGLBHeader(bytes);
    if (!header.ok) {
      throw new Error(`Exported GLB failed container validation: ${header.issues.join(' ')}`);
    }
    document = header.document;
  } else {
    document = exported;
    const jsonCheck = validateGLTFDocument(document);
    if (!jsonCheck.ok) {
      throw new Error(`Exported glTF failed document validation: ${jsonCheck.issues.join(' ')}`);
    }
    const json = JSON.stringify(document);
    bytes = new TextEncoder().encode(json);
  }
  const loader = new GLTFLoader();
  const parsed = binary
    ? await loader.parseAsync(bytes.slice(0), '')
    : await loader.parseAsync(new TextDecoder().decode(bytes), '');
  const sourceValidation = inspectObject(root, { animations: Array.isArray(clips) ? clips : [] });
  const validation = inspectObject(parsed.scene, { animations: parsed.animations || [] });
  if (!validation.ok) {
    throw new Error(`Reopened ${binary ? 'GLB' : 'glTF'} failed validation: ${validation.issues.join(' ')}`);
  }
  const sourceJoints = sourceValidation.stats?.jointNames || [];
  const reopenedJoints = validation.stats?.jointNames || [];
  const jointNames = [...new Set([...sourceJoints, ...reopenedJoints])];
  const joints = Math.max(Number(sourceValidation.stats?.joints || 0), Number(validation.stats?.joints || 0));
  const hash = await hashBytes(bytes);
  return {
    format: binary ? 'glb' : 'gltf',
    bytes: binary ? bytes : bytes.buffer,
    document,
    header,
    parsed,
    validation: {
      ...validation,
      sourceWarnings: sourceValidation.warnings,
    },
    stats: {
      ...validation.stats,
      joints,
      jointNames,
      hasSkin: Boolean(validation.stats?.hasSkin || sourceValidation.stats?.hasSkin),
      skinnedMeshes: Math.max(
        Number(validation.stats?.skinnedMeshes || 0),
        Number(sourceValidation.stats?.skinnedMeshes || 0),
      ),
      format: binary ? 'glb' : 'gltf',
      sizeBytes: bytes.byteLength,
      hash,
      name,
    },
    hash,
    sizeBytes: bytes.byteLength,
    animations: parsed.animations || [],
  };
}

export function downloadData(bytes, filename, type = 'model/gltf-binary') {
  const buffer = bytesToArrayBuffer(bytes);
  const blob = new Blob([buffer], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadJson(value, filename) {
  const text = JSON.stringify(value, null, 2);
  downloadData(new TextEncoder().encode(text), filename, 'application/json');
}
