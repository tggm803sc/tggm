import test from 'node:test';
import assert from 'node:assert/strict';

import { createCareerSave } from '../src/world/save.js';
import {
  GARAGE_MAX,
  PAINTS,
  addWear,
  applyRefuel,
  applyRepair,
  burnFuel,
  garageVehicles,
  impactWear,
  paintVehicle,
  refuelQuote,
  repairQuote,
} from '../src/world/garage.js';

function baseSave({ condition = 60, fuel = 50, cash = 1000 } = {}) {
  const created = createCareerSave({
    profile: {
      id: 'p-garage',
      name: 'Test Player',
      careerId: 'producer',
      careerLabel: 'Music Producer',
      districtId: 'runway',
      cash,
      reputation: 10,
      xp: 0,
    },
  });
  assert.ok(created.ok);
  const save = {
    ...created.save,
    world: {
      ...created.save.world,
      garage: {
        activeVehicleId: 'cargo-van',
        vehicles: [{ id: 'cargo-van', name: 'Meridian Cargo Van', plate: 'TGG 808', condition, fuel }],
      },
    },
  };
  return save;
}

test('quotes scale with the missing condition and fuel', () => {
  const save = baseSave();
  const van = garageVehicles(save)[0];
  assert.equal(repairQuote(van), 240, '40 missing condition points at $6');
  assert.equal(refuelQuote(van), 200, '50 missing fuel points at $4');
  assert.equal(repairQuote({ condition: GARAGE_MAX }), 0);
  assert.equal(refuelQuote({ fuel: GARAGE_MAX }), 0);
  assert.equal(repairQuote(undefined), 600);
});

test('repairing pays the quote and restores condition to full', () => {
  const save = baseSave();
  const result = applyRepair(save, 'cargo-van');
  assert.ok(result);
  assert.equal(result.cost, 240);
  assert.equal(result.save.profile.cash, 760);
  const van = garageVehicles(result.save)[0];
  assert.equal(van.condition, GARAGE_MAX);
  assert.equal(van.fuel, 50, 'repairing does not refuel');
  assert.equal(result.save.world.garage.activeVehicleId, 'cargo-van', 'the active van survives a service');
  assert.equal(applyRepair(result.save, 'cargo-van'), null, 'a healthy van needs no repair');
});

test('refuelling pays the quote and fills the tank', () => {
  const save = baseSave();
  const result = applyRefuel(save, 'cargo-van');
  assert.ok(result);
  assert.equal(result.cost, 200);
  assert.equal(result.save.profile.cash, 800);
  const van = garageVehicles(result.save)[0];
  assert.equal(van.fuel, GARAGE_MAX);
  assert.equal(van.condition, 60, 'refuelling does not repair');
  assert.equal(applyRefuel(result.save, 'cargo-van'), null, 'a full tank needs no fuel');
});

test('service is refused when cash is short or the vehicle is unknown', () => {
  const broke = baseSave({ cash: 100 });
  assert.equal(applyRepair(broke, 'cargo-van'), null);
  assert.equal(applyRefuel(broke, 'cargo-van'), null);
  assert.equal(applyRepair(baseSave(), 'missing-van'), null);
  assert.equal(applyRefuel(baseSave(), 'missing-van'), null);
  assert.equal(broke.profile.cash, 100);
  assert.equal(garageVehicles(broke)[0].condition, 60, 'a refused service leaves the van alone');
  assert.equal(garageVehicles(broke)[0].fuel, 50);
});

test('painting uses the catalogue, costs nothing and refuses unknown colours', () => {
  const save = baseSave();
  const teal = PAINTS.find((entry) => entry.id === 'teal');
  const result = paintVehicle(save, 'cargo-van', 'teal');
  assert.ok(result);
  assert.equal(result.paint.hex, teal.hex);
  assert.equal(result.save.profile.cash, save.profile.cash, 'paint is free');
  assert.equal(garageVehicles(result.save)[0].paint, teal.hex);
  assert.equal(paintVehicle(save, 'cargo-van', 'chrome-plated'), null);
  assert.equal(paintVehicle(save, 'missing-van', 'teal'), null);
  assert.equal(garageVehicles(save)[0].paint, undefined, 'a refused paint leaves the save alone');
});

test('driving burns fuel, wear dents condition, and both clamp at zero', () => {
  const save = baseSave({ condition: 10, fuel: 5 });
  const burned = burnFuel(save, 'cargo-van', 40);
  assert.ok(burned);
  assert.equal(garageVehicles(burned)[0].fuel, 4.4, '40 m at 0.015% per metre');
  const worn = addWear(burned, 'cargo-van', 4);
  assert.ok(worn);
  assert.equal(garageVehicles(worn)[0].condition, 6);
  assert.equal(garageVehicles(worn)[0].fuel, 4.4, 'wear does not burn fuel');

  const empty = burnFuel(baseSave({ fuel: 0.2 }), 'cargo-van', 100);
  assert.equal(garageVehicles(empty)[0].fuel, 0, 'fuel never goes negative');
  const broken = addWear(baseSave({ condition: 1 }), 'cargo-van', 9);
  assert.equal(garageVehicles(broken)[0].condition, 0, 'condition never goes negative');
  assert.equal(burnFuel(save, 'cargo-van', 0), null, 'standing still does not burn fuel');
  assert.equal(addWear(save, 'cargo-van', 0), null, 'no point of wear is no change');
});

test('collision severity maps to a bounded, meaningful repair bill', () => {
  assert.equal(impactWear(4), 2, 'the smallest hard hit still dents');
  assert.equal(impactWear(10), 5);
  assert.equal(impactWear(40), 8, 'a full-speed hit cannot total the van in one frame');
  assert.equal(impactWear(0), 2, 'near-zero impacts are clamped to the minimum');
  const save = baseSave({ condition: GARAGE_MAX, cash: 1000 });
  const hit = addWear(save, 'cargo-van', impactWear(40));
  assert.equal(garageVehicles(hit)[0].condition, 92);
  assert.equal(repairQuote(garageVehicles(hit)[0]), 48, '8 points at $6');
});
