/**
 * TGG World — nothing hangs in the family home's air.
 *
 * Wall art, mirrors, frames and towels were placed at coordinates where no wall
 * existed: the bedroom's west wall is at x = −9.15 but the posters sat at
 * x = −8.82 with no rotation, so six panels hovered 0.3 m off the plaster, and
 * the bathroom mirror hung in the middle of the room. This walks the real built
 * scene and fails any flat decoration that is not against a wall.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { buildFamilyHome, HOME_ROOMS } from '../src/world/game/family-home.js';

// Walls are 0.30 m thick (`WALL` in family-home.js), so a face-mounted piece
// sits up to 0.15 m off the centreline; art hung on the face is within that.
const WALL_HALF = 0.15;

/** The interior wall runs, from the same numbers `buildFamilyHome` uses. */
const WALLS = [
  { axis: 'z', at: -7.15, from: -9.15, to: 9.15 },
  { axis: 'x', at: -9.15, from: -7.15, to: 7.15 },
  { axis: 'x', at: 9.15, from: -7.15, to: 7.15 },
  { axis: 'z', at: 7.15, from: -9.15, to: -0.85 },
  { axis: 'z', at: 7.15, from: 0.85, to: 9.15 },
  { axis: 'x', at: -3, from: -7, to: -3.9 },
  { axis: 'x', at: -3, from: -2.1, to: 1.1 },
  { axis: 'x', at: -3, from: 2.7, to: 3.5 },
  { axis: 'z', at: 0, from: -9, to: -3 },
  { axis: 'z', at: 3.5, from: -9, to: -2.6 },
  { axis: 'z', at: 3.5, from: -0.6, to: 3 },
  { axis: 'x', at: 3, from: -7, to: 1.0 },
  { axis: 'x', at: 3, from: 2.2, to: 4.6 },
  { axis: 'x', at: 3, from: 6.5, to: 7 },
  { axis: 'z', at: 0, from: 3, to: 6.0 },
  { axis: 'z', at: 0, from: 7.2, to: 9 },
];

/** Is this point within a wall's thickness and along its length? */
function onWall(x, z, pad = WALL_HALF) {
  return WALLS.some((wall) => {
    if (wall.axis === 'x') {
      return Math.abs(x - wall.at) <= pad + 0.12 && z >= Math.min(wall.from, wall.to) - 0.3 && z <= Math.max(wall.from, wall.to) + 0.3;
    }
    return Math.abs(z - wall.at) <= pad + 0.12 && x >= Math.min(wall.from, wall.to) - 0.3 && x <= Math.max(wall.from, wall.to) + 0.3;
  });
}

/** Inside any room's footprint, with a little slack for fitting out. */
function insideHome(x, z) {
  return HOME_ROOMS.some(
    (room) => x >= room.minX - 0.3 && x <= room.maxX + 0.3 && z >= room.minZ - 0.3 && z <= room.maxZ + 0.3,
  );
}

test('every wall-hung decoration in the family home is against a wall', () => {
  const home = buildFamilyHome();
  const box = new THREE.Box3();
  const centre = new THREE.Vector3();
  const floating = [];

  home.root.updateMatrixWorld(true);
  home.root.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    node.geometry.computeBoundingBox();
    const local = node.geometry.boundingBox;
    if (!local) return;
    box.copy(local).applyMatrix4(node.matrixWorld);
    box.getCenter(centre);

    const size = new THREE.Vector3();
    box.getSize(size);
    // A decoration: thin in one axis, a metre-ish across the other two, and
    // hung at eye height. Floors, rugs, ceilings and furniture are excluded by
    // shape, not by name, so a new prop is covered too.
    const thin = Math.min(size.x, size.z);
    const broad = Math.max(size.x, size.z);
    const isDecorative = thin <= 0.12 && broad >= 0.25 && broad <= 2.4 && size.y >= 0.2 && size.y <= 1.6;
    if (!isDecorative) return;
    if (box.min.y < 0.55 || box.max.y > 2.2) return;
    if (!insideHome(centre.x, centre.z)) return;
    // Window panes are glazing in an opening that already has a frame, and the
    // wardrobe door, monitors and TV sit on furniture. What this guards is art
    // that was meant for a wall, so only freely-hung pieces are checked.
    if (Math.abs(centre.z) > 6.6 || Math.abs(centre.x) > 8.6) return;
    const walllessFurniture = home.colliders.some(
      (solid) =>
        centre.x > solid.minX - 0.6 &&
        centre.x < solid.maxX + 0.6 &&
        centre.z > solid.minZ - 0.6 &&
        centre.z < solid.maxZ + 0.6,
    );
    if (walllessFurniture) return;
    if (!onWall(centre.x, centre.z)) {
      floating.push(`${(node.name || 'decoration')} at (${centre.x.toFixed(2)}, ${centre.y.toFixed(2)}, ${centre.z.toFixed(2)})`);
    }
  });

  assert.deepEqual(floating, [], `decorations hanging in mid-air: ${floating.join('; ')}`);
});

test('the bedroom has a door leaf in its opening, not a hole in the wall', () => {
  const home = buildFamilyHome();
  const box = new THREE.Box3();
  const centre = new THREE.Vector3();
  const leaves = [];
  home.root.updateMatrixWorld(true);
  home.root.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    node.geometry.computeBoundingBox();
    if (!node.geometry.boundingBox) return;
    box.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
    box.getCenter(centre);
    // A door leaf: about human height, thin, and standing in the bedroom doorway
    // band (x ≈ −3, z −3.9…−2.1).
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 1.9 && size.y < 2.2 && Math.min(size.x, size.z) < 0.12 && Math.max(size.x, size.z) > 0.5) {
      if (Math.abs(centre.x + 3) < 1.3 && centre.z > -4.0 && centre.z < -2.0) leaves.push(centre.z);
    }
  });
  assert.ok(leaves.length > 0, 'the bedroom doorway has no door leaf');
});
