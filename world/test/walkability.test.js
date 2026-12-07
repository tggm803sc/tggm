import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { auditWalkability, normaliseGrounds, safeSpot, simulateRoute } from '../src/world/game/walkability.js';
import { buildSurfaceIndex, stepFoot, FOOT } from '../src/world/game/foot-physics.js';
import { completeMovingDay, leaveParentsHouse, skipMovingDay, newLifeState, movingDayState } from '../src/world/entry.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const home = buildFamilyHome({ settings: { dynamicLights: 0 } });
const apartments = buildApartments({ settings: { dynamicLights: 0 } });

test('the family home publishes walkable tops and a valid spawn', () => {
  assert.ok(home.grounds.every((surface) => Number.isFinite(surface.top)), 'every ground has a top');
  assert.ok(home.grounds.some((surface) => surface.tag === 'porch' && surface.top === 0.12));
  const report = auditWalkability({
    colliders: home.colliders,
    grounds: home.grounds,
    spawn: home.spawn,
    rooms: home.rooms,
  });
  assert.equal(report.spawn.blockedBy, null);
  assert.equal(report.spawn.grounded, true);
});

test('every family-home room is reachable and returnable with the real capsule', () => {
  const report = auditWalkability({
    colliders: home.colliders,
    grounds: home.grounds,
    spawn: home.spawn,
    rooms: home.rooms,
  });
  assert.deepEqual(report.findings, [], 'no unreachable room or narrow doorway');
  assert.ok(report.walks.length >= 6);
  assert.ok(report.walks.every((walk) => walk.outbound && walk.inbound), 'each room walks out and back');
  assert.ok(report.doorways.doors.every((door) => door.passable), 'every doorway clears the capsule');
  assert.ok(report.doorways.doors.some((door) => door.room === 'bedroom' && door.width >= 1.8), 'the bedroom door is the widened 1.8 m opening');
});

test('the bedroom spawn walks through the doorway without turning', () => {
  const state = { x: home.spawn.x, y: 0, z: home.spawn.z, vy: 0, grounded: true };
  const surfaces = buildSurfaceIndex(normaliseGrounds(home.grounds));
  const walk = simulateRoute({
    points: [{ x: -4.2, z: -3.0 }, { x: -1.4, z: -3.0 }],
    colliders: home.colliders,
    surfaces,
    start: state,
    speed: 3.5,
  });
  assert.equal(walk.ok, true, walk.reason);
  assert.ok(walk.x > -3, `crossed the bedroom wall (x=${walk.x})`);
});

test('the apartment rooms and stairwell are reachable in both directions', () => {
  const report = auditWalkability({
    colliders: apartments.colliders,
    grounds: apartments.grounds,
    spawn: apartments.spawn,
    rooms: apartments.apartmentRooms,
  });
  assert.deepEqual(report.findings, []);
  assert.ok(report.walks.every((walk) => walk.outbound && walk.inbound));
});

test('the rooftop is climbed by foot, not teleported', () => {
  const surfaces = buildSurfaceIndex(normaliseGrounds(apartments.grounds));
  // Ordinary forward movement, one capsule tick at a time: walk north up the
  // flight, then west onto the deck.
  let state = { x: 13, y: 0, z: -7.6, vy: 0, grounded: true };
  for (let i = 0; i < 170; i += 1) {
    state = stepFoot(state, { dirX: 0, dirZ: -1, speed: 2.2 }, { colliders: apartments.colliders, surfaces, floorY: 0 }, 1 / 60);
  }
  assert.ok(state.y > 3.3, `climbed the flight (y=${state.y})`);
  for (let i = 0; i < 120; i += 1) {
    state = stepFoot(state, { dirX: -1, dirZ: 0, speed: 2.2 }, { colliders: apartments.colliders, surfaces, floorY: 0 }, 1 / 60);
  }
  assert.ok(state.x < 12 && state.y > 3.3, `walked out onto the roof (${state.x}, ${state.y})`);
});

test('Unstuck finds nearest clear floor and refuses a solid room', () => {
  const box = { minX: -1, maxX: 1, minZ: -1, maxZ: 1, tag: 'wall' };
  const spot = safeSpot({ colliders: [box], x: 0, z: 0, radius: FOOT.radius });
  assert.equal(spot.found, true);
  assert.ok(Math.hypot(spot.x, spot.z) >= 1 + FOOT.radius - 0.01, 'stands outside the wall');
  assert.equal(safeSpot({ colliders: [box], x: 0, z: 0, radius: FOOT.radius, maxRadius: 0.1 }).found, false);
});

function profile() {
  return createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Door Tester' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 10,
  }).profile;
}

test('Skip Moving Day keeps cash, career and vehicle and completes the list', () => {
  const base = createCareerSave({ profile: profile(), now: 20 }).save;
  const save = {
    ...base,
    profile: { ...base.profile, cash: 4321 },
    world: {
      ...base.world,
      entry: { ...newLifeState({ at: 20 }), stage: 'family-home' },
      garage: { ...base.world.garage, activeVehicleId: 'compact-sedan' },
    },
  };
  const result = skipMovingDay(save);
  assert.equal(result.ok, true);
  assert.equal(result.save.profile.cash, 4321);
  assert.equal(result.save.profile.careerId, save.profile.careerId);
  assert.equal(result.save.world.garage.activeVehicleId, 'compact-sedan');
  assert.equal(movingDayState(result.save).done.length, movingDayState(result.save).total);
  assert.equal(result.save.world.entry.stage, 'chester');
});

test("Leave Parents' House keeps progress and only moves the stage", () => {
  const base = createCareerSave({ profile: profile(), now: 20 }).save;
  const started = completeMovingDay({ ...base, world: { ...base.world, entry: newLifeState({ at: 20 }) } }, 'wake', 21).save;
  const result = leaveParentsHouse(started);
  assert.equal(result.ok, true);
  assert.equal(result.save.world.entry.stage, 'chester');
  assert.deepEqual(result.save.world.entry.movingDay.done, ['wake']);
  assert.equal(result.save.profile.cash, started.profile.cash);
  const away = { ...base, world: { ...base.world, entry: { ...base.world.entry, stage: 'first-apartment' } } };
  assert.equal(leaveParentsHouse(away).ok, false, 'not in the parents house');
});
