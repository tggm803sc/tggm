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
