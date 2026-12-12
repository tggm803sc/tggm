/**
 * District variation: one builder, several configurations.
 *
 * These tests plan a district without a renderer and assert the two things the
 * task asks for: a second district is built from config alone, and two configs
 * produce different building mixes from the same builder. The Midtown preset is
 * also pinned to the authored bank, so making the district configurable did not
 * quietly change the district that ships.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BENCH_SITES,
  BIN_SITES,
  DISTRICT_PRESETS,
  HARBORLINE_DISTRICT,
  HYDRANT_SITES,
  MIDTOWN_DISTRICT,
  PLANTER_SITES,
  districtConfig,
  planDistrict,
  sampleByDensity,
} from '../src/world/data/district-config.js';
import {
  DISTRICT_BUILDINGS,
  DISTRICT_LANDMARKS,
  DISTRICT_NPCS,
  RETAIL_UNITS,
  STREET_TREES,
  SIDEWALK_STALLS,
  buildDistrictMap,
  districtColliders,
} from '../src/world/data/district.js';

const authoredStorefronts = DISTRICT_BUILDINGS.filter((building) => building.storefront).length;

test('the Midtown preset reproduces the authored district exactly', () => {
  const plan = planDistrict(MIDTOWN_DISTRICT);
  assert.equal(plan.id, 'midtown');
  assert.deepEqual(plan.buildings, DISTRICT_BUILDINGS, 'no footprint, order, height or storefront changed');
  assert.equal(plan.stats.buildings, DISTRICT_BUILDINGS.length);
  assert.equal(plan.stats.storefronts, authoredStorefronts);
  assert.equal(plan.furniture.stalls.length, SIDEWALK_STALLS.length);
  assert.equal(plan.furniture.trees.length, STREET_TREES.length);
  assert.equal(plan.furniture.benches.length, BENCH_SITES.length);
  assert.equal(plan.furniture.planters.length, PLANTER_SITES.length);
  assert.equal(plan.furniture.hydrants.length, HYDRANT_SITES.length);
  assert.equal(plan.furniture.bins.length, BIN_SITES.length);
  assert.equal(plan.furniture.arcades, true);
  assert.equal(plan.furniture.parklets, true);
  assert.equal(plan.lighting.practicals, 6);
  assert.equal(plan.lighting.streetlights.length, 18);
});

test('a second district is built from config alone, with a different building mix', () => {
  const midtown = planDistrict(MIDTOWN_DISTRICT);
  const harborline = planDistrict(HARBORLINE_DISTRICT);

  assert.equal(harborline.id, 'harborline');
  assert.equal(harborline.name, 'Harborline Docks');
  assert.equal(harborline.buildings.length, 9, 'the mix, not the authored bank, sizes the district');
  assert.deepEqual(harborline.stats.mix, { glass: 3, warehouse: 3, deco: 2, bank: 1 });
  assert.notDeepEqual(harborline.stats.mix, midtown.stats.mix, 'same builder, different mix');

  // The mix selects real authored footprints; it does not invent geometry.
  const authoredIds = new Set(DISTRICT_BUILDINGS.map((building) => building.id));
  harborline.buildings.forEach((building) => {
    assert.ok(authoredIds.has(building.id), `${building.id} is not an authored footprint`);
  });
  const glass = harborline.buildings.filter((building) => building.style === 'glass');
  assert.equal(glass.length, 3);
  assert.ok(glass.every((building) => building.height > 25), 'the glass towers carry the dock skyline');
});

test('the plan owns the world: landmarks, NPCs, colliders and the map', () => {
  const midtown = planDistrict(MIDTOWN_DISTRICT);
  const harborline = planDistrict(HARBORLINE_DISTRICT);

  // Midtown plans the authored world back, unchanged.
  assert.deepEqual(midtown.landmarks, DISTRICT_LANDMARKS);
  assert.deepEqual(midtown.npcs, DISTRICT_NPCS);
  assert.deepEqual(midtown.map, buildDistrictMap());
  assert.deepEqual(midtown.colliders, districtColliders());
  assert.deepEqual(midtown.features, { studioRow: true, streetLife: true, events: true, signage: true });

  // Harborline plans its own nine buildings and nine landmark doors (the Midtown
  // glass tower and warehouse now carry landmark IDs too).
  assert.equal(harborline.landmarks.length, 9);
  assert.equal(harborline.map.district, 'Harborline Docks');
  assert.equal(harborline.map.buildings.length, 9);
  assert.equal(harborline.map.zones.length, 0);
  assert.equal(harborline.npcs.length, 3);
  assert.equal(harborline.colliders.some((collider) => collider.tag === 'neon-room'), false);
  assert.equal(harborline.colliders.some((collider) => collider.tag === 'lot-wall'), false);
  assert.deepEqual(harborline.features, { studioRow: false, streetLife: false, events: false, signage: false });
  const landmarkNames = new Set(harborline.landmarks.map((landmark) => landmark.name));
  harborline.map.markers.forEach((marker) => {
    assert.ok(landmarkNames.has(marker.label), `${marker.label} is a marker without a landmark`);
  });
});

test('storefront density, furniture and lighting all come from the config', () => {
  const midtown = planDistrict(MIDTOWN_DISTRICT);
  const harborline = planDistrict(HARBORLINE_DISTRICT);

  assert.ok(harborline.stats.storefronts < midtown.stats.storefronts, 'half the shopfronts are lit');
  assert.ok(harborline.stats.storefronts > 0);
  harborline.buildings.forEach((building) => {
    if (building.landmarkId) {
      assert.equal(building.storefront, true, `${building.id} keeps the door its venue needs`);
    }
    assert.equal(typeof building.storefront, 'boolean');
  });
  harborline.buildings.forEach((building) => {
    if (!building.storefront) return;
    assert.ok(harborline.retail[building.id], `${building.id} is lit but has no retail units`);
  });

  assert.ok(harborline.furniture.stalls.length < midtown.furniture.stalls.length);
  assert.ok(harborline.furniture.trees.length < midtown.furniture.trees.length);
  assert.equal(harborline.furniture.hydrants.length, 0, 'a hydrant factor of 0 means none');
  assert.equal(harborline.furniture.arcades, false);
  assert.equal(harborline.furniture.parklets, false);

  assert.equal(harborline.lighting.character, 'cool');
  assert.equal(harborline.lighting.practicals, 3);
  assert.equal(harborline.lighting.poolTint, '#a8d8ff');
  assert.equal(harborline.lighting.streetlights.length, 9, 'every second lamp');
  assert.ok(harborline.lighting.streetlights.every((lamp) => harborline.lighting.streetlights.includes(lamp)));
});

test('the config scales height and never leaves a unit-less retail entry', () => {
  const harborline = planDistrict(HARBORLINE_DISTRICT);
  const tower = harborline.buildings.find((building) => building.id === 'east-tower');
  assert.equal(tower.height, 43.4, '31 m × 1.4');

  Object.entries(harborline.retail).forEach(([buildingId, units]) => {
    assert.ok(RETAIL_UNITS[buildingId], `${buildingId} has no authored retail units`);
    assert.equal(units.length, RETAIL_UNITS[buildingId].length);
  });
});

test('density sampling is exact, deterministic and keeps the authored order', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f'];
  assert.deepEqual(sampleByDensity(items, 1), items);
  assert.deepEqual(sampleByDensity(items, 0), []);
  assert.deepEqual(sampleByDensity(items, 0.5), ['b', 'd', 'f']);
  assert.deepEqual(sampleByDensity(items, 0.5), sampleByDensity(items, 0.5));
  assert.equal(sampleByDensity(items, 0.34).length, 2);
});

test('a broken config fails loudly instead of building a quiet second district', () => {
  assert.throws(() => planDistrict({ ...MIDTOWN_DISTRICT, id: '' }), TypeError);
  assert.throws(() => planDistrict({ ...MIDTOWN_DISTRICT, storefrontDensity: 1.5 }), RangeError);
  assert.throws(() => planDistrict({ ...MIDTOWN_DISTRICT, heightScale: 0 }), RangeError);
  assert.throws(
    () => planDistrict({ ...MIDTOWN_DISTRICT, furniture: { ...MIDTOWN_DISTRICT.furniture, stalls: 2 } }),
    RangeError,
  );
  assert.throws(
    () => planDistrict({ ...MIDTOWN_DISTRICT, lighting: { ...MIDTOWN_DISTRICT.lighting, streetlightEvery: 0 } }),
    RangeError,
  );
  assert.throws(
    () => planDistrict({ ...HARBORLINE_DISTRICT, buildingMix: { venue: 99 } }),
    /cannot fill the mix/,
    'a quota the bank cannot meet is an error, not a smaller district',
  );
  assert.throws(() => districtConfig('not-a-district'), RangeError);
  assert.deepEqual(Object.keys(DISTRICT_PRESETS).sort(), ['harborline', 'midtown']);
});
