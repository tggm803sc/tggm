import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  DRESSING_BUDGET,
  areaRug,
  baseboards,
  ceilingPendant,
  contactShadow,
  dressInterior,
  dressingBudget,
  framedArt,
  lightPool,
  pottedPlant,
} from '../src/world/game/interior-dressing.js';

const BOUNDS = { minX: -8, maxX: 8, minZ: -6, maxZ: 6 };

test('the dressing budget tightens for the mobile profiles', () => {
  assert.deepEqual(dressingBudget('pc-high'), DRESSING_BUDGET.pc);
  assert.deepEqual(dressingBudget('pc-ultra'), DRESSING_BUDGET.pc);
  assert.deepEqual(dressingBudget('mobile-balanced'), DRESSING_BUDGET.balanced);
  assert.deepEqual(dressingBudget('mobile-low'), DRESSING_BUDGET.mobile);
  assert.ok(DRESSING_BUDGET.mobile.pendants < DRESSING_BUDGET.pc.pendants);
  assert.ok(DRESSING_BUDGET.mobile.plants < DRESSING_BUDGET.balanced.plants);
});

test('each dressing piece is a mesh or group ready to add to a room', () => {
  const pieces = [
    contactShadow(2, 2),
    lightPool(3, 3, '#ffd7a0'),
    ceilingPendant({ ceiling: 4.6 }),
    pottedPlant(),
    framedArt(1.2, 0.9),
    areaRug(4, 3, '#33262a'),
    baseboards({ width: 16, depth: 12 }),
  ];
  for (const piece of pieces) {
    assert.ok(piece.isObject3D, 'dressing pieces must be Object3D');
    assert.ok(piece.children.length > 0 || piece.isMesh, 'a piece must carry geometry');
  }
  assert.equal(pieces[0].rotation.x, -Math.PI / 2, 'floor decals lie flat');
  assert.ok(pieces[0].material.transparent && !pieces[0].material.depthWrite, 'contact shadow blends, never writes depth');
  assert.equal(pieces[1].material.blending, THREE.AdditiveBlending, 'light pools add light without a light');
});

test('a room is dressed inside its own bounds and nothing is left floating', () => {
  const root = new THREE.Group();
  const report = dressInterior(root, { kind: 'studio', bounds: BOUNDS, ceiling: 4.6, profile: 'pc' });
  assert.ok(report.meshes > 0, 'the room must gain dressing');
  assert.equal(report.placed.length, report.meshes);

  // Positions are set, not yet baked into matrices; the renderer does this each
  // frame, so the measurement has to do it here or every box reads as origin.
  root.updateMatrixWorld(true);

  let lights = 0;
  let outside = 0;
  root.traverse((node) => {
    if (node.isLight) lights += 1;
    if (!node.isMesh) return;
    const box = new THREE.Box3().setFromObject(node);
    if (!Number.isFinite(box.min.x)) return;
    if (box.min.x < BOUNDS.minX - 1.5 || box.max.x > BOUNDS.maxX + 1.5) outside += 1;
    if (box.min.z < BOUNDS.minZ - 1.5 || box.max.z > BOUNDS.maxZ + 1.5) outside += 1;
    assert.ok(box.min.y > -0.2, 'no dressing may sink through the floor');
  });
  assert.equal(lights, 0, 'dressing must never add a dynamic light');
  assert.equal(outside, 0, 'dressing must stay inside the room');
});

test('the mobile profile dresses the same room with fewer pieces', () => {
  const pc = new THREE.Group();
  const mobile = new THREE.Group();
  const pcReport = dressInterior(pc, { bounds: BOUNDS, profile: 'pc-ultra', ceiling: 5.4 });
  const mobileReport = dressInterior(mobile, { bounds: BOUNDS, profile: 'mobile-low', ceiling: 5.4 });
  assert.ok(mobileReport.meshes < pcReport.meshes, 'mobile must get less dressing than desktop');
  assert.ok(pcReport.meshes <= 40, 'the layer stays a fixed, small mesh count per room');
});

test('dressing refuses a root that is not a scene object', () => {
  assert.throws(() => dressInterior(null, {}), TypeError);
  assert.throws(() => dressInterior({}, {}), TypeError);
});
