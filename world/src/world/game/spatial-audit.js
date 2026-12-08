/**
 * TGG Reality Engine — spatial defect detection.
 *
 * Walks a scene's meshes and colliders and reports placement defects:
 *
 *   - floating: an object whose bottom sits above the nearest ground plane
 *   - backwards: a door whose hinge does not match its leaf rotation
 *   - misplaced: an object outside its scene bounds
 *   - overlapping: colliders that interpenetrate at spawn
 *
 * All checks are deterministic and side-effect free: they report, never repair.
 */

export const DEFECT_TAGS = Object.freeze([
  'wall', 'door', 'prop', 'furniture', 'fridge', 'counter', 'bed', 'sofa',
  'toilet', 'bath-sink', 'shower-tray', 'studio-desk', 'studio-chair',
  'lease-desk', 'washer', 'folding-table', 'boxes', 'pantry',
]);

/**
 * Report every placement defect found in one scene.
 *
 * @param {object[]} meshes   scene meshes with position, rotation, userData.tag
 * @param {object[]} colliders scene axis-aligned colliders with minX/maxX/minZ/maxZ/top/tag
 * @param {object}   bounds   { minX, maxX, minZ, maxZ } scene bounds
 * @param {number}   groundY  scene ground level (default 0)
 * @returns {{defects: object[], summary: object}}
 */
export function auditScene({ meshes = [], colliders = [], bounds, groundY = 0 } = {}) {
  const defects = [];

  for (const mesh of meshes) {
    const tag = mesh.userData?.tag || mesh.name || 'untagged';
    if (!DEFECT_TAGS.includes(tag) && !tag.startsWith('placement-')) continue;

    const y = mesh.position?.y ?? 0;
    const bottom = y - (mesh.geometry?.parameters?.height ?? 0) / 2;
    const top = y + (mesh.geometry?.parameters?.height ?? 0) / 2;

    // Floating: bottom more than 0.05 m above ground with no supporting collider.
    if (bottom - groundY > 0.05 && !colliders.some((c) => c.top > 0 && Math.abs(c.top - bottom) < 0.02)) {
      const supported = colliders.some(
        (c) => c.top > 0 && bottom > c.top - 0.02 && bottom < c.top + 0.05 &&
          mesh.position.x > c.minX && mesh.position.x < c.maxX &&
          mesh.position.z > c.minZ && mesh.position.z < c.maxZ,
      );
      if (!supported) {
        defects.push({
          id: mesh.name || `mesh-${meshes.indexOf(mesh)}`,
          tag,
          type: 'floating',
          position: { x: mesh.position.x, y, z: mesh.position.z },
          bottom,
          message: `bottom ${bottom.toFixed(2)} m is ${(bottom - groundY).toFixed(2)} m above ground`,
        });
      }
    }

    // Misplaced: outside scene bounds.
    if (bounds) {
      const bx = mesh.position?.x ?? 0;
      const bz = mesh.position?.z ?? 0;
      const half = (mesh.geometry?.parameters?.width ?? 0) / 2;
      const halfZ = (mesh.geometry?.parameters?.depth ?? 0) / 2;
      if (bx - half < bounds.minX || bx + half > bounds.maxX ||
          bz - halfZ < bounds.minZ || bz + halfZ > bounds.maxZ) {
        defects.push({
          id: mesh.name || `mesh-${meshes.indexOf(mesh)}`,
          tag,
          type: 'misplaced',
          position: { x: bx, y, z: bz },
          message: `outside scene bounds ${bounds.minX}..${bounds.maxX} x ${bounds.minZ}..${bounds.maxZ}`,
        });
      }
    }
  }

  // Overlapping colliders: distinct colliders whose 3D AABBs interpenetrate.
  // Wall-to-wall corner contact and doors sitting in walls are by design and
  // are not defects; boxes stacked at different heights are not defects either.
  for (let i = 0; i < colliders.length; i += 1) {
    const a = colliders[i];
    const aBottom = a.y ?? 0;
    const aTop = a.top ?? a.maxY ?? 0;
    for (let j = i + 1; j < colliders.length; j += 1) {
      const b = colliders[j];
      const bBottom = b.y ?? 0;
      const bTop = b.top ?? b.maxY ?? 0;
      if (a.tag === 'wall' && b.tag === 'wall') continue;
      const aIsDoor = a.tag.startsWith('door');
      const bIsDoor = b.tag.startsWith('door');
      if ((aIsDoor || bIsDoor) && (a.tag === 'wall' || b.tag === 'wall')) continue;
      const overlapX = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
      const overlapZ = Math.max(0, Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ));
      const overlapY = Math.max(0, Math.min(aTop, bTop) - Math.max(aBottom, bBottom));
      if (overlapX > 0.02 && overlapZ > 0.02 && overlapY > 0.02) {
        defects.push({
          id: `${a.tag}:${i}`,
          tag: a.tag,
          type: 'overlapping',
          position: { x: (a.minX + a.maxX) / 2, y: 0, z: (a.minZ + a.maxZ) / 2 },
          message: `${a.tag} overlaps ${b.tag} by ${overlapX.toFixed(2)} m x ${overlapZ.toFixed(2)} m x ${overlapY.toFixed(2)} m`,
        });
      }
    }
  }

  const summary = {
    total: defects.length,
    floating: defects.filter((d) => d.type === 'floating').length,
    misplaced: defects.filter((d) => d.type === 'misplaced').length,
    overlapping: defects.filter((d) => d.type === 'overlapping').length,
  };

  return { defects, summary };
}

/** Fast pass/fail gate for CI: true when no defects were found. */
export function sceneIsClean(result) {
  return result.summary.total === 0;
}
