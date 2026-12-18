/**
 * TGG Reality Engine contracts.
 *
 * These pin the properties that make the layer safe to bolt onto a built
 * district: it aligns to the painter's grid instead of inventing a second one,
 * it never exceeds its profile's budget, it is deterministic, its wetness
 * response is reversible, and licensed geography without provenance is refused.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  REALITY_PROFILES,
  resolveRealityProfile,
  realityProfileWith,
} from '../src/world/reality/profiles.js';
import {
  facadeGrid,
  planFacadeDetail,
  planDistrictFacades,
  paneAt,
  detailFaces,
  FACADE_FLOOR_HEIGHT,
  FACADE_BAY_WIDTH,
} from '../src/world/reality/architecture.js';
import { buildFacadeDetail } from '../src/world/reality/architecture.js';
import { planVegetation, buildVegetation } from '../src/world/reality/vegetation.js';
import { createSplashField } from '../src/world/reality/weather.js';
import { stoneTrim, metalTrim, doorTimber, bark, leaf, planterLeaf, planterBox, applyWetness } from '../src/world/reality/surfaces.js';
import { streamGeoWorld } from '../src/world/reality/geo-tiles.js';

const BUILDING = Object.freeze({
  id: 'test-block',
  x: 40,
  z: -61,
  w: 34,
  d: 46,
  height: 15,
  style: 'brick',
  storefront: true,
});

const surfaces = { stoneTrim, metalTrim, doorTimber, bark, leaf, planterLeaf, planterBox };

test('the reality layer mirrors the painter floor and bay rhythm', () => {
  assert.equal(FACADE_FLOOR_HEIGHT, 3.4);
  assert.equal(FACADE_BAY_WIDTH, 4.2);
  const grid = facadeGrid(BUILDING);
  assert.equal(grid.floors, Math.max(3, Math.round(15 / 3.4)));
  assert.equal(grid.columns, Math.max(3, Math.round(34 / 4.2)));
  // A short building still gets the painter's minimum three floors and bays.
  const squat = facadeGrid({ w: 4, d: 4, height: 2 });
  assert.equal(squat.floors, 3);
  assert.equal(squat.columns, 3);
});

test('3D surrounds sit on painted pane centres, not a second grid', () => {
  const grid = facadeGrid(BUILDING);
  const plan = planFacadeDetail(BUILDING, { profile: REALITY_PROFILES['pc-high'] });
  const pane = paneAt(BUILDING, grid, 1, 2, BUILDING.w);
  const match = plan.windows.find((win) => win.face === 'z+' && Math.abs(win.y - pane.y) < 1e-9);
  assert.ok(match, 'a window exists at the painted row height');
  assert.ok(Math.abs(match.width - pane.width) < 1e-9);
  assert.ok(Math.abs(match.height - pane.height) < 1e-9);
  // Every surround centre is a painted pane centre: the grid, not a guess.
  plan.windows.forEach((win) => {
    const row = Math.round(grid.floors * (1 - win.y / BUILDING.height) - 0.44);
    const recovered = paneAt(BUILDING, grid, row, Math.round((win.x / (win.axis === 'z' ? BUILDING.w : BUILDING.d) + 0.5) * grid.columns - 0.5), win.axis === 'z' ? BUILDING.w : BUILDING.d);
    assert.ok(Math.abs(win.y - recovered.y) < 0.05, 'row height agrees with the paint');
  });
});

test('every profile is respected and the leaner profile is strictly smaller', () => {
  ['pc-high', 'mobile-balanced', 'mobile-low'].forEach((id) => {
    const profile = REALITY_PROFILES[id];
    const plans = planDistrictFacades([BUILDING], { profile });
    assert.equal(plans.length, 1);
    assert.ok(plans[0].windows.length <= profile.windowsPerBuilding, `${id} exceeds its window cap`);
    assert.ok(plans[0].windows.length > 0, `${id} placed no windows`);
  });
  const rich = planFacadeDetail(BUILDING, { profile: REALITY_PROFILES['pc-high'] });
  const lean = planFacadeDetail(BUILDING, { profile: REALITY_PROFILES['mobile-low'] });
  assert.ok(lean.windows.length < rich.windows.length);
});

test('planning the same district twice produces identical detail', () => {
  const a = planDistrictFacades([BUILDING, { ...BUILDING, id: 'second', x: -40 }], { profile: REALITY_PROFILES['pc-high'] });
  const b = planDistrictFacades([BUILDING, { ...BUILDING, id: 'second', x: -40 }], { profile: REALITY_PROFILES['pc-high'] });
  assert.deepEqual(a, b);
});

test('windows avoid the shopfront row and the long faces plus one end get detail', () => {
  const grid = facadeGrid(BUILDING);
  const plan = planFacadeDetail(BUILDING, { profile: REALITY_PROFILES['pc-high'] });
  const faces = new Set(plan.windows.map((win) => win.face));
  detailFaces(BUILDING).forEach((face) => assert.ok(faces.has(face.id), `${face.id} has no detail`));
  const groundTop = BUILDING.height * (1 - (grid.floors - 1) / grid.floors);
  plan.windows.forEach((win) => {
    assert.ok(win.y > groundTop * 0.6, 'no surround cuts through the storefront band');
  });
});

test('a lot or a custom landmark is never dressed', () => {
  assert.equal(planFacadeDetail({ ...BUILDING, style: 'lot' }, { profile: REALITY_PROFILES['pc-high'] }), null);
  assert.equal(planFacadeDetail({ ...BUILDING, custom: 'crown' }, { profile: REALITY_PROFILES['pc-high'] }), null);
});

test('instanced facade detail is a fixed set of meshes', () => {
  const built = buildFacadeDetail({ buildings: [BUILDING], profile: REALITY_PROFILES['pc-high'], surfaces });
  assert.equal(built.group.name, 'reality-architecture');
  assert.ok(built.stats.windows > 0);
  assert.ok(built.stats.meshes <= 8, 'the district pays at most eight draws for facade detail');
  assert.equal(built.group.children.length, built.stats.meshes);
  built.group.children.forEach((child) => {
    assert.ok(child.isInstancedMesh, `${child.name} is instanced`);
    assert.equal(child.count, built.stats[
      child.name === 'reality-window-frames' ? 'windows'
        : child.name === 'reality-stone-trim' ? 'stoneTrim'
          : child.name === 'reality-mullions' ? 'mullions'
            : child.name === 'reality-window-boxes' ? 'windowBoxes'
              : child.name === 'reality-window-planting' ? 'windowBoxes'
                : child.name === 'reality-service-doors' ? 'doors'
                : child.name === 'reality-cornice-brackets' ? 'brackets'
                  : child.name === 'reality-chimneys' ? 'chimneys'
                    : 'windows'
    ]);
  });
});

test('instances are emitted at the building, not at the district origin', () => {
  const far = { ...BUILDING, id: 'far-block', x: 124, z: -61 };
  const built = buildFacadeDetail({ buildings: [far], profile: REALITY_PROFILES['pc-high'], surfaces });
  const frames = built.group.children.find((child) => child.name === 'reality-window-frames');
  assert.ok(frames, 'frames exist');
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  for (let i = 0; i < frames.count; i += 1) {
    frames.getMatrixAt(i, matrix);
    position.setFromMatrixPosition(matrix);
    // A facade instance belongs on this footprint (within half a metre of its
    // wall), never at 0,0 where the district root sits.
    assert.ok(
      Math.abs(position.x - far.x) <= far.w / 2 + 1 && Math.abs(position.z - far.z) <= far.d / 2 + 1,
      `window ${i} landed at ${position.x.toFixed(1)},${position.z.toFixed(1)}`,
    );
  }
});

test('planting is deterministic and stays inside the profile budget', () => {
  const buildings = [BUILDING, { ...BUILDING, id: 'open-lot', style: 'lot', w: 30, d: 30 }];
  const profile = REALITY_PROFILES['mobile-balanced'];
  const plan = planVegetation({ buildings, profile });
  assert.ok(plan.grass.length <= profile.grassTufts);
  assert.ok(plan.shrubs.length <= profile.shrubs);
  assert.ok(plan.trees.length <= profile.parkTrees);
  assert.ok(plan.trees.length > 0, 'the open lot gets a park tree');
  assert.deepEqual(plan, planVegetation({ buildings, profile }));
  // Nothing grows through a wall: every shrub sits outside its building.
  plan.shrubs.forEach((shrub) => {
    const outside = buildings.some((building) => building.style !== 'lot'
      && Math.abs(shrub.x - building.x) <= building.w / 2 + 0.2
      && Math.abs(shrub.z - building.z) <= building.d / 2 + 0.2);
    assert.equal(outside, false, 'shrub placed inside a footprint');
  });
});

test('the planting layer builds instanced meshes within budget', () => {
  const built = buildVegetation({
    buildings: [BUILDING, { ...BUILDING, id: 'open-lot', style: 'lot', w: 30, d: 30 }],
    profile: REALITY_PROFILES['pc-high'],
    surfaces,
  });
  assert.ok(built.group.children.length >= 3);
  built.group.children.forEach((child) => assert.ok(child.isInstancedMesh));
  assert.ok(built.stats.triangles > 0);
});

test('wetness darkens and glosses the road, and drying restores it', () => {
  const material = {
    color: new THREE.Color(0.5, 0.5, 0.5),
    roughness: 0.96,
    metalness: 0.04,
    envMapIntensity: 1,
    userData: {},
  };
  const dry = { color: material.color, roughness: material.roughness, metalness: material.metalness };
  applyWetness([material], 1);
  assert.ok(material.roughness < dry.roughness, 'wet asphalt is smoother');
  assert.ok(material.metalness > dry.metalness, 'wet asphalt reflects more');
  applyWetness([material], 0);
  assert.equal(material.roughness, dry.roughness);
  assert.equal(material.metalness, dry.metalness);
  assert.equal(material.color.getHex(), new THREE.Color(0.5, 0.5, 0.5).getHex());
});

test('rain ripples exist only when the street is wet', () => {
  const field = createSplashField({ carriageways: [{ x: 0, z: 0, w: 30, d: 30 }], profile: REALITY_PROFILES['pc-high'] });
  assert.equal(field.active, 0);
  assert.equal(field.mesh.visible, false);
  const wet = field.setWetness(0.5);
  assert.ok(wet.active > 0);
  assert.equal(field.mesh.visible, true);
  assert.equal(field.mesh.count, wet.active);
  field.setWetness(0);
  assert.equal(field.mesh.visible, false);
  assert.equal(field.mesh.count, 0);
  field.dispose();
});

test('an invalid profile override throws instead of shrinking silently', () => {
  assert.throws(() => realityProfileWith(REALITY_PROFILES['pc-high'], { windowsPerBuilding: 1.5 }), RangeError);
  assert.throws(() => realityProfileWith(REALITY_PROFILES['pc-high'], { planterShare: 2 }), RangeError);
  assert.equal(resolveRealityProfile('pc').id, 'pc-high');
  assert.equal(resolveRealityProfile('tv').id, 'pc-high');
  assert.equal(resolveRealityProfile('mobile-low').id, 'mobile-low');
  assert.equal(resolveRealityProfile('mobile-balanced').id, 'mobile-balanced');
});

test('licence-free geography is refused before a tile is planned', () => {
  const collection = { type: 'FeatureCollection', features: [] };
  assert.throws(
    () => streamGeoWorld({ collection, origin: [-80.84, 35.22], source: 'x', license: '', version: '1' }),
    /provenance required/,
  );
  assert.throws(
    () => streamGeoWorld({ collection, origin: [-80.84, 35.22], source: '', license: 'ODbL-1.0', version: '1' }),
    /provenance required/,
  );
});

test('licensed geography streams inside a profile tile budget', () => {
  const collection = {
    type: 'FeatureCollection',
    features: [{
      type: 'Feature',
      id: 'i77',
      properties: { highway: 'motorway', name: 'I-77', lanes: 4 },
      geometry: { type: 'LineString', coordinates: [[-80.84, 35.22], [-80.83, 35.23]] },
    }],
  };
  const streamed = streamGeoWorld({
    collection,
    origin: [-80.84, 35.22],
    source: 'test fixture (synthetic)',
    license: 'CC0-1.0',
    version: '1',
    profile: 'mobile-low',
  });
  assert.equal(streamed.stats.roads, 1);
  assert.equal(streamed.provenance.license, 'CC0-1.0');
  assert.ok(streamed.residency.desired.length <= 4);
  assert.ok(streamed.stats.load <= 5);
});
