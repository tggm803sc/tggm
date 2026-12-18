/**
 * District detail LOD and material sharing.
 *
 * The district's buildings are already merged atlas boxes, so the only thing
 * worth culling at range is street-level micro-detail. These tests pin the two
 * properties that make that safe: the tiers are distance-ordered with a
 * hysteresis band, and swapping a tier never touches geometry — a hidden mesh
 * keeps the same buffer, so nothing can be disposed while it is still shared.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  DETAIL_LOD_DISTANCES,
  createDetailLod,
  detailLodLevelFor,
  sharedMaterial,
  sharedMaterialStats,
} from '../src/world/game/city.js';

function detailMeshes() {
  const fine = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  fine.name = 'facade-plinths';
  fine.userData.detailLod = 'fine';
  const coarse = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  coarse.name = 'sign-brackets';
  coarse.userData.detailLod = 'coarse';
  const structural = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), new THREE.MeshBasicMaterial());
  structural.name = 'rooftop';
  return { fine, coarse, structural, all: [fine, coarse] };
}

test('the tier table is ascending and starts at zero', () => {
  assert.equal(DETAIL_LOD_DISTANCES[0], 0);
  for (let i = 1; i < DETAIL_LOD_DISTANCES.length; i += 1) {
    assert.ok(DETAIL_LOD_DISTANCES[i] > DETAIL_LOD_DISTANCES[i - 1], `tier ${i} is not farther than ${i - 1}`);
  }
  assert.equal(DETAIL_LOD_DISTANCES.length, 3);
});

test('distance selects each tier once past the band', () => {
  const [near, mid, far] = DETAIL_LOD_DISTANCES;
  assert.equal(detailLodLevelFor(near), 0);
  assert.equal(detailLodLevelFor(mid + 20), 1);
  assert.equal(detailLodLevelFor(far + 20), 2);
});

test('hysteresis holds a tier until the camera clears the band in both directions', () => {
  const band = 6;
  const [, mid, far] = DETAIL_LOD_DISTANCES;
  // Approaching the threshold from inside: no swap yet.
  assert.equal(detailLodLevelFor(mid - 1, 0, { band }), 0);
  assert.equal(detailLodLevelFor(mid + 1, 0, { band }), 0, 'inside the band the old tier holds');
  assert.equal(detailLodLevelFor(mid + band + 1, 0, { band }), 1);
  // Leaving tier 1 towards the camera: also held inside the band.
  assert.equal(detailLodLevelFor(mid + 1, 1, { band }), 1);
  assert.equal(detailLodLevelFor(mid - band - 1, 1, { band }), 0);
  // And the same at the far threshold.
  assert.equal(detailLodLevelFor(far - 1, 1, { band }), 1);
  assert.equal(detailLodLevelFor(far + band + 1, 1, { band }), 2);
  assert.equal(detailLodLevelFor(far - 1, 2, { band }), 2);
  assert.equal(detailLodLevelFor(far - band - 1, 2, { band }), 1);
});

test('oscillating around a threshold does not strobe the tier', () => {
  const [, mid] = DETAIL_LOD_DISTANCES;
  const lod = createDetailLod({ meshes: Object.values(detailMeshes()) });
  let swaps = 0;
  let last = lod.state.level;
  for (let i = 0; i < 40; i += 1) {
    lod.update(mid + (i % 2 === 0 ? -2 : 2));
    if (lod.state.level !== last) swaps += 1;
    last = lod.state.level;
  }
  assert.equal(swaps, 0, 'a camera hovering on the boundary must not swap every frame');
});

test('level 1 drops fine detail and level 2 drops the rest, never structural meshes', () => {
  const { fine, coarse, structural } = detailMeshes();
  const lod = createDetailLod({ meshes: [fine, coarse] });
  assert.equal(fine.visible, true);
  assert.equal(coarse.visible, true);

  lod.update(DETAIL_LOD_DISTANCES[1] + 20);
  assert.equal(lod.state.level, 1);
  assert.equal(fine.visible, false, 'fine detail goes at the near tier boundary');
  assert.equal(coarse.visible, true, 'coarse detail survives one more tier');

  lod.update(DETAIL_LOD_DISTANCES[2] + 20);
  assert.equal(lod.state.level, 2);
  assert.equal(coarse.visible, false);
  assert.equal(lod.state.hidden, 2);
  assert.equal(structural.visible, true, 'a mesh that was never tagged is never touched');

  lod.update(0);
  assert.equal(lod.state.level, 0);
  assert.equal(fine.visible, true);
  assert.equal(coarse.visible, true);
  assert.equal(lod.state.hidden, 0);
});

test('a swap hides meshes without disposing or replacing their geometry', () => {
  const { fine, coarse } = detailMeshes();
  const fineGeometry = fine.geometry;
  const coarseGeometry = coarse.geometry;
  let disposed = 0;
  const originalDispose = fineGeometry.dispose;
  fineGeometry.dispose = () => { disposed += 1; return originalDispose.call(fineGeometry); };
  coarseGeometry.addEventListener('dispose', () => { disposed += 1; });

  const lod = createDetailLod({ meshes: [fine, coarse] });
  lod.update(200);
  lod.update(0);
  lod.update(200);

  assert.equal(disposed, 0, 'a tier swap must never free geometry that may still be referenced');
  assert.equal(fine.geometry, fineGeometry);
  assert.equal(coarse.geometry, coarseGeometry);
});

test('identical surface materials are shared, not reallocated per prop', () => {
  const before = sharedMaterialStats().count;
  const first = sharedMaterial('#616a72', { roughness: 0.6, metalness: 0.2 });
  const second = sharedMaterial('#616a72', { metalness: 0.2, roughness: 0.6 });
  assert.equal(first, second, 'option order must not split the cache');
  assert.equal(sharedMaterialStats().count, before + 1);
  assert.equal(sharedMaterialStats().keys.at(-1).includes('#616a72'), true);

  const differs = sharedMaterial('#616a72', { roughness: 0.61, metalness: 0.2 });
  assert.notEqual(differs, first, 'a different roughness must not reuse the material');

  const otherColour = sharedMaterial('#616a73', { roughness: 0.6, metalness: 0.2 });
  assert.notEqual(otherColour, first);
});

test('a material with an uncacheable option is allocated fresh instead of guessed', () => {
  const make = () => sharedMaterial('#2f3438', { side: {} });
  assert.notEqual(make(), make(), 'an unserialisable option must not be silently shared');
});
