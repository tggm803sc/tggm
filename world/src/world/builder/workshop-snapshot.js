import { BUILDER_SCHEMA_VERSION, LIBRARY_FORMAT, libraryToJSON } from './library.js';
import { normaliseMaterial } from './materials.js';

export const PRIMITIVES = Object.freeze([
  { id: 'cube', label: 'Cube' },
  { id: 'sphere', label: 'Sphere' },
  { id: 'cylinder', label: 'Cylinder' },
  { id: 'torus', label: 'Torus' },
  { id: 'capsule', label: 'Capsule' },
]);

// Reopen only scenes we can reconstruct without external mesh or rig bytes.
export function readWorkshopSnapshot(payload) {
  if (payload?.mode !== 'primitive' || !PRIMITIVES.some(entry => entry.id === payload.primitive)) return null;
  const { scale, rotateY, lift } = payload.transform || {};
  if (![scale, rotateY, lift].every(Number.isFinite) ||
      scale < 0.2 || scale > 3 || rotateY < 0 || rotateY > 2 * Math.PI || lift < 0 || lift > 2 ||
      !payload.material || typeof payload.material !== 'object' || Array.isArray(payload.material)) return null;
  return {
    mode: 'primitive', primitive: payload.primitive,
    transform: { scale, rotateY, lift }, material: normaliseMaterial(payload.material),
  };
}

/** Export only what AI Studio's read-only reviewer needs for this exact revision. */
export function createWorkshopReviewLibrary(asset) {
  const payload = readWorkshopSnapshot(asset?.payload);
  if (!payload || typeof asset.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(asset.id) ||
      !Number.isSafeInteger(asset.version) || asset.version < 1 || asset.version > 2147483647) return null;
  // Keep the current record's identity and known procedural values. Do not copy
  // history, real approval, provenance text, imported mesh bytes or other assets.
  return libraryToJSON({
    format: LIBRARY_FORMAT,
    schemaVersion: BUILDER_SCHEMA_VERSION,
    assets: [{ id: asset.id, name: asset.name, kind: asset.kind, version: asset.version,
      approvedForWorld: false, payload, versions: [] }],
  });
}
