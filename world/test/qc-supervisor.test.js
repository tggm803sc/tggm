/**
 * The supervisor is only useful if its inspectors can fail. Each test builds a
 * fixture that contains exactly the defect being inspected.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  inspectTransforms, inspectDuplicates, inspectTextures, inspectSkeletons,
  inspectCollisionCoverage, inspectGroundAlignment, inspectNavigation,
  inspectCamera, inspectPacing, inspectNpcSoak, inspectCastSoak, runQc,
} from '../src/world/game/qc-supervisor.js';

const matrixAt = (x = 0, y = 0, z = 0) => ({ elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1] });

function mesh({ name = 'mesh', position = [0, 0, 0], geometry = null, material = {}, skinned = false, skeleton = null, weights = null, scale = [1, 1, 1] } = {}) {
  return {
    isObject3D: true,
    isMesh: true,
    isSkinnedMesh: skinned,
    name,
    position: { x: position[0], y: position[1], z: position[2] },
    scale: { x: scale[0], y: scale[1], z: scale[2] },
    matrixWorld: matrixAt(...position),
    geometry: geometry || { uuid: `${name}-geo`, type: 'BoxGeometry', getAttribute: () => weights },
    material,
    skeleton: skeleton || undefined,
  };
}

function sceneOf(nodes) {
  return { traverse: (visit) => nodes.forEach((node) => visit(node)) };
}

test('transforms: a NaN position and a zero scale are both caught', () => {
  const root = sceneOf([
    mesh({ name: 'ok' }),
    mesh({ name: 'nan', position: [NaN, 0, 0] }),
    mesh({ name: 'collapsed', scale: [0, 0, 0] }),
  ]);
  const result = inspectTransforms(root);
  assert.equal(result.status, 'fail');
  assert.equal(result.count, 2);
  assert.deepEqual(result.samples.map((entry) => entry.name).sort(), ['collapsed', 'nan']);
});

test('duplicates: same geometry at the same place is reported', () => {
  const shared = { uuid: 'shared', type: 'BoxGeometry', getAttribute: () => null };
  const root = sceneOf([
    mesh({ name: 'lamp', position: [2, 0, 3], geometry: shared }),
    mesh({ name: 'lamp', position: [2, 0, 3], geometry: shared }),
    mesh({ name: 'bench', position: [5, 0, 1] }),
  ]);
  const result = inspectDuplicates(root);
  assert.equal(result.status, 'fail');
  assert.equal(result.count, 1);
  assert.equal(result.samples[0].count, 2);
});

test('textures: a map whose image never decoded is missing, one still loading is pending', () => {
  const root = sceneOf([
    mesh({ name: 'good', material: { uuid: 'a', map: { image: { width: 64, height: 64 } } } }),
    mesh({ name: 'blank', material: { uuid: 'b', map: { image: null } } }),
    mesh({ name: 'loading', material: { uuid: 'c', map: { image: { width: 0, height: 0, complete: false, src: '/assets/a.jpg' } } } }),
  ]);
  const result = inspectTextures(root);
  assert.equal(result.status, 'fail');
  assert.equal(result.count, 1);
  assert.equal(result.pending, 1);
  assert.equal(result.samples[0].mesh, 'blank');
});

test('skeletons: no bones, NaN bones and zero weights are reported separately', () => {
  const weights = (sum) => ({
    count: 2,
    getX: () => sum, getY: () => 0, getZ: () => 0, getW: () => 0,
  });
  const bone = (valid = true) => ({ name: 'root', matrixWorld: { elements: valid ? Array(16).fill(0).map((_, i) => (i % 5 === 0 ? 1 : 0)) : Array(16).fill(NaN) } });
  const root = sceneOf([
    mesh({ name: 'no-bones', skinned: true, skeleton: { bones: [] } }),
    mesh({ name: 'nan-bone', skinned: true, skeleton: { bones: [bone(false)] }, weights: weights(1) }),
    mesh({ name: 'zero-weight', skinned: true, skeleton: { bones: [bone()] }, weights: weights(0) }),
    mesh({ name: 'good', skinned: true, skeleton: { bones: [bone()] }, weights: weights(1) }),
  ]);
  const result = inspectSkeletons(root);
  assert.equal(result.status, 'fail');
  assert.equal(result.skinnedMeshes, 4);
  assert.deepEqual(result.samples.map((entry) => entry.mesh).sort(), ['nan-bone', 'no-bones', 'zero-weight']);
});

test('collision: degenerate, duplicated and out-of-bounds footprints are caught', () => {
  const sceneInfo = {
    colliders: [
      { minX: 0, maxX: 4, minZ: 0, maxZ: 4, tag: 'building' },
      { minX: 0, maxX: 4, minZ: 0, maxZ: 4, tag: 'building-copy' },
      { minX: 10, maxX: 10, minZ: 0, maxZ: 2, tag: 'sliver' },
      { minX: 500, maxX: 504, minZ: 0, maxZ: 4, tag: 'far-away' },
    ],
    bounds: { minX: -100, maxX: 100, minZ: -100, maxZ: 100 },
  };
  const result = inspectCollisionCoverage(sceneInfo, { bounds: sceneInfo.bounds });
  assert.equal(result.status, 'fail');
  assert.equal(result.colliders, 4);
  assert.equal(result.tagged, 4);
  const reasons = result.samples.map((entry) => entry.reason);
  assert.ok(reasons.includes('duplicate collider'));
  assert.ok(reasons.some((reason) => reason.startsWith('degenerate footprint')));
  assert.ok(reasons.includes('outside district bounds'));
});

test('ground alignment: a collider with no ground or a floating base is caught', () => {
  const sceneInfo = {
    colliders: [
      { minX: 0, maxX: 2, minZ: 0, maxZ: 2, minY: 0, tag: 'on-ground' },
      { minX: 4, maxX: 6, minZ: 0, maxZ: 2, minY: 9, tag: 'sky-lift' },
      { minX: 8, maxX: 10, minZ: 0, maxZ: 2, minY: 0, tag: 'void' },
    ],
  };
  const groundAt = (x) => (x > 7 ? null : { top: 0, kind: 'footway' });
  const result = inspectGroundAlignment(sceneInfo, groundAt);
  assert.equal(result.status, 'fail');
  assert.equal(result.count, 2);
});

test('navigation: disconnected pavement and a door with no landing fail', () => {
  const result = inspectNavigation({
    nav: { nodes: 10, edges: 9, walkableComponents: 2, largestWalkableComponent: 8, isolated: 1, venues: 3, venuesConnected: 2, venuesUnconnected: ['crown'] },
  });
  assert.equal(result.status, 'fail');
  assert.equal(result.count, 3);
  assert.equal(inspectNavigation({}).status, 'skipped');
});

test('camera: planes outside the shoulder band are caught', () => {
  assert.equal(inspectCamera({ near: 0.1, far: 500 }).status, 'pass');
  assert.equal(inspectCamera({ near: 0.001, far: 500 }).status, 'fail');
  assert.equal(inspectCamera({ near: 2, far: 500 }).status, 'fail');
  assert.equal(inspectCamera({ near: 0.1, far: 0.05 }).status, 'fail');
});

test('frame pacing: p95 over budget fails, a clean run passes', () => {
  const clean = inspectPacing(Array(60).fill(16), { budgetMs: 22 });
  assert.equal(clean.status, 'pass');
  const spiky = inspectPacing([...Array(57).fill(16), 40, 60, 120], { budgetMs: 22 });
  assert.equal(spiky.status, 'fail');
  assert.ok(spiky.p95Ms > 22);
});

test('npc soak: a walking NPC that never moved and one inside a solid are both caught', () => {
  const before = [{ id: 'a', x: 0, z: 0, walking: true }, { id: 'b', x: 5, z: 5, walking: true }];
  const after = [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 5.4, z: 5 }];
  const result = inspectNpcSoak(before, after, (x, z) => (x > 5.3 ? { tag: 'wall' } : null));
  assert.equal(result.status, 'fail');
  assert.equal(result.stuck, 1);
  assert.equal(result.insideSolids, 1);
});

test('the report names a failure and never claims an empty pass', () => {
  const root = sceneOf([mesh({ name: 'nan', position: [0, NaN, 0] })]);
  const report = runQc({ root, sceneInfo: { colliders: [] }, camera: { near: 0.1, far: 500 } });
  assert.equal(report.ok, false);
  assert.ok(report.failed >= 1);
  assert.ok(report.skipped >= 1, 'missing inputs are skipped, not passed');
  assert.equal(report.checks, 11);
});

test('cast soak: a paused host is exempt, a walker that froze is not', () => {
  const before = [
    { kind: 'walker', outfit: 'male-suit', route: 'a', x: 0, z: 0, paused: false },
    { kind: 'walker', outfit: 'female-punk', route: 'b', x: 5, z: 5, paused: false },
    { kind: 'host', outfit: 'male-hoodie', route: 'c', x: 9, z: 9, paused: false },
  ];
  const after = [
    { kind: 'walker', outfit: 'male-suit', route: 'a', x: 1.2, z: 0 },
    { kind: 'walker', outfit: 'female-punk', route: 'b', x: 5, z: 5 },
    { kind: 'host', outfit: 'male-hoodie', route: 'c', x: 9, z: 9 },
  ];
  const result = inspectCastSoak(before, after, (x, z) => (x > 5.5 ? { tag: 'furniture' } : null));
  assert.equal(result.walkers, 2);
  assert.equal(result.moved, 1);
  assert.equal(result.stuck, 1);
  assert.equal(result.status, 'fail');
  assert.equal(inspectCastSoak([], [], () => null).status, 'skipped');
});
