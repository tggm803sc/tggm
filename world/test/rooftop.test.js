/**
 * Rooftop plant tests.
 *
 * The layer is planned from the real district footprints, so these prove the
 * three things a screenshot cannot: every unit is on its own roof, no two units
 * intersect, and a smaller profile gets strictly less plant.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { DISTRICT_BUILDINGS } from '../src/world/data/district.js';
import { measureAll, measureRooftops } from '../scripts/rooftop-lod-measure.mjs';
import { roofBillboardBox } from '../src/world/game/city.js';
import {
  planRooftops,
  rooftopBudget,
  createRooftops,
} from '../src/world/game/rooftop-kit.js';

const buildingById = new Map(DISTRICT_BUILDINGS.map((entry) => [entry.id, entry]));

function footprint(item) {
  if (item.type === 'duct') return item.rotation ? { x: item.d, z: item.w } : { x: item.w, z: item.d };
  if (item.type === 'pipe') return { x: item.d, z: item.w };
  return { x: item.w, z: item.d };
}

test('every profile name the engine uses resolves to one rooftop budget', () => {
  assert.equal(rooftopBudget('pc-high').key, 'pc');
  assert.equal(rooftopBudget('pc').key, 'pc');
  assert.equal(rooftopBudget('ultra').key, 'ultra');
  assert.equal(rooftopBudget('medium').key, 'medium');
  assert.equal(rooftopBudget('pc-low').key, 'low');
  assert.equal(rooftopBudget('mobile').key, 'mobile');
  assert.equal(rooftopBudget('android').key, 'mobile');
  assert.equal(rooftopBudget(undefined).key, 'pc', 'unknown profiles fall back to pc');
});

test('plant stands on its own roof and clear of the parapet', () => {
  const { items } = planRooftops(DISTRICT_BUILDINGS, { profile: 'pc' });
  assert.ok(items.length > 40, `expected real roof plant, got ${items.length}`);
  items.forEach((item) => {
    const building = buildingById.get(item.buildingId);
    assert.ok(building, `${item.buildingId} is a real footprint`);
    assert.ok(item.y >= building.height, 'sits on the roof, not in it');
    const size = footprint(item);
    const margin = 0.5;
    assert.ok(
      item.x - size.x / 2 >= building.x - building.w / 2 + margin,
      `${item.type} crosses the west parapet of ${item.buildingId}`,
    );
    assert.ok(
      item.x + size.x / 2 <= building.x + building.w / 2 - margin,
      `${item.type} crosses the east parapet of ${item.buildingId}`,
    );
    assert.ok(
      item.z - size.z / 2 >= building.z - building.d / 2 + margin,
      `${item.type} crosses the north parapet of ${item.buildingId}`,
    );
    assert.ok(
      item.z + size.z / 2 <= building.z + building.d / 2 - margin,
      `${item.type} crosses the south parapet of ${item.buildingId}`,
    );
  });
});

test('Uptown storefronts do not expand the optional roof plant footprint', () => {
  const ids = new Set(['afterline', 'violet-switch']);
  for (const profile of ['mobile-low', 'pc-ultra']) {
    const { items } = planRooftops(DISTRICT_BUILDINGS, { profile });
    assert.ok(items.length > 0, 'existing buildings keep their roof plant');
    assert.ok(items.every(item => !ids.has(item.buildingId)));
  }
});

test('no two units on one roof intersect', () => {
  ['pc', 'ultra', 'mobile'].forEach((profile) => {
    const { items } = planRooftops(DISTRICT_BUILDINGS, { profile });
    const byBuilding = new Map();
    items.forEach((item) => {
      if (!byBuilding.has(item.buildingId)) byBuilding.set(item.buildingId, []);
      byBuilding.get(item.buildingId).push(item);
    });
    byBuilding.forEach((roof, id) => {
      for (let a = 0; a < roof.length; a += 1) {
        for (let b = a + 1; b < roof.length; b += 1) {
          const first = footprint(roof[a]);
          const second = footprint(roof[b]);
          const overlapX = Math.min(roof[a].x + first.x / 2, roof[b].x + second.x / 2) - Math.max(roof[a].x - first.x / 2, roof[b].x - second.x / 2);
          const overlapZ = Math.min(roof[a].z + first.z / 2, roof[b].z + second.z / 2) - Math.max(roof[a].z - first.z / 2, roof[b].z - second.z / 2);
          assert.ok(overlapX <= 1e-9 || overlapZ <= 1e-9, `${profile}: ${roof[a].type} and ${roof[b].type} overlap on ${id}`);
        }
      }
    });
  });
});

test('the same seed plans the same roof plant, a different seed does not', () => {
  const first = planRooftops(DISTRICT_BUILDINGS, { profile: 'pc', seed: 7 });
  const again = planRooftops(DISTRICT_BUILDINGS, { profile: 'pc', seed: 7 });
  const other = planRooftops(DISTRICT_BUILDINGS, { profile: 'pc', seed: 8 });
  assert.deepEqual(first, again);
  assert.notDeepEqual(first.items, other.items, 'seed changes placements, not just counts');
});

test('a smaller profile gets strictly less roof plant', () => {
  const keys = ['ultra', 'pc', 'medium', 'low', 'mobile'];
  const plans = keys.map((profile) => planRooftops(DISTRICT_BUILDINGS, { profile }));
  plans.forEach((plan, index) => {
    if (index === 0) return;
    assert.ok(
      plan.counts.total < plans[index - 1].counts.total,
      `${keys[index]} should place fewer units than ${keys[index - 1]}`,
    );
    assert.ok(plan.counts.buildings <= plans[index - 1].counts.buildings, 'and never more roofs');
  });
  const mobile = plans[plans.length - 1];
  const pc = plans[1];
  assert.ok(mobile.counts.buildings < pc.counts.buildings, 'mobile builds plant on fewer roofs');
  assert.ok(!mobile.budget.ducts && !mobile.budget.tank, 'mobile drops ductwork and tanks entirely');
});

test('the plan covers real roofs only, never the car park or the authored Crown', () => {
  const plan = planRooftops(DISTRICT_BUILDINGS, { profile: 'pc' });
  assert.ok(!plan.buildings.includes('south-lot'), 'a parking lot has no roof plant');
  assert.ok(!plan.buildings.includes('the-crown'), 'the Crown exterior is authored, not a box');
  plan.buildings.forEach((id) => {
    const building = buildingById.get(id);
    assert.ok(building.height > 0, `${id} is a building`);
    assert.notEqual(building.style, 'lot');
  });
});

test('the reported stats name the budget that produced the plan', () => {
  const pc = planRooftops(DISTRICT_BUILDINGS, { profile: 'pc-high' });
  assert.equal(pc.counts.profile, 'pc', 'pc-high reports the pc budget, not the engine profile name');
  assert.deepEqual(pc.counts.budget, {
    buildings: 1,
    units: 3,
    vents: 2,
    ducts: 1,
    tank: true,
    access: true,
    mast: true,
    pipes: 2,
  });
  const mobile = planRooftops(DISTRICT_BUILDINGS, { profile: 'mobile-balanced' });
  assert.equal(mobile.counts.profile, 'mobile');
  assert.equal(mobile.counts.budget.buildings, 0.35);
  assert.equal(mobile.counts.budget.units, 1);
  const built = createRooftops({ buildings: DISTRICT_BUILDINGS, profile: 'pc-ultra' });
  assert.equal(built.stats.profile, 'ultra', 'the builder carries the same budget identity');
  assert.equal(built.stats.budget.units, 4);
});

test('roof plant never intersects a rooftop billboard', () => {
  const boards = DISTRICT_BUILDINGS.filter((building) => roofBillboardBox(building));
  assert.equal(boards.length, 4, 'four district roofs carry a billboard');
  ['ultra', 'pc', 'medium', 'low', 'mobile'].forEach((profile) => {
    const { items } = planRooftops(DISTRICT_BUILDINGS, { profile });
    boards.forEach((building) => {
      const board = roofBillboardBox(building);
      // The board hangs beyond the north wall. If that ever stops being true,
      // the no-overlap assertion below is what catches the plant it lands on.
      assert.ok(
        board.max.z < building.z - building.d / 2,
        `${building.id}: the billboard must hang outside the roof, not above it`,
      );
      items
        .filter((item) => item.buildingId === building.id)
        .forEach((item) => {
          const size = footprint(item);
          const overlapX = Math.min(item.x + size.x / 2, board.max.x) - Math.max(item.x - size.x / 2, board.min.x);
          const overlapY = Math.min(item.y + item.h, board.max.y) - Math.max(item.y, board.min.y);
          const overlapZ = Math.min(item.z + size.z / 2, board.max.z) - Math.max(item.z - size.z / 2, board.min.z);
          const collides = overlapX > 0 && overlapY > 0 && overlapZ > 0;
          assert.ok(!collides, `${profile}: ${item.type} on ${building.id} intersects its rooftop billboard`);
        });
    });
  });
});

test('the mobile roof layer costs a handful of draw calls, so it needs no proxy tier', () => {
  // Measured with the district's own static merge, not estimated from unit
  // counts: 28 source meshes fold into 9 draw calls carrying 672 triangles.
  // A proxy tier could only remove those 9 calls and 672 triangles, which is
  // less than one storefront's worth of geometry — not worth a second art set.
  const mobile = measureRooftops('mobile-low');
  assert.equal(mobile.profile, 'mobile');
  assert.equal(mobile.plan.buildings, 7);
  assert.equal(mobile.plan.total, 14);
  assert.equal(mobile.sourceMeshes, 28);
  assert.ok(mobile.drawCalls <= 12, `mobile draw calls regressed to ${mobile.drawCalls}`);
  assert.ok(mobile.triangles <= 1200, `mobile triangles regressed to ${mobile.triangles}`);
  assert.ok(mobile.batchMaterials <= 3, `mobile batches use ${mobile.batchMaterials} materials`);
  // The merge must still be doing its job: fewer draw calls than source meshes.
  assert.ok(mobile.drawCalls < mobile.sourceMeshes, 'the static merge collapses the layer');
});

test('every smaller profile costs strictly less than the one above it', () => {
  const rows = measureAll();
  rows.forEach((row, index) => {
    if (index === 0) return;
    assert.ok(row.triangles < rows[index - 1].triangles, `${row.profile} must carry fewer triangles than ${rows[index - 1].profile}`);
    assert.ok(row.drawCalls <= rows[index - 1].drawCalls, `${row.profile} must not draw more batches than ${rows[index - 1].profile}`);
  });
  const pc = rows.find((row) => row.profile === 'pc');
  const mobile = rows.find((row) => row.profile === 'mobile');
  assert.ok(mobile.triangles < pc.triangles / 10, 'mobile carries under a tenth of the pc geometry');
});

test('the built layer reports the same counts it was planned from', () => {
  const small = DISTRICT_BUILDINGS.filter((entry) => ['neon-room', 'the-vault', 'meridian-festival'].includes(entry.id));
  const layer = createRooftops({ buildings: small, profile: 'pc' });
  assert.equal(layer.group.name, 'district-rooftops');
  assert.ok(layer.group.children.length > 0, 'the layer builds meshes');
  assert.deepEqual(layer.group.userData.rooftops, layer.stats);
  assert.equal(layer.profile, 'pc');
  assert.equal(layer.stats.buildings, 3);
  assert.ok(layer.stats.condenser >= 3, 'each roof gets at least one condenser');
});
