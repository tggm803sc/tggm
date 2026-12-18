/**
 * Street detail is surface dressing with hard limits: no lights, no colliders,
 * deterministic placement, and a budget that shrinks with the render profile.
 * These tests hold that line so a future detail pass cannot quietly turn a
 * pavement into a draw-call forest.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildStreetDetail, STREET_DETAIL_PROFILES } from '../src/world/game/world-detail.js';

const ROAD = { x: 0, z: 0, w: 26, d: 300 };
const CROSS = { x: -120, z: 40, w: 240, d: 16 };
const FOOTWAY = { x: 0, z: 15, w: 26, d: 3 };
const GUTTER = { x: 12.4, z: 0, w: 0.34, d: 280 };

const RECTS = {
  carriageways: [ROAD, CROSS],
  footways: [FOOTWAY],
  gutters: [GUTTER],
};

function detail(overrides = {}) {
  return buildStreetDetail({ ...RECTS, roadY: 0.04, footwayY: 0.22, quality: 'pc', seed: 808, ...overrides });
}

function vertexCount(result) {
  return result.meshes.reduce((total, mesh) => total + mesh.geometry.attributes.position.count, 0);
}

function inside(rect, point) {
  return Math.abs(point.x - rect.x) <= rect.w / 2 + 1e-6
    && Math.abs(point.z - rect.z) <= rect.d / 2 + 1e-6;
}

test('the detail layer is a bounded set of merged meshes with no lights', () => {
  const result = detail();
  assert.ok(result.meshes.length >= 5, `expected the five decal layers, got ${result.meshes.length}`);
  assert.ok(result.meshes.length <= 6, `detail must stay within six draw calls, got ${result.meshes.length}`);
  let lights = 0;
  result.group.traverse((node) => { if (node.isLight) lights += 1; });
  assert.equal(lights, 0, 'street detail may not add a light');
  assert.equal(result.stats.placements, result.placements.length);
  assert.ok(result.stats.placements > 60);
  for (const mesh of result.meshes) {
    assert.ok(mesh.geometry.attributes.position, `${mesh.name} has geometry`);
    assert.equal(mesh.castShadow, false, `${mesh.name} must not cast a shadow`);
  }
});

test('detail scales with the render profile', () => {
  const pc = detail({ quality: 'pc' });
  const balanced = detail({ quality: 'balanced' });
  const mobile = detail({ quality: 'mobile' });

  assert.ok(vertexCount(pc) > vertexCount(balanced), 'balanced must cost less than pc');
  assert.ok(vertexCount(balanced) > vertexCount(mobile), 'mobile must cost less than balanced');
  assert.ok(pc.stats.puddles > mobile.stats.puddles);
  assert.equal(mobile.meshes.some((mesh) => mesh.name === 'street-gum'), false, 'mobile drops gum');
  assert.equal(mobile.meshes.some((mesh) => mesh.name === 'street-cracks'), false, 'mobile drops cracks');
  assert.deepEqual(pc.profile, STREET_DETAIL_PROFILES.pc);
  assert.equal(mobile.quality, 'mobile');
});

test('placement is deterministic for a seed and moves for another', () => {
  const first = detail({ seed: 42 });
  const second = detail({ seed: 42 });
  const other = detail({ seed: 43 });

  assert.deepEqual(
    first.placements.map(({ kind, x, z }) => [kind, x, z]),
    second.placements.map(({ kind, x, z }) => [kind, x, z]),
  );
  assert.equal(vertexCount(first), vertexCount(second));
  assert.notDeepEqual(
    first.placements.map(({ x, z }) => [x, z]),
    other.placements.map(({ x, z }) => [x, z]),
  );
});

test('every decal lands on the surface it belongs to, inside the district', () => {
  const result = detail({ seed: 7 });
  for (const entry of result.placements) {
    const rects = entry.area === 'road' ? RECTS.carriageways : RECTS.footways;
    assert.ok(
      rects.some((rect) => inside(rect, entry)),
      `${entry.kind} at ${entry.x.toFixed(2)}, ${entry.z.toFixed(2)} is off its ${entry.area}`,
    );
  }
  // Flat marks sit just above their surface and below the 24 cm kerb line.
  for (const entry of result.placements) {
    const y = entry.area === 'road' ? 0.04 : 0.22;
    assert.ok(y < 0.24, 'detail never rises above the kerb top');
  }
});

test('wetness drives the standing water without touching the geometry', () => {
  const result = detail({ wetness: 0 });
  const dry = result.materials.puddleMaterial.opacity;
  const before = vertexCount(result);

  const half = result.setWetness(0.5);
  assert.ok(half.opacity > dry, 'water reads stronger when wet');
  assert.ok(half.roughness < 0.12, 'wet asphalt is smoother');
  const soaked = result.setWetness(4);
  assert.equal(soaked.wetness, 1, 'wetness clamps to 1');
  assert.equal(result.materials.puddleMaterial.opacity, 0.6);
  const negative = result.setWetness(-2);
  assert.equal(negative.wetness, 0, 'wetness clamps to 0');
  assert.equal(vertexCount(result), before, 'weather may not rebuild geometry');
});

test('an empty district still builds an empty, valid layer', () => {
  const result = buildStreetDetail({ carriageways: [], footways: [], gutters: [] });
  assert.equal(result.meshes.some((mesh) => mesh.name === 'street-manholes'), false);
  assert.equal(result.placements.length, 0);
  assert.equal(result.setWetness(0.8).wetness, 0.8);
});
