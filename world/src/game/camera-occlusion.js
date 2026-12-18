/**
 * Follow-camera occlusion.
 *
 * The desired camera position can sit behind a roof, deck or wall. A segment
 * from the avatar's head to that position is tested against the bounding box of
 * every solid mesh; the camera stops just in front of the nearest surface in
 * the way. Boxes are used instead of triangle raycasts on purpose: triangle
 * raycasts are back-face culled, so a roof underside would be invisible to the
 * camera exactly when it matters.
 *
 * The same algorithm exists twice on purpose: once as a live module function
 * and once as source embedded in the standalone HTML export.
 * `test/camera-occlusion.test.js` runs both against the same geometry so they
 * cannot drift.
 */

export function occludeCamera(THREE, obstacles, target, desired, padding = 0.3, minDistance = 0.9) {
  const meshes = [];
  const list = Array.isArray(obstacles) ? obstacles : [obstacles];
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (!item) continue;
    if (item.isMesh) {
      if (!item.isSkinnedMesh && !item.userData?.helper) meshes.push(item);
      continue;
    }
    item.traverse?.((object) => {
      if (object.isMesh && !object.isSkinnedMesh && !object.userData?.helper) meshes.push(object);
    });
  }
  const direction = desired.clone().sub(target);
  const distance = direction.length();
  if (distance < 1e-4 || !meshes.length) return desired.clone();
  direction.multiplyScalar(1 / distance);
  const origin = target.clone().addScaledVector(direction, 0.2);
  const ray = new THREE.Ray(origin, direction);
  const point = new THREE.Vector3();
  let nearest = Infinity;
  for (let i = 0; i < meshes.length; i += 1) {
    const mesh = meshes[i];
    if (mesh.visible === false) continue;
    const box = new THREE.Box3().setFromObject(mesh);
    if (!ray.intersectBox(box, point)) continue;
    const hitDistance = point.distanceTo(origin);
    if (hitDistance <= distance && hitDistance < nearest) nearest = hitDistance;
  }
  if (!Number.isFinite(nearest)) return desired.clone();
  const surfaceDistance = nearest + 0.2;
  const allowed = Math.min(distance, Math.max(minDistance, surfaceDistance - padding));
  if (allowed >= distance - 1e-3) return desired.clone();
  return target.clone().addScaledVector(direction, allowed);
}

/** Source embedded in the exported game; keep in sync with `occludeCamera`. */
export const CAMERA_OCCLUSION_SOURCE = `
function occludeCamera(THREE, obstacles, target, desired, padding = 0.3, minDistance = 0.9) {
  const meshes = [];
  const list = Array.isArray(obstacles) ? obstacles : [obstacles];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item) continue;
    if (item.isMesh) { if (!item.isSkinnedMesh && !item.userData?.helper) meshes.push(item); continue; }
    item.traverse?.((object) => { if (object.isMesh && !object.isSkinnedMesh && !object.userData?.helper) meshes.push(object); });
  }
  const direction = desired.clone().sub(target);
  const distance = direction.length();
  if (distance < 1e-4 || !meshes.length) return desired.clone();
  direction.multiplyScalar(1 / distance);
  const origin = target.clone().addScaledVector(direction, 0.2);
  const ray = new THREE.Ray(origin, direction);
  const point = new THREE.Vector3();
  let nearest = Infinity;
  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i];
    if (mesh.visible === false) continue;
    const box = new THREE.Box3().setFromObject(mesh);
    if (!ray.intersectBox(box, point)) continue;
    const hitDistance = point.distanceTo(origin);
    if (hitDistance <= distance && hitDistance < nearest) nearest = hitDistance;
  }
  if (!Number.isFinite(nearest)) return desired.clone();
  const surfaceDistance = nearest + 0.2;
  const allowed = Math.min(distance, Math.max(minDistance, surfaceDistance - padding));
  if (allowed >= distance - 1e-3) return desired.clone();
  return target.clone().addScaledVector(direction, allowed);
}
`;
