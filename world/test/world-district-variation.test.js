/**
 * A second district, end to end.
 *
 * The plan already proved the building mix differs. This suite builds the
 * Harborline preset through `buildDistrict()` itself and checks the world that
 * comes back: colliders, map, landmarks, NPCs, spawns, mission anchors and the
 * navigation graph must all describe Harborline, not Midtown. The authored
 * Midtown preset is built the same way and pinned, so the configurable path did
 * not move the shipped district.
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { buildDistrict } from '../src/world/game/city.js';
import {
  HARBORLINE_DISTRICT,
  MIDTOWN_DISTRICT,
  planDistrict,
} from '../src/world/data/district-config.js';
import {
  DISTRICT_BUILDINGS,
  DISTRICT_LANDMARKS,
  DISTRICT_NPCS,
  buildDistrictMap,
  districtColliders,
  pointInCollider,
} from '../src/world/data/district.js';

const dom = installDom();
after(() => dom.restore());

const settings = { propDensity: 1, dynamicLights: 2, anisotropy: 4, detail: 'high' };

test('the Harborline preset builds a complete district of its own', () => {
  const plan = planDistrict(HARBORLINE_DISTRICT);
  const scene = buildDistrict({ district: HARBORLINE_DISTRICT, settings, quality: 'pc' });

  assert.equal(scene.district.id, 'harborline');
  assert.equal(scene.district.name, 'Harborline Docks');
  assert.equal(scene.district.buildings, 9);
  assert.deepEqual(scene.district.mix, { glass: 3, warehouse: 3, deco: 2, bank: 1 });

  // Buildings: every collider belongs to a planned footprint, and Midtown's
  // absent buildings do not leave invisible walls behind.
  const buildingTags = new Set(DISTRICT_BUILDINGS.map((building) => building.id));
  const sceneTags = new Set(scene.colliders.map((collider) => collider.tag));
  const plannedIds = new Set(plan.buildings.map((building) => building.id));
  sceneTags.forEach((tag) => {
    if (buildingTags.has(tag)) assert.ok(plannedIds.has(tag), `${tag} is a Midtown wall in Harborline`);
  });
  assert.ok(sceneTags.has('east-tower'));
  assert.ok(sceneTags.has('west-depot'));
  assert.equal(sceneTags.has('neon-room'), false, 'no wall where Harborline has no building');
  assert.equal(sceneTags.has('studio-808'), false);
  assert.equal(sceneTags.has('lot-wall'), false, 'the park-and-ride lot is not in this mix');
  assert.equal(sceneTags.has('arcade-post'), false, 'the arcade is an authored Midtown feature');

  // Map: built from the same plan, not the Midtown constants.
  assert.equal(scene.map.district, 'Harborline Docks');
  assert.equal(scene.map.buildings.length, plan.buildings.filter((b) => b.style !== 'lot').length);
  assert.deepEqual(
    scene.map.buildings.map((building) => `${building.x}:${building.z}`),
    plan.buildings.filter((b) => b.style !== 'lot').map((b) => `${b.x}:${b.z}`),
  );
  assert.equal(scene.map.zones.length, 0, 'Midtown venue zones do not survive into another district');

  // Landmarks and NPCs exist only where the plan built their place.
  const landmarkBuildingIds = new Set(plan.buildings.map((building) => building.landmarkId).filter(Boolean));
  assert.equal(scene.landmarks.length, 9);
  scene.landmarks.forEach((landmark) => {
    assert.ok(landmarkBuildingIds.has(landmark.id), `${landmark.id} has no building in Harborline`);
  });
  assert.equal(scene.landmarks.some((landmark) => landmark.id === 'neon-room'), false);
  assert.deepEqual(scene.npcs.map((npc) => npc.id), ['ade-okonkwo', 'dee-marchetti', 'otis-bram']);
  scene.npcs.forEach((npc) => {
    const workplace = plan.buildings.find((building) => building.id === npc.workplace || building.landmarkId === npc.workplace);
    assert.ok(workplace, `${npc.id} works at a venue this district does not have`);
  });

  // Spawns and mission anchors are safe and point at a real landmark.
  [scene.spawn, scene.freeRoamSpawn, scene.vanSpawn].forEach((point) => {
    assert.equal(pointInCollider(point, scene.colliders), false, `spawn ${JSON.stringify(point)} is inside a wall`);
  });
  const triggerTarget = scene.landmarks.find(
    (landmark) => Math.hypot(landmark.entrance.x - scene.triggers.venue.x, landmark.entrance.z - scene.triggers.venue.z) < 1,
  );
  assert.ok(triggerTarget, 'the venue objective ring sits on a built landmark door');

  // The authored Midtown street layers are off, and the graph still builds.
  assert.equal(scene.chesterFuelBay, undefined);
  assert.equal(scene.root.getObjectByName('charlotte-town-plaza'), undefined);
  assert.equal(scene.street2026, null);
  assert.equal(scene.studioRow, null);
  assert.equal(scene.streetLife, null);
  assert.ok(scene.nav.nodes > 0, `expected a navigation graph, got ${scene.nav.nodes}`);
  assert.ok(scene.root.children.length > 0);
  assert.doesNotThrow(() => scene.setEvents([{ venueId: 'neon-room', venueName: 'The Neon Room', label: 'Doors', hour: 22 }]));
});

test('the Midtown preset still builds the authored district exactly', () => {
  const scene = buildDistrict({ district: MIDTOWN_DISTRICT, settings, quality: 'pc' });

  assert.equal(scene.district.id, 'midtown');
  assert.equal(scene.district.buildings, DISTRICT_BUILDINGS.length);
  assert.deepEqual(scene.landmarks, DISTRICT_LANDMARKS);
  assert.deepEqual(scene.npcs, DISTRICT_NPCS);
  const authoredMap = buildDistrictMap();
  assert.deepEqual(scene.map, {
    ...authoredMap,
    buildings: [...authoredMap.buildings,
      { x: 69.9, z: 88.4, w: 12.1, d: 9, label: 'UNC Charlotte · Rowe Arts' },
      { x: 70.1, z: 3.18, w: 15.5, d: 14, label: 'ImaginOn · Public Reading Room' },
      { x: 71.7, z: -51, w: 13.8, d: 15.2, label: 'Downtown Charlotte Post Office' },
      { x: 69.65, z: -70.8, w: 15.1, d: 17.8, label: 'Charlotte Fire Station 1' },
      { x: 120, z: 175.75, w: 17.8, d: 13.5, label: 'Town Center Market & Fuel' }],
    zones: [...authoredMap.zones,
      { x: 70.4, z: 98.85, r: 5, label: 'UNC Charlotte · Belk Plaza' },
      { x: 70.35, z: 116.2, w: 15.8, d: 18.8, r: 9, label: 'UNC Charlotte · practice field' },
      { x: 70.1, z: 3.18, r: 5, label: 'ImaginOn · Public Reading Room' },
      { x: 71.7, z: -51, r: 5.3, label: 'Downtown Charlotte Post Office' },
      { x: 78.95, z: -70.8, r: 3.1, label: 'Charlotte Fire Station 1' },
      { x: 127, z: 167, r: 13, label: 'Town Center Market & Fuel' }],
  }, 'the authored Midtown map changes only by the additive campus and civic entries');
  assert.deepEqual(
    scene.colliders.filter((collider) => DISTRICT_BUILDINGS.some((building) => building.id === collider.tag)),
    districtColliders().filter((collider) => DISTRICT_BUILDINGS.some((building) => building.id === collider.tag)),
  );
  const tags = new Set(scene.colliders.map((collider) => collider.tag));
  assert.ok(tags.has('lot-wall'));
  assert.ok(tags.has('arcade-post'));
  assert.ok(scene.street2026, 'the authored Studio Row street is still built');
  assert.ok(scene.studioRow);
  assert.ok(scene.streetLife, 'street life is still built');
  assert.deepEqual(scene.spawn, { x: -44, z: -105, heading: Math.PI / 2 });
  assert.deepEqual(scene.triggers.venue, { x: 40, z: -30, radius: 9 });
});
