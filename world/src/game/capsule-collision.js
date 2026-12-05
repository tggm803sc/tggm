/**
 * Capsule collision (W5-37).
 *
 * The exported controller has no physics engine, so the player capsule collides
 * horizontally with axis-aligned boxes around nearby props. A box shorter than
 * the step height is walkable and ignored, and so is terrain (the floor probe
 * already owns that). Movement resolves one axis at a time, which keeps a blocked
 * wall from cancelling a slide along it.
 *
 * The source is embedded in the export; boxes are plain numbers so the same
 * functions can be tested without three.js.
 */

export const CAPSULE_COLLISION_VERSION = 1;
export const CAPSULE_FOOT_MARGIN = 0.05;

/** Build collision boxes from meshes; meshes shorter than a step are walkable. */
export const CAPSULE_COLLISION_SOURCE = `
function capsuleBoxes(THREE, meshes, stepHeight) {
  const boxes = [];
  meshes.forEach((mesh) => {
    if (!mesh || !mesh.isMesh) return;
    const box = new THREE.Box3().setFromObject(mesh);
    if (!box || box.isEmpty()) return;
    if (box.max.y - box.min.y <= stepHeight) return;
    boxes.push({
      minX: box.min.x, maxX: box.max.x,
      minZ: box.min.z, maxZ: box.max.z,
      minY: box.min.y, maxY: box.max.y,
    });
  });
  return boxes;
}
function capsuleBlocked(boxes, x, z, feetY, radius, height) {
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    if (x + radius <= box.minX || x - radius >= box.maxX) continue;
    if (z + radius <= box.minZ || z - radius >= box.maxZ) continue;
    if (box.maxY <= feetY + ${CAPSULE_FOOT_MARGIN}) continue;
    if (box.minY >= feetY + height) continue;
    return true;
  }
  return false;
}
function resolveCapsuleMove(boxes, from, to, feetY, radius, height) {
  let x = from.x;
  let z = from.z;
  if (typeof to.x === 'number' && !capsuleBlocked(boxes, to.x, z, feetY, radius, height)) x = to.x;
  if (typeof to.z === 'number' && !capsuleBlocked(boxes, x, to.z, feetY, radius, height)) z = to.z;
  return { x, z };
}
`;
