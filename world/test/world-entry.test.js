import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave } from '../src/world/save.js';
import {
  MOVING_DAY,
  ORIGIN_DEFAULT,
  VEHICLE_CATALOG,
  activeVehicle,
  catalogVehicle,
  chooseVehicle,
  completeMovingDay,
  drivableVehicles,
  enterCampaign,
  enterFreeRoam,
  entrySummary,
  movingDayState,
  newLifeState,
  readEntry,
} from '../src/world/entry.js';
import { abandonToMenu, recoveryState, resumeMission, restartTarget, suspendMission } from '../src/world/mission-recovery.js';
import { continueDecision } from '../src/world/entry.js';
import { HOME_ANCHORS, HOME_ROOMS, buildFamilyHome, homeRoomAt } from '../src/world/game/family-home.js';
import { activeVehicleId, garageVehicles } from '../src/world/garage.js';
import { isVehicleType, vehicleConfig } from '../src/world/game/vehicle-config.js';

const PROFILE = { id: 'player-1', name: 'Nia Bell', cash: 1500 };
const fresh = (extra = {}) => createCareerSave({ profile: { ...PROFILE, ...extra }, now: 1000 }).save;

/** A career from before the entry split: no `world.entry` block at all. */
function legacySave() {
  const save = fresh();
  const world = { ...save.world };
  delete world.entry;
  return { ...save, world };
}

test('a new career is a life, not a mission', () => {
  const save = fresh();
  const entry = readEntry(save);
  assert.equal(entry.mode, 'new-life');
  assert.equal(entry.missionId, null, 'a new life carries no mission id');
  assert.equal(entry.legacy, false);
  assert.equal(entry.origin.state, 'South Carolina');
  assert.equal(entry.origin.hometown, 'Chester');
  assert.equal(entry.origin.destination, 'Charlotte');
  assert.equal(entry.origin.background, 'leaving-home');
  assert.equal(entry.origin.careerId, 'music-producer');
  assert.equal(ORIGIN_DEFAULT.country, 'United States');
});

test('the garage holds a personal car, never the cargo van', () => {
  const save = fresh();
  assert.equal(save.world.garage.activeVehicleId, 'family-sedan');
  assert.deepEqual(save.world.garage.vehicles.map((v) => v.id), ['family-sedan']);
  assert.equal(activeVehicleId(save), 'family-sedan');
  assert.equal(activeVehicle(save).name, 'Meridian Horizon');
});

test('empty garage and empty save fall back to the family sedan', () => {
  assert.equal(garageVehicles({})[0].id, 'family-sedan');
  assert.equal(activeVehicleId({}), 'family-sedan');
  assert.equal(garageVehicles({ world: { garage: { vehicles: [] } } })[0].id, 'family-sedan');
});

test('a save from before the split reads as the campaign without being changed', () => {
  const save = legacySave();
  const entry = readEntry(save);
  assert.equal(entry.mode, 'campaign');
  assert.equal(entry.missionId, 'm1-01-deadline-gate-9');
  assert.equal(entry.legacy, true);
  assert.equal(save.profile.cash, 1500, 'reading is not writing');
  assert.equal(save.world.entry, undefined, 'reading does not mutate the save');
});

test('choosing an included car is free and becomes the active vehicle', () => {
  const save = fresh();
  const picked = chooseVehicle(save, 'family-sedan');
  assert.equal(picked.ok, true);
  assert.equal(picked.cost, 0);
  assert.equal(picked.save.world.garage.activeVehicleId, 'family-sedan');
  assert.equal(readEntry(picked.save).vehicleId, 'family-sedan');
});

test('buying another class spends its price and owns it', () => {
  const save = fresh();
  const picked = chooseVehicle(save, 'compact-sedan', { purchase: true });
  assert.equal(picked.ok, true);
  assert.equal(picked.cost, catalogVehicle('compact-sedan').price);
  assert.equal(picked.save.profile.cash, 1500 - picked.cost);
  assert.deepEqual(picked.save.world.garage.vehicles.map((v) => v.id), ['family-sedan', 'compact-sedan']);
  assert.equal(picked.save.world.garage.activeVehicleId, 'compact-sedan');
  const again = chooseVehicle(picked.save, 'compact-sedan');
  assert.equal(again.ok, true, 'an owned car needs no second payment');
  assert.equal(again.cost, 0);
});

test('a class cannot be bought without the cash, but the motorcycle can be owned', () => {
  const broke = fresh({ cash: 100 });
  const refused = chooseVehicle(broke, 'luxury-sedan', { purchase: true });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /costs/);
  assert.equal(broke.world.garage.activeVehicleId, 'family-sedan', 'a refused purchase changes nothing');

  const rider = chooseVehicle(fresh({ cash: 2500 }), 'motorcycle', { purchase: true });
  assert.equal(rider.ok, true, 'the motorcycle is a real drivable class');
  assert.equal(rider.cost, 1900);
  assert.equal(rider.save.world.garage.activeVehicleId, 'motorcycle');
  assert.equal(readEntry(rider.save).vehicleId, 'motorcycle');
});

test('the catalogue is ten classes, ten drivable, each a real vehicle config', () => {
  assert.equal(VEHICLE_CATALOG.length, 10);
  assert.equal(drivableVehicles().length, 10);
  const classes = new Set(VEHICLE_CATALOG.map((v) => v.klass));
  assert.equal(classes.size, 10, 'every class is distinct');
  assert.ok(classes.has('Motorcycle') && classes.has('Cargo van'));
  drivableVehicles().forEach((spec) => {
    assert.ok(isVehicleType(spec.id), `${spec.id} is a runtime vehicle`);
    const config = vehicleConfig(spec.id);
    assert.ok(config.tuning.maxSpeed > 0, `${spec.id} has its own top speed`);
    assert.ok(config.seats.length >= 2, `${spec.id} has seats`);
  });
  const compact = vehicleConfig('compact-sedan');
  const muscle = vehicleConfig('muscle-car');
  assert.notEqual(compact.dimensions.length, muscle.dimensions.length);
  assert.notEqual(compact.tuning.maxSpeed, muscle.tuning.maxSpeed, 'handling is per class');
  assert.notEqual(compact.collision.radius, muscle.collision.radius, 'collision is per class');
  assert.equal(vehicleConfig('sports-coupe').seats.length, 2);
  assert.equal(vehicleConfig('cargo-van').seats.length, vehicleConfig('cargo-van').seats.length);
});

test('the van is available to the fleet but is not given to a new life', () => {
  const save = fresh();
  assert.ok(!save.world.garage.vehicles.some((v) => v.id === 'cargo-van'));
  const bought = chooseVehicle(save, 'cargo-van', { purchase: true });
  assert.equal(bought.ok, true, 'a transportation business can still buy the van');
  assert.equal(bought.cost, 0);
});

test('Moving Day is ten real objectives and finishes once', () => {
  assert.equal(MOVING_DAY.length, 10);
  assert.deepEqual(
    MOVING_DAY.map((row) => row.id),
    ['wake', 'dress', 'phone', 'pack', 'gear', 'family', 'breakfast', 'ride', 'load', 'leave'],
  );
  let save = fresh();
  assert.equal(movingDayState(save).complete, false);
  MOVING_DAY.forEach((row) => {
    const result = completeMovingDay(save, row.id);
    assert.equal(result.ok, true, row.id);
    save = result.save;
  });
  const state = movingDayState(save);
  assert.equal(state.complete, true);
  assert.equal(state.done.length, 10);
  assert.equal(state.rows.every((row) => row.done), true);
  assert.equal(save.progress.missionsCompleted.length, 0, 'a chapter step is not a campaign mission');
  const repeat = completeMovingDay(save, 'wake');
  assert.equal(repeat.already, true);
  assert.deepEqual(movingDayState(repeat.save).done, state.done, 'repeating a step changes nothing');
  assert.equal(completeMovingDay(save, 'teleport').ok, false);
});

test('a new life can enter free roam with no mission attached', () => {
  const save = enterFreeRoam(fresh());
  const entry = readEntry(save);
  assert.equal(entry.mode, 'free-roam');
  assert.equal(entry.missionId, null);
  assert.equal(entrySummary(save).mode, 'free-roam');
  assert.equal(entrySummary(save).vehicle.id, 'family-sedan');
});

test('the campaign is entered deliberately and can be suspended without loss', () => {
  const save = enterCampaign(fresh(), 'm1-01-deadline-gate-9');
  const recovery = recoveryState(save);
  assert.equal(recovery.stuck, true);
  assert.equal(recovery.missionId, 'm1-01-deadline-gate-9');
  assert.equal(recovery.options.find((o) => o.id === 'suspend').enabled, true);

  const suspended = suspendMission(save);
  assert.equal(suspended.ok, true);
  assert.equal(readEntry(suspended.save).mode, 'free-roam');
  assert.equal(readEntry(suspended.save).suspendedMission, 'm1-01-deadline-gate-9');
  assert.equal(suspended.save.profile.cash, save.profile.cash);
  assert.deepEqual(suspended.save.progress.missionsCompleted, []);
  assert.deepEqual(suspended.save.world.garage, save.world.garage);

  assert.equal(recoveryState(suspended.save).stuck, false);
  assert.equal(recoveryState(suspended.save).options.find((o) => o.id === 'resume').enabled, true);

  const resumed = resumeMission(suspended.save);
  assert.equal(resumed.ok, true);
  assert.equal(resumed.missionId, 'm1-01-deadline-gate-9');
  assert.equal(readEntry(resumed.save).mode, 'campaign');
});

test('a legacy Gate 9 save can leave the mission without losing progress', () => {
  const save = legacySave();
  const stuck = { ...save, profile: { ...save.profile, cash: 916 }, progress: { ...save.progress, missionsCompleted: ['m1-02'] } };
  const recovery = recoveryState(stuck);
  assert.equal(recovery.stuck, true, 'a legacy career is inside the campaign');
  const suspended = suspendMission(stuck);
  assert.equal(suspended.ok, true);
  assert.equal(suspended.save.profile.cash, 916);
  assert.deepEqual(suspended.save.progress.missionsCompleted, ['m1-02'], 'unrelated progress is untouched');
  assert.equal(suspended.save.progress.missionsUnlocked.includes('m1-01-deadline-gate-9'), true, 'Gate 9 stays unlocked');
  assert.equal(restartTarget(suspended.save), 'm1-01-deadline-gate-9');
});

test('leaving a mission never marks it complete', () => {
  const save = enterCampaign(fresh(), 'm1-01-deadline-gate-9');
  const left = abandonToMenu(save);
  assert.deepEqual(left.save.progress.missionsCompleted, []);
  assert.equal(save.releases.length, left.save.releases.length, 'no reward is paid for leaving');
  assert.equal(recoveryState(null).stuck, false);
});

test('Continue Your Story has one owner and never opens Gate 9 by accident', () => {
  assert.equal(continueDecision(null).kind, 'none', 'a fresh browser has nothing to continue');

  const life = fresh();
  const atHome = continueDecision(life);
  assert.equal(atHome.kind, 'home');
  assert.equal(atHome.target, 'family-home');
  assert.match(atHome.detail, /Moving Day 0\/10/);

  const packed = completeMovingDay(completeMovingDay(life, 'pack').save, 'gear').save;
  const loaded = completeMovingDay(packed, 'load').save;
  const left = completeMovingDay(loaded, 'leave').save;
  const onRoad = continueDecision(left);
  assert.equal(onRoad.kind, 'free-roam');
  assert.equal(onRoad.target, 'free-roam');

  const campaign = enterCampaign(fresh(), 'm1-03-play-it-for-the-city');
  const resumed = continueDecision(campaign);
  assert.equal(resumed.kind, 'mission');
  assert.equal(resumed.target, 'm1-03-play-it-for-the-city');

  // A career from before the split is inside the campaign, so Continue resumes
  // the mission rather than dropping it into free roam.
  const legacy = continueDecision(legacySave());
  assert.equal(legacy.kind, 'mission');
  assert.equal(legacy.target, 'm1-01-deadline-gate-9');
  assert.equal(entrySummary(fresh()).continue.target, 'family-home', 'the summary reads the same decision');
});

test('the family home is a real interior with rooms, colliders and anchors', () => {
  const home = buildFamilyHome({ settings: { dynamicLights: 2 } });
  assert.equal(home.root.name, 'scene-family-home');
  assert.ok(home.colliders.length > 25, `furniture and walls collide (${home.colliders.length})`);
  assert.equal(home.npcs.length, 3, 'three family members are in the house');
  assert.equal(HOME_ANCHORS.length, 9, 'the original eight points plus the optional cooktop');
  assert.equal(new Set(HOME_ANCHORS.map(anchor => anchor.id)).size, HOME_ANCHORS.length, 'every home anchor is unique');

  // Every Moving Day step that happens in the house has an anchor to do it at,
  // and the adventure artifact has a physical place without being one of them.
  ['bed', 'dress', 'pack', 'gear', 'family', 'breakfast', 'door', 'atlas', 'cook-breakfast'].forEach((id) => {
    assert.ok(HOME_ANCHORS.some((anchor) => anchor.id === id), `${id} has a place in the house`);
  });

  const room = homeRoomAt(home.spawn.x, home.spawn.z);
  assert.equal(room?.id, 'bedroom', 'a new life wakes up in the bedroom');
  assert.equal(homeRoomAt(0, 6.6)?.id, 'living', 'the front door opens from the living room');
  assert.equal(homeRoomAt(6.0, 4.7)?.id, 'kitchen', 'breakfast is in the kitchen');
  assert.equal(homeRoomAt(-6, 2.0)?.id, 'bathroom');
  assert.equal(homeRoomAt(6, -3)?.id, 'utility');

  // Anchors are inside the room they claim and reachable, not inside walls.
  HOME_ANCHORS.forEach((anchor) => {
    const at = homeRoomAt(anchor.x, anchor.z);
    assert.ok(at, `${anchor.id} is inside a room (${anchor.x}, ${anchor.z})`);
    assert.ok(anchor.radius >= 1, `${anchor.id} has a walkable radius`);
  });
  assert.deepEqual(HOME_ROOMS.map(({ id }) => id).sort(),
    ['bathroom', 'bedroom', 'garage', 'hall', 'kitchen', 'living', 'parents-bedroom', 'parents-ensuite', 'utility']);
  assert.equal(homeRoomAt(6, -5.5)?.id, 'parents-bedroom', 'parents’ room is separate from laundry');
  assert.equal(homeRoomAt(12, 2)?.id, 'garage', 'the garage has its own room footprint');
  assert.ok(home.grounds.some((ground) => ground.tag === 'porch'), 'the porch is walkable');
  assert.ok(home.grounds.some((ground) => ground.tag === 'driveway'), 'the driveway is walkable');
});

test('newLifeState defaults are the signature origin', () => {
  const entry = newLifeState({ at: 5 });
  assert.equal(entry.mode, 'new-life');
  assert.equal(entry.vehicleId, 'family-sedan');
  assert.equal(entry.stage, 'family-home');
  assert.deepEqual(entry.movingDay.done, []);
  assert.equal(entry.origin.careerId, 'music-producer');
});
