/**
 * Midtown city expansion — the two new enterable businesses, their hosts and
 * pedestrian routes, the avenue neon plan, and the adaptive quality policy.
 * Data-first: everything the renderer draws is asserted here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  DISTRICT_BOUNDS,
  DISTRICT_BUILDINGS,
  DISTRICT_LANDMARKS,
  DISTRICT_NPCS,
  NEON_SIGNS,
  PED_ROUTES,
  districtColliders,
  pointInCollider,
} from '../src/world/data/district.js';
import {
  VENUES,
  applyVenueAction,
  applyVenueShift,
  emptyVenueState,
  isVenueOpen,
  venueById,
  venueHoursLabel,
} from '../src/world/venues.js';
import { adaptiveQuality, PERFORMANCE_PROFILES } from '../src/world/game/engine.js';
import { mergeRoadPaint, mergeStaticProps } from '../src/world/game/city.js';
import { facadeTileSizeForDetail } from '../src/world/game/midtown-art.js';
import { activityAt, NPC_STATE } from '../src/world/npc-ai.js';

test('building facade texture resolution scales with the active visual detail tier', () => {
  assert.equal(facadeTileSizeForDetail('low'), 384, 'performance profile keeps the smallest atlas');
  assert.equal(facadeTileSizeForDetail('medium'), 512, 'balanced mobile preserves the existing atlas size');
  assert.equal(facadeTileSizeForDetail('high'), 768, 'high quality gets 2.25x the facade texel area');
  assert.equal(facadeTileSizeForDetail('ultra'), 1024, 'ultra gets 4x the facade texel area');
  assert.equal(facadeTileSizeForDetail('unknown'), 512, 'unknown tiers fall back safely');
});

const colliders = districtColliders();

test('seventeen businesses are enterable, and each has a matching landmark and building', () => {
  assert.equal(VENUES.length, 17);
  for (const venue of VENUES) {
    const landmark = DISTRICT_LANDMARKS.find((entry) => entry.id === venue.id);
    assert.ok(landmark, `${venue.id} has no landmark`);
    assert.equal(landmark.name, venue.name);
    assert.ok(landmark.opportunity.length > 20, `${venue.id} has no opportunity line`);
    assert.deepEqual(landmark.entrance, venue.entrance, `${venue.id} door and landmark disagree`);
    const building = DISTRICT_BUILDINGS.find((entry) => entry.landmarkId === venue.id);
    assert.ok(building, `${venue.id} has no lit building`);
    assert.ok(building.storefront, `${venue.id} needs a storefront`);
    assert.ok(!pointInCollider(venue.entrance, colliders), `${venue.id} door is inside a wall`);
  }
});

test('the diner and the record shop have real activities, shifts and hours', () => {
  const diner = venueById('meridian-diner');
  const shop = venueById('crown-records');
  assert.ok(diner && shop);
  assert.equal(diner.kind, 'diner');
  assert.equal(shop.kind, 'shop');
  assert.equal(isVenueOpen(diner, 12), true);
  assert.equal(isVenueOpen(diner, 23), false);
  assert.equal(isVenueOpen(shop, 12), true);
  assert.equal(isVenueOpen(shop, 22), false);
  assert.match(venueHoursLabel(diner), /07:00 – 22:00/);

  const meal = applyVenueAction('meridian-diner', emptyVenueState(), 'serve', { day: 5 });
  assert.equal(meal.state.meals, 1);
  assert.ok(meal.cash > 0 && meal.xp > 0);
  const sale = applyVenueAction('crown-records', emptyVenueState(), 'session', { day: 5 });
  assert.equal(sale.state.sales, 1);
  assert.equal(applyVenueAction('crown-records', emptyVenueState(), 'serve', { day: 5 }), null, 'wrong action is refused');

  const shift = applyVenueShift('meridian-diner', undefined, { day: 5, hour: 12 });
  assert.equal(shift.state.shifts, 1);
  assert.equal(shift.cash, diner.shift.pay);
  assert.equal(applyVenueShift('meridian-diner', shift.state, { day: 5, hour: 12 }), null);
  assert.equal(applyVenueShift('crown-records', undefined, { day: 5, hour: 8 }), null, 'closed shop pays nothing');
});

test('the new hosts live at their businesses and are on shift at night', () => {
  for (const id of ['cass-rowan', 'otis-bram', 'ade-okonkwo', 'dee-marchetti']) {
    const npc = DISTRICT_NPCS.find((entry) => entry.id === id);
    assert.ok(npc, `${id} is missing from the city cast`);
    assert.ok(venueById(npc.workplace), `${id} works somewhere that does not exist`);
    assert.equal(activityAt(npc.schedule, 21).state, NPC_STATE.WORK, `${id} is not on shift at 21:00`);
    assert.ok(npc.barks.length >= 3);
    assert.ok(npc.lines.idle && npc.lines.near);
    assert.ok(!pointInCollider(npc.position, colliders), `${id} stands inside a building`);
  }
  assert.ok(DISTRICT_NPCS.length >= 6);
});

test('the new sidewalk routes have schedules, barks and safe loiter points', () => {
  assert.ok(PED_ROUTES.length >= 10);
  for (const route of PED_ROUTES) {
    assert.ok(route.schedule.length >= 2, `${route.id} has no schedule`);
    assert.ok(route.barks.length >= 3, `${route.id} has no barks`);
    assert.ok(!pointInCollider(route.place, colliders), `${route.id} loiters inside a building`);
    route.points.forEach((point) => {
      assert.ok(point.x >= DISTRICT_BOUNDS.minX && point.x <= DISTRICT_BOUNDS.maxX, `${route.id} point outside x bounds`);
      assert.ok(point.z >= DISTRICT_BOUNDS.minZ && point.z <= DISTRICT_BOUNDS.maxZ, `${route.id} point outside z bounds`);
    });
  }
  assert.ok(PED_ROUTES.some((route) => route.id === 'diner-walk'));
  assert.ok(PED_ROUTES.some((route) => route.id === 'crown-walk'));
  assert.ok(PED_ROUTES.some((route) => route.id === 'depot-walk'));
  assert.ok(PED_ROUTES.some((route) => route.id === 'harborline-walk'));
});

test('the avenue neon plan is placed inside the district and points at real rooms', () => {
  assert.equal(NEON_SIGNS.length, 8);
  const ids = new Set(NEON_SIGNS.map((sign) => sign.id));
  assert.equal(ids.size, NEON_SIGNS.length);
  for (const sign of NEON_SIGNS) {
    assert.match(sign.color, /^#[0-9a-f]{6}$/i);
    assert.ok(sign.width > 2 && sign.height > 1);
    assert.ok(sign.title && sign.subtitle);
    assert.ok(sign.x >= DISTRICT_BOUNDS.minX && sign.x <= DISTRICT_BOUNDS.maxX);
    assert.ok(sign.z >= DISTRICT_BOUNDS.minZ && sign.z <= DISTRICT_BOUNDS.maxZ);
    assert.ok(Number.isFinite(sign.rotation));
  }
  const labels = NEON_SIGNS.map((sign) => sign.title).join(' ');
  assert.match(labels, /DINER/);
  assert.match(labels, /CROWN/);
  assert.match(labels, /HARBORLINE/);
  assert.match(labels, /DEPOT/);
});

test('static prop batching preserves placement and skips runtime-owned meshes', () => {
  const root = new THREE.Group();
  const trim = new THREE.MeshStandardMaterial({ color: '#6c4a3d', roughness: 0.85, metalness: 0.12 });
  const left = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), trim);
  left.position.set(10, 0.5, 0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), trim);
  right.position.set(14, 0.5, 0);
  right.rotation.y = Math.PI / 2;
  const protectedProp = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), trim);
  protectedProp.position.set(0, 4, 0);
  const roadMaterial = new THREE.MeshStandardMaterial({ color: '#20242b' });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), roadMaterial);
  const textured = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ map: new THREE.Texture() }));
  root.add(left, right, protectedProp, road, textured);

  mergeStaticProps(root, { skip: [protectedProp], skipMaterials: new Set([roadMaterial]) });

  const batchGroup = root.children.find((child) => child.name === 'static-props');
  assert.equal(batchGroup?.children.length, 1, 'the two matching trims become one draw call');
  const batch = batchGroup?.children.find((child) => child.name === 'static-batch');
  assert.ok(batch, 'a batch was added');
  assert.equal(left.parent, null, 'a merged source leaves the scene');
  assert.equal(right.parent, null, 'a merged source leaves the scene');
  batch.geometry.computeBoundingBox();
  assert.ok(batch.geometry.boundingBox.min.x <= 9.51, 'the baked world position survives');
  assert.ok(batch.geometry.boundingBox.max.x >= 14.49, 'the baked world position survives');
  assert.ok(batch.geometry.boundingBox.max.y <= 1.01, 'the baked height survives');
  assert.equal(protectedProp.parent, root, 'a skipped mesh is untouched');
  assert.equal(road.parent, root, 'a runtime-owned material is untouched');
  assert.equal(textured.parent, root, 'a textured mesh is untouched');
});

test('static props merge inside spatial chunks instead of across the map', () => {
  const root = new THREE.Group();
  const trim = new THREE.MeshStandardMaterial({ color: '#5a5044', roughness: 0.85, metalness: 0.12 });
  const at = (x, z = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), trim);
    mesh.position.set(x, 0.5, z);
    return mesh;
  };
  const near = [at(0), at(2)];
  const far = [at(200), at(202)];
  root.add(...near, ...far);

  mergeStaticProps(root, { chunkSize: 80 });

  const batchGroup = root.children.find((child) => child.name === 'static-props');
  assert.equal(batchGroup?.children.length, 2, 'each populated chunk becomes its own batch');
  const bounds = batchGroup.children.map((batch) => {
    batch.geometry.computeBoundingBox();
    return batch.geometry.boundingBox;
  });
  assert.ok(bounds.some((box) => box.max.x < 80), 'the near chunk stays local');
  assert.ok(bounds.some((box) => box.min.x > 160), 'the far chunk stays local');
  assert.equal(bounds.filter((box) => box.min.x < 80 && box.max.x > 160).length, 0, 'no batch spans the map');
});

test('road paint merges by material without moving a single marking', () => {
  const yellow = new THREE.MeshBasicMaterial({ color: '#d8c98a', transparent: true, opacity: 0.6 });
  const white = new THREE.MeshBasicMaterial({ color: '#cfd6dd', transparent: true, opacity: 0.3 });
  const marks = [];
  for (let i = 0; i < 12; i += 1) {
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 6), i % 3 ? yellow : white);
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(i * 2, 0.035, -i * 4);
    marks.push(mark);
  }

  const batches = mergeRoadPaint(marks);
  assert.equal(batches.length, 2, 'one draw per paint material');
  const totals = batches.reduce((sum, batch) => sum + batch.geometry.attributes.position.count, 0);
  assert.equal(totals, 12 * 4, 'every plane survives the merge');
  batches.forEach((batch) => {
    batch.geometry.computeBoundingBox();
    assert.ok(batch.geometry.boundingBox.min.x < batch.geometry.boundingBox.max.x);
    assert.ok(batch.geometry.boundingBox.min.z < batch.geometry.boundingBox.max.z);
  });
  assert.ok(batches.some((batch) => batch.material === white));
  assert.ok(batches.some((batch) => batch.material === yellow));
});

test('adaptive quality lowers resolution and draw distance only under load', () => {
  assert.equal(PERFORMANCE_PROFILES.mobile.frameRate, 30);
  const fast = adaptiveQuality({ fps: 60, pixelRatio: 2, drawDistance: 220 });
  assert.equal(fast.scale, 1);
  assert.equal(fast.pixelRatio, 2);
  assert.equal(fast.drawDistance, 220);

  const slow = adaptiveQuality({ fps: 18, pixelRatio: 2, drawDistance: 220 });
  assert.ok(slow.scale < 1);
  assert.ok(slow.pixelRatio < 2);
  assert.ok(slow.drawDistance < 220);
  assert.ok(slow.drawDistance >= 70);

  const floor = adaptiveQuality({ fps: 1, pixelRatio: 1, drawDistance: 95, minScale: 0.6 });
  assert.equal(floor.scale, 0.6);
  assert.equal(floor.pixelRatio, 0.75, 'resolution never drops below 0.75x');

  const unknown = adaptiveQuality({ fps: 0, pixelRatio: 1.5, drawDistance: 95 });
  assert.equal(unknown.scale, 1);
  assert.equal(unknown.pixelRatio, 1.5);
});
