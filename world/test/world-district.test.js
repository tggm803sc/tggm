/**
 * Midtown district regression suite.
 *
 * The district is data first: these tests prove the roads, colliders, landmark
 * entrances, traffic loops and the third mission all agree with each other, so
 * a building you can see is a building the van cannot drive through.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  DISTRICT_BOUNDS,
  DISTRICT_BUILDINGS,
  DISTRICT_FREE_ROAM_SPAWN,
  DISTRICT_LANDMARKS,
  DISTRICT_ROADS,
  DISTRICT_SPAWN,
  DISTRICT_TRIGGERS,
  DISTRICT_VAN_SPAWN,
  INTERSECTIONS,
  PED_ROUTES,
  STREETLIGHTS,
  TRAFFIC_LANES,
  buildDistrictMap,
  collidersFromBuildings,
  districtColliders,
  loopLength,
  nearestLandmark,
  pointInCollider,
  sampleLoop,
} from '../src/world/data/district.js';
import { resolveObstacles, withinRadius } from '../src/world/driving.js';
import { createMissionRun, dispatchMissionEvent, missionSteps, objectiveList } from '../src/world/mission-state.js';
import { SCENES, missionById } from '../src/world/data/story.js';
import { runContinuityChecks } from '../src/world/continuity.js';
import { applyMissionResult, createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { LORE } from '../src/world/data/bible.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const colliders = districtColliders();

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

test('the district has a real street grid, four discoverable places and a safe spawn', () => {
  assert.ok(DISTRICT_ROADS.length >= 6);
  const roadIds = DISTRICT_ROADS.map((road) => road.id);
  assert.ok(roadIds.includes('meridian-ave'));
  ['studio-row', '8th-st', '9th-st', '10th-st'].forEach((id) => assert.ok(roadIds.includes(id), `${id} exists`));
  assert.ok(INTERSECTIONS.length >= 4);
  assert.ok(STREETLIGHTS.length >= 10);

  assert.ok(DISTRICT_LANDMARKS.length >= 3, 'at least three future mission locations');
  const ids = new Set(DISTRICT_LANDMARKS.map((landmark) => landmark.id));
  assert.equal(ids.size, DISTRICT_LANDMARKS.length);
  DISTRICT_LANDMARKS.forEach((landmark) => {
    assert.ok(landmark.name.length > 3);
    assert.ok(landmark.opportunity.length > 10, `${landmark.id} names a real opportunity`);
    assert.equal(pointInCollider(landmark.entrance, colliders), false, `${landmark.id} entrance is walkable`);
  });

  assert.equal(pointInCollider(DISTRICT_SPAWN, colliders), false, 'player spawn is not inside a building');
  assert.equal(pointInCollider(DISTRICT_FREE_ROAM_SPAWN, colliders), false, 'the gateway opening is walkable');

  // A projecting shopfront bay is solid to the player and the van.
  const shopColliders = collidersFromBuildings([
    { id: 'shop', x: 0, z: 0, w: 10, d: 10, height: 12, style: 'brick', storefront: true },
    { id: 'plain', x: 40, z: 0, w: 10, d: 10, height: 12, style: 'warehouse', storefront: false },
  ]);
  const shop = shopColliders.find((box) => box.tag === 'shop');
  const plain = shopColliders.find((box) => box.tag === 'plain');
  assert.equal(shop.maxZ, 5 + 0.3 + 0.55, 'the shopfront collider clears the bay piers');
  assert.equal(shop.minZ, -5 - 0.3 - 0.55, 'both long faces project');
  assert.equal(pointInCollider({ x: 0, z: 5.4 }, shopColliders), true, 'the bay face is solid');
  assert.equal(plain.maxZ, 5 + 0.3, 'a plain facade keeps its footprint');
  assert.equal(pointInCollider(DISTRICT_VAN_SPAWN, colliders), false, 'van spawn is not inside a building');

  // Every road and building sits inside the playable bounds.
  DISTRICT_ROADS.forEach((road) => {
    assert.ok(road.x - road.w / 2 >= DISTRICT_BOUNDS.minX && road.x + road.w / 2 <= DISTRICT_BOUNDS.maxX);
    assert.ok(road.z - road.d / 2 >= DISTRICT_BOUNDS.minZ && road.z + road.d / 2 <= DISTRICT_BOUNDS.maxZ);
  });
  DISTRICT_BUILDINGS.forEach((building) => {
    assert.ok(building.x - building.w / 2 > DISTRICT_BOUNDS.minX);
    assert.ok(building.z + building.d / 2 < DISTRICT_BOUNDS.maxZ);
  });
});

test('buildings stop the player and the van instead of letting them pass through', () => {
  const neon = DISTRICT_BUILDINGS.find((building) => building.id === 'neon-room');
  const inside = { x: neon.x, z: neon.z, speed: 9 };
  const pushed = resolveObstacles(inside, colliders, 1.45);
  assert.equal(pointInCollider(pushed, colliders), false, 'van is pushed out of the venue');
  assert.ok(Math.hypot(pushed.x - neon.x, pushed.z - neon.z) > 15);

  // Walking at a wall from outside is stopped at the wall, not past it.
  const wall = resolveObstacles({ x: neon.x, z: neon.minZ ?? neon.z - neon.d / 2 + 1, speed: 3 }, colliders, 0.42);
  assert.equal(pointInCollider(wall, colliders), false);

  const roadPoint = { x: 0, z: 0 };
  assert.equal(pointInCollider(roadPoint, colliders), false, 'the avenue itself is clear');
});

test('traffic lanes and pedestrian routes are closed loops on real roads', () => {
  assert.ok(TRAFFIC_LANES.length >= 3);
  TRAFFIC_LANES.forEach((lane) => {
    assert.ok(lane.points.length >= 4, `${lane.id} is a closed loop`);
    const length = loopLength(lane.points);
    assert.ok(length > 40, `${lane.id} has a usable length`);
    const start = sampleLoop(lane.points, 0);
    const wrapped = sampleLoop(lane.points, length);
    assert.ok(Math.abs(start.x - wrapped.x) < 0.001 && Math.abs(start.z - wrapped.z) < 0.001, `${lane.id} wraps`);
    const later = sampleLoop(lane.points, length * 0.25);
    assert.ok(Number.isFinite(later.heading));
    assert.ok(Math.hypot(later.x - start.x, later.z - start.z) > 1, `${lane.id} moves`);
  });

  PED_ROUTES.forEach((route) => {
    assert.ok(route.points.length >= 4);
    const length = loopLength(route.points);
    for (let i = 0; i < 12; i += 1) {
      const point = sampleLoop(route.points, (length / 12) * i);
      assert.equal(pointInCollider(point, colliders), false, `${route.id} pedestrian stays out of buildings`);
    }
  });
});

test('kerb arcades, stalls and planters are solid and leave a walking lane', () => {
  const boxes = districtColliders();
  assert.ok(boxes.filter((box) => box.tag === 'arcade-post').length > 40);
  assert.ok(boxes.some((box) => box.tag === 'stall-0'));
  assert.ok(boxes.some((box) => box.tag === 'tree-0'));
  assert.equal(pointInCollider({ x: 18.5, z: -78 }, boxes), true, 'stall counter is solid');
  assert.equal(pointInCollider({ x: -16.4, z: -68 }, boxes), true, 'tree planter is solid');
  assert.equal(pointInCollider({ x: 19.1, z: -84 }, boxes), true, 'arcade post is solid');
  assert.equal(pointInCollider({ x: 14.2, z: -60 }, boxes), false, 'kerb lane stays clear');
});

test('the minimap exposes roads, buildings and landmark pins for navigation', () => {
  const map = buildDistrictMap();
  assert.ok(map.roads.length >= 6);
  assert.ok(map.buildings.length >= 8);
  assert.ok(map.markers.length >= 3);
  map.markers.forEach((marker) => {
    assert.ok(Number.isFinite(marker.x) && Number.isFinite(marker.z));
    assert.ok(marker.label.length > 3);
    assert.match(marker.color, /^#[0-9a-f]{6}$/i);
  });
  const nearest = nearestLandmark({ x: 40, z: -34 });
  assert.equal(nearest.landmark.id, 'neon-room');
  assert.ok(nearest.distance < 3);
});

test('mission 3 drives the district, plays the room and pays out once', () => {
  const steps = missionSteps('m1-03-play-it-for-the-city');
  assert.equal(steps.length, 6);
  assert.deepEqual(
    steps.map((step) => step.event),
    ['enter-vehicle', 'arrive-venue', 'dialogue-complete', 'soundcheck-done', 'set-complete', 'pay-collected'],
  );

  let run = createMissionRun({ missionId: 'm1-03-play-it-for-the-city', now: 100 }).run;
  assert.equal(objectiveList(run)[0].state, 'active');
  const rejected = dispatchMissionEvent(run, { type: 'pay-collected' });
  assert.equal(rejected.ok, false, 'the payout cannot be skipped to');

  for (const step of steps) {
    const result = dispatchMissionEvent(run, { type: step.event, elapsed: 240, at: 900 });
    assert.equal(result.ok, true, `${step.objectiveId}: ${result.reason}`);
    run = result.run;
  }
  assert.equal(run.status, 'complete');
  assert.equal(run.completed.length, 6);
  assert.equal(run.rewards.cash, 1200, 'base 900 plus the 300 par bonus');
  assert.equal(run.rewards.reputation, 14);
  assert.equal(run.rewards.xp, 340);

  const mission = missionById('m1-03-play-it-for-the-city');
  assert.equal(mission.status, 'implemented');
  assert.equal(mission.playableSceneId, 'scene-district');
  assert.equal(mission.implementation.sceneId, 'scene-district');
  assert.ok(SCENES.some((scene) => scene.missionId === mission.id));
});

test('mission 3 rewards persist in the career save and grant a real district once', () => {
  const storage = memoryStorage();
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'District Runner' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  const mission = missionById('m1-03-play-it-for-the-city');

  const applied = applyMissionResult(created.save, {
    missionId: mission.id,
    rewards: { cash: 1200, reputation: 14, xp: 340, unlocks: mission.unlocks, districts: ['studio-row'] },
  });
  assert.equal(applied.ok, true);
  assert.ok(applied.save.progress.missionsCompleted.includes(mission.id));
  assert.ok(applied.save.progress.districtsUnlocked.includes('studio-row'));
  // D2: Midtown is the downtown map's own id, not a story district. Only the
  // eight LORE districts may appear in a save's unlock list.
  const storyDistricts = new Set(LORE.districts.map((district) => district.id));
  assert.equal(storyDistricts.has('midtown'), false, 'Midtown is not a story district');
  applied.save.progress.districtsUnlocked.forEach((id) => assert.ok(storyDistricts.has(id), `${id} is a story district`));
  assert.ok(applied.save.progress.missionsUnlocked.includes('m1-04-first-drop'));
  assert.equal(applied.save.profile.cash, profile.cash + 1200);

  const replay = applyMissionResult(applied.save, { missionId: mission.id, rewards: { cash: 1200 } });
  assert.equal(replay.duplicate, true);
  assert.equal(replay.granted.cash, 0);

  assert.equal(writeSave(replay.save, storage).ok, true);
  const loaded = loadSave('slot-1', storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.save.profile.cash, profile.cash + 1200);
  assert.equal(loaded.save.progress.missionsCompleted.filter((id) => id === mission.id).length, 1);
});

test('continuity stays clean with the district mission and scene', () => {
  const report = runContinuityChecks();
  assert.equal(report.ok, true, report.checks.filter((check) => check.status === 'fail').map((check) => check.detail).join('; '));
  const scene = SCENES.find((entry) => entry.id === 'sc-district-01');
  assert.ok(scene);
  assert.equal(scene.missionId, 'm1-03-play-it-for-the-city');
  assert.ok(scene.dialogue.length >= 3);
});

test('objective anchors line up with the venue, booth and Zara entrance', () => {
  const venue = DISTRICT_TRIGGERS.venue;
  assert.equal(withinRadius({ x: 40, z: -34 }, venue, venue.radius), true);
  assert.equal(withinRadius({ x: -40, z: -60 }, venue, venue.radius), false);
  const booth = DISTRICT_TRIGGERS.booth;
  assert.ok(booth.x < 23 && booth.z < -38, 'the booth sits on the alley side of the venue');
  assert.equal(pointInCollider(booth, colliders), false);
});
