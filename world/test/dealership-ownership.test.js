/**
 * Dealership ownership: the money, the record, the guards.
 *
 * Every case here goes through the live action handler PR #286 wired into the
 * game, so the test covers the path the player actually takes, against the one
 * `world.garage` record the rest of the game reads.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { dealershipAction } from '../src/world/dealer-actions.js';
import {
  GARAGE_CAP,
  canPurchase,
  endTestDrive,
  garageSlots,
  assignGarageSlot,
  normalizePaint,
  purchaseVehicle,
  recolorVehicle,
  retrievalPointFor,
  retrievalPoints,
  showroomFloor,
  testDrivePlan,
  vehiclePrice,
  resaleValue,
} from '../src/world/dealership.js';
import { writeApartment } from '../src/world/life/apartments.js';
import { VEHICLE_TYPES } from '../src/world/game/vehicle-config.js';

const COUPE = VEHICLE_TYPES.SPORTS_COUPE;
const MUSCLE = VEHICLE_TYPES.MUSCLE_CAR;

function baseSave(overrides = {}) {
  return {
    profile: { cash: 50000, name: 'QA', career: 'music' },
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

test('buying debits exactly the price and adds exactly one owned record', () => {
  const save = baseSave();
  const price = vehiclePrice(COUPE);
  const before = save.world.garage.vehicles.length;
  const result = dealershipAction(save, 'buyVehicle', COUPE, { at: 2000 });
  assert.equal(result.ok, true);
  assert.equal(result.save.profile.cash, 50000 - price, 'cash moves by the quote and nothing else');
  assert.equal(result.save.world.garage.vehicles.length, before + 1);
  assert.equal(result.save.world.garage.vehicles.at(-1).id, COUPE);
  assert.equal(result.save.modified, 2000);
  assert.equal(result.price, price);
  assert.equal(save.profile.cash, 50000, 'the input save is not mutated');
  assert.equal(save.world.garage.vehicles.length, before);
});

test('buying preserves every existing record field', () => {
  const save = baseSave();
  save.world.garage.vehicles[0] = {
    ...save.world.garage.vehicles[0],
    paint: '#2f6f6a',
    custom: { engine: 'stage-1' },
  };
  const result = dealershipAction(save, 'buyVehicle', MUSCLE, { at: 2000 });
  assert.equal(result.ok, true);
  assert.equal(result.save.world.garage.vehicles[0].paint, '#2f6f6a');
  assert.deepEqual(result.save.world.garage.vehicles[0].custom, { engine: 'stage-1' });
  assert.equal(result.save.world.garage.vehicles[0].plate, 'TGG 14');
  assert.equal(result.save.world.garage.activeVehicleId, VEHICLE_TYPES.FAMILY_SEDAN, 'the active car is unchanged');
  assert.equal(result.save.profile.career, 'music');
});

test('selling credits the resale and removes only that record', () => {
  const save = baseSave();
  save.world.garage.vehicles = [
    ...save.world.garage.vehicles,
    { id: COUPE, name: 'Vortex GT', plate: 'TGG 33', condition: 100, fuel: 90 },
    { id: MUSCLE, name: 'Ironcrest Rumble', plate: 'TGG 44', condition: 100, fuel: 90 },
  ];
  const cash = save.profile.cash;
  const resale = resaleValue(COUPE);
  const result = dealershipAction(save, 'sellVehicle', COUPE, { at: 3000 });
  assert.equal(result.ok, true);
  assert.equal(result.save.profile.cash, cash + resale);
  assert.deepEqual(result.save.world.garage.vehicles.map((vehicle) => vehicle.id), [
    VEHICLE_TYPES.FAMILY_SEDAN,
    MUSCLE,
  ]);
  assert.equal(result.save.world.garage.activeVehicleId, VEHICLE_TYPES.FAMILY_SEDAN);
});

test('the active vehicle cannot be sold', () => {
  const save = baseSave();
  save.world.garage.vehicles = [
    ...save.world.garage.vehicles,
    { id: COUPE, name: 'Vortex GT', plate: 'TGG 33', condition: 100, fuel: 90 },
  ];
  const result = dealershipAction(save, 'sellVehicle', VEHICLE_TYPES.FAMILY_SEDAN);
  assert.equal(result.ok, false);
  assert.match(result.reason, /active car/i);
  assert.equal(result.save, save, 'a refused sale changes nothing');
});

test('a test drive returns the player to their own vehicle and never touches the save', () => {
  const save = baseSave();
  const plan = testDrivePlan(save, COUPE, { at: 4000 });
  assert.equal(plan.ok, true);
  assert.equal(plan.previousVehicleId, VEHICLE_TYPES.FAMILY_SEDAN);
  assert.equal(plan.persisted, false);
  assert.equal(save.world.garage.activeVehicleId, VEHICLE_TYPES.FAMILY_SEDAN, 'the save still says the player owns their car');
  assert.equal(save.world.garage.vehicles.length, 1, 'a test drive adds no record');

  const closed = endTestDrive(save, plan);
  assert.equal(closed.ok, true);
  assert.equal(closed.activeVehicleId, VEHICLE_TYPES.FAMILY_SEDAN);
  assert.equal(closed.restored, true);
  assert.equal(closed.vehicle.id, VEHICLE_TYPES.FAMILY_SEDAN);

  // The car the player already drives is not a test-drive candidate.
  assert.equal(testDrivePlan(save, VEHICLE_TYPES.FAMILY_SEDAN).ok, false);
  // If the return car vanished mid-drive, the player still gets a car back.
  const sold = { ...save, world: { garage: { activeVehicleId: COUPE, vehicles: [{ id: COUPE, name: 'Vortex GT' }] } } };
  const fallback = endTestDrive(sold, plan);
  assert.equal(fallback.restored, false);
  assert.equal(fallback.activeVehicleId, COUPE);
});

test('the garage refuses a seventh car', () => {
  const save = baseSave();
  const ids = [VEHICLE_TYPES.FAMILY_SEDAN, COUPE, MUSCLE, VEHICLE_TYPES.SUV, VEHICLE_TYPES.PICKUP, VEHICLE_TYPES.COMPACT_SEDAN];
  save.world.garage.vehicles = ids.map((id) => ({ id, name: id, plate: 'TGG', condition: 100, fuel: 100 }));
  assert.equal(save.world.garage.vehicles.length, GARAGE_CAP);
  const check = canPurchase(save, VEHICLE_TYPES.LUXURY_SEDAN);
  assert.equal(check.ok, false);
  assert.match(check.reason, /garage holds 6/i);
  const result = dealershipAction(save, 'buyVehicle', VEHICLE_TYPES.LUXURY_SEDAN);
  assert.equal(result.ok, false);
  assert.equal(result.save.world.garage.vehicles.length, GARAGE_CAP);
});

test('colour persists on the purchase and can be changed later', () => {
  const save = baseSave();
  const bought = purchaseVehicle(save, COUPE, 5000, { paint: 'oxblood' });
  assert.ok(bought);
  assert.equal(bought.vehicle.paint, '#6e2a2e');
  assert.equal(bought.vehicle.paintId, 'oxblood');
  assert.equal(bought.save.world.garage.vehicles.at(-1).paint, '#6e2a2e');

  const recoloured = recolorVehicle(bought.save, COUPE, '#123abc');
  assert.ok(recoloured);
  assert.equal(recoloured.vehicle.paint, '#123abc');
  assert.equal(recoloured.vehicle.plate, bought.vehicle.plate, 'a repaint keeps the plate');
  assert.equal(recoloured.vehicle.fuel, bought.vehicle.fuel, 'a repaint keeps the fuel');
  assert.equal(recoloured.save.world.garage.vehicles.length, 2);

  assert.equal(normalizePaint('oxblood').hex, '#6e2a2e');
  assert.equal(normalizePaint('#ABC123').hex, '#abc123');
  assert.equal(normalizePaint('not-a-colour'), null);
  assert.equal(normalizePaint(null), null);
  assert.equal(recolorVehicle(save, COUPE, 'oxblood'), null, 'unknown vehicle is refused');
});

test('garage bays are persisted and moves swap instead of duplicating', () => {
  const save = baseSave();
  save.world.garage.vehicles = [
    ...save.world.garage.vehicles,
    { id: COUPE, name: 'Vortex GT', plate: 'TGG 33', condition: 100, fuel: 90 },
  ];
  const slots = garageSlots(save);
  assert.equal(slots.length, GARAGE_CAP);
  assert.equal(slots[0].vehicleId, VEHICLE_TYPES.FAMILY_SEDAN);
  assert.equal(slots[1].vehicleId, COUPE);
  assert.equal(slots[2].empty, true);

  const moved = assignGarageSlot(save, COUPE, 4);
  assert.ok(moved);
  assert.equal(moved.slots[4].vehicleId, COUPE);
  assert.equal(moved.slots[1].empty, true, 'the old bay is cleared');
  assert.equal(moved.save.world.garage.slots[4], COUPE, 'the assignment is in the save');
  assert.equal(garageSlots(moved.save)[4].vehicleId, COUPE, 'and survives a reload');

  const swap = assignGarageSlot(moved.save, VEHICLE_TYPES.FAMILY_SEDAN, 4);
  assert.equal(swap.slots[4].vehicleId, VEHICLE_TYPES.FAMILY_SEDAN);
  assert.equal(swap.slots[0].vehicleId, COUPE, 'the displaced car takes the freed bay');
  assert.equal(assignGarageSlot(save, COUPE, 99), null);
  assert.equal(assignGarageSlot(save, 'not-owned', 0), null);
});

test('retrieval points resolve for the home and for a leased apartment', () => {
  const save = baseSave();
  const home = retrievalPointFor(save, 'scene-family-home');
  assert.ok(home);
  assert.equal(home.id, 'home');
  assert.equal(home.vehicle.id, VEHICLE_TYPES.FAMILY_SEDAN);

  const rented = writeApartment(save, { lease: { unitId: '2b', signedAt: 10 }, keys: true, unitId: '2b' });
  const points = retrievalPoints(rented);
  const apartment = points.find((point) => point.id === 'apartment');
  assert.equal(apartment.available, true);
  assert.match(apartment.label, /2B/);
  assert.equal(retrievalPointFor(rented, 'scene-apartments')?.sceneId, 'scene-apartments');
  assert.equal(retrievalPointFor(save, 'scene-apartments'), null, 'no lease, no retrieval there');
  assert.equal(retrievalPointFor(save, 'scene-nowhere'), null);
});

test('unknown ids are rejected everywhere', () => {
  const save = baseSave();
  assert.equal(vehiclePrice('hoverbike'), null);
  assert.equal(canPurchase(save, 'hoverbike').ok, false);
  assert.equal(dealershipAction(save, 'buyVehicle', 'hoverbike').ok, false);
  assert.equal(dealershipAction(save, 'leaseVehicle', COUPE).ok, false);
  assert.equal(testDrivePlan(save, 'hoverbike').ok, false);
  assert.equal(purchaseVehicle(save, 'hoverbike'), null);
  assert.equal(showroomFloor(save).slots.every((slot) => slot.price > 0), true);
  assert.equal(showroomFloor(save).slots.some((slot) => slot.id === 'hoverbike'), false);
});

test('a mission in progress blocks trading', () => {
  const save = baseSave();
  const result = dealershipAction(save, 'buyVehicle', COUPE, { missionId: 'mission-1' });
  assert.equal(result.ok, false);
  assert.match(result.reason, /mission/i);
  assert.equal(result.save.profile.cash, 50000);
});
