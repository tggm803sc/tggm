/**
 * The physical dealership: layout, triggers, displays and parking.
 *
 * These are the numbers the renderer builds from, so they are asserted here
 * rather than eyeballed in a browser: unique plinths on a ring, an approach
 * trigger that only fires at the plinth you are standing at, per-state actions,
 * and a purchase that parks in a real bay on the one garage record.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GARAGE_CAP,
  approachSlot,
  showroomFloor,
  testDrivePlan,
} from '../src/world/dealership.js';
import {
  DEALERSHIP_PLOT,
  buildDealershipScene,
  dealershipSignage,
  parkPurchasedVehicle,
  sceneInteractions,
  testDriveRoute,
  vehicleDisplay,
} from '../src/world/game/dealership-scene.js';
import { VEHICLE_TYPES } from '../src/world/game/vehicle-config.js';

function baseSave(overrides = {}) {
  return {
    profile: { cash: 20000, name: 'QA' },
    world: {
      garage: {
        activeVehicleId: VEHICLE_TYPES.FAMILY_SEDAN,
        vehicles: [
          { id: VEHICLE_TYPES.FAMILY_SEDAN, name: 'Meridian Horizon', plate: 'TGG 14', condition: 88, fuel: 40 },
        ],
      },
    },
    modified: 1000,
    ...overrides,
  };
}

test('the floor has one unique plinth per class, priced from the config', () => {
  const floor = showroomFloor(baseSave());
  assert.ok(floor.slots.length >= 10, `every class is on the floor (${floor.slots.length})`);
  const keys = new Set(floor.slots.map((slot) => `${slot.plinth.x}:${slot.plinth.z}`));
  assert.equal(keys.size, floor.slots.length, 'no two plinths share a pose');
  for (const slot of floor.slots) {
    assert.ok(slot.price > 0, `${slot.id} has a price`);
    assert.equal(typeof slot.owned, 'boolean', `${slot.id} carries the ownership mark`);
    const distance = Math.hypot(slot.plinth.x - floor.position.x, slot.plinth.z - floor.position.z);
    assert.ok(Math.abs(distance - 9.5) < 0.05, `${slot.id} sits on the plinth ring`);
  }
});

test('the approach trigger fires only at the plinth the player is standing on', () => {
  const floor = showroomFloor(baseSave());
  const target = floor.slots[3];
  const atPlinth = approachSlot(floor, { x: target.plinth.x + 0.6, z: target.plinth.z + 0.4 });
  assert.equal(atPlinth?.slot.id, target.id);
  assert.ok(atPlinth.distance < 1, 'distance is measured from the plinth');
  const outside = approachSlot(floor, { x: floor.position.x, z: floor.position.z });
  assert.equal(outside, null, 'the middle of the forecourt is not a plinth');
  assert.equal(approachSlot(floor, null), null);
});

test('the scene describes a plot, signage, plinths and triggers', () => {
  const scene = buildDealershipScene(baseSave());
  assert.equal(scene.sceneId, 'scene-district');
  assert.equal(scene.plot.width, DEALERSHIP_PLOT.width);
  assert.equal(scene.signage.lines.length, 3);
  assert.deepEqual(scene.signage, dealershipSignage());
  assert.equal(scene.plinths.length, showroomFloor(baseSave()).slots.length);
  assert.ok(scene.bounds.maxX > scene.bounds.minX && scene.bounds.maxZ > scene.bounds.minZ);
  assert.ok(scene.triggers.entry.radius > 0);
  assert.ok(scene.route.waypoints.length >= 4);
  assert.equal(scene.route.waypoints[0].kind, 'start');
  assert.equal(scene.route.waypoints.at(-1).kind, 'finish');
});

test('the displayed car carries the recorded paint, plate and condition', () => {
  const save = baseSave();
  save.world.garage.vehicles[0] = { ...save.world.garage.vehicles[0], paint: '#6e2a2e', condition: 61 };
  const scene = buildDealershipScene(save);
  const owned = scene.plinths.find((plinth) => plinth.display.vehicleId === VEHICLE_TYPES.FAMILY_SEDAN);
  assert.ok(owned, 'the owned class has a plinth');
  assert.equal(owned.display.paint, '#6e2a2e');
  assert.equal(owned.display.plate, 'TGG 14');
  assert.equal(owned.display.condition, 61);
  assert.equal(owned.display.owned, true);

  const unowned = scene.plinths.find((plinth) => !plinth.display.owned);
  assert.ok(unowned, 'showroom classes still have a display');
  assert.equal(unowned.display.plate, 'SHOWROOM');
  assert.equal(unowned.display.resale, null);
});

test('actions follow the state of the car under the plinth', () => {
  const save = baseSave();
  const floor = showroomFloor(save);
  const ownedSlot = floor.slots.find((slot) => slot.id === VEHICLE_TYPES.FAMILY_SEDAN);
  const ownedActions = sceneInteractions(save, { x: ownedSlot.plinth.x, z: ownedSlot.plinth.z });
  assert.equal(ownedActions.atSlot.id, VEHICLE_TYPES.FAMILY_SEDAN);
  const ownedIds = ownedActions.actions.map((action) => action.id);
  assert.ok(ownedIds.includes('paint'), 'an owned car can be repainted');
  assert.ok(!ownedIds.includes('buyVehicle'), 'an owned car is not for sale to its owner');

  const otherSlot = floor.slots.find((slot) => !slot.owned);
  const otherActions = sceneInteractions(save, { x: otherSlot.plinth.x, z: otherSlot.plinth.z });
  const otherIds = otherActions.actions.map((action) => action.id);
  assert.ok(otherIds.includes('buyVehicle'));
  assert.ok(otherIds.includes('testDrive'));
  assert.ok(!otherIds.includes('sellVehicle'));

  assert.deepEqual(sceneInteractions(save, { x: 0, z: 0 }).actions, []);
});

test('a purchase parks the new car in a real bay on the existing record', () => {
  const save = baseSave();
  save.world.garage.vehicles = [
    ...save.world.garage.vehicles,
    { id: VEHICLE_TYPES.SPORTS_COUPE, name: 'Vortex GT', plate: 'TGG 33', condition: 100, fuel: 90 },
  ];
  const parked = parkPurchasedVehicle(save, VEHICLE_TYPES.SPORTS_COUPE);
  assert.equal(parked.ok, true);
  assert.equal(parked.slot, 1, 'the second car takes the second bay');
  assert.equal(parked.save.world.garage.slots[1], VEHICLE_TYPES.SPORTS_COUPE);
  assert.equal(parked.save.world.garage.vehicles.length, 2, 'no duplicate record is added');
  assert.deepEqual(parkPurchasedVehicle(save, 'not-a-car'), { ok: false, reason: 'That purchase is not in the garage record.' });
  const full = baseSave();
  full.world.garage.slots = Array.from({ length: GARAGE_CAP }, () => null);
  full.world.garage.vehicles = [{ id: 'x', name: 'x', plate: 'x' }];
  assert.equal(parkPurchasedVehicle(full, 'x').ok, true);
});

test('the test-drive route starts on the forecourt and returns there', () => {
  const save = baseSave();
  const route = testDriveRoute(save);
  assert.equal(route.waypoints[0].kind, 'start');
  assert.equal(route.waypoints.at(-1).kind, 'finish');
  assert.deepEqual(route.waypoints[0], { ...route.start, kind: 'start' });
  const plan = testDrivePlan(save, VEHICLE_TYPES.SPORTS_COUPE);
  assert.equal(plan.ok, true);
  assert.equal(plan.persisted, false);
  assert.equal(plan.previousVehicleId, VEHICLE_TYPES.FAMILY_SEDAN);
});
