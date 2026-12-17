/**
 * Dealership: pricing, purchase and sale.
 *
 * The garage already services owned vehicles. This covers the other half of the
 * loop, and pins the compatibility rule: buying or selling never rewrites a
 * vehicle that was already in the save.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createCareerSave } from '../src/world/save.js';
import { garageVehicles } from '../src/world/garage.js';
import {
  GARAGE_CAP,
  canPurchase,
  canSell,
  dealershipStock,
  purchaseVehicle,
  resaleValue,
  sellVehicle,
  vehiclePrice,
} from '../src/world/dealership.js';
import { VEHICLE_IDS, vehicleConfig } from '../src/world/game/vehicle-config.js';

function baseSave({ cash = 200000, vehicles = null } = {}) {
  const created = createCareerSave({
    profile: {
      id: 'p-dealer',
      name: 'Buyer',
      careerId: 'producer',
      careerLabel: 'Music Producer',
      districtId: 'runway',
      cash,
      reputation: 10,
      xp: 0,
    },
  });
  assert.ok(created.ok);
  return {
    ...created.save,
    world: {
      ...created.save.world,
      garage: vehicles
        ? { activeVehicleId: vehicles[0].id, vehicles }
        : created.save.world.garage,
    },
  };
}

test('each model is stocked at its designated showroom with a real price', () => {
  const stock = dealershipStock(baseSave());
  assert.deepEqual(stock.map(item => item.id), VEHICLE_IDS.filter(id => !vehicleConfig(id).dealership));
  assert.equal(stock.length + dealershipStock(baseSave(), { dealership: 'uptown-exotics' }).length, VEHICLE_IDS.length);
  for (const entry of stock) {
    assert.ok(entry.price > 0, `${entry.id} has a price`);
    assert.ok(entry.resale > 0 && entry.resale < entry.price, `${entry.id} resells below its price`);
    assert.equal(entry.price % 50, 0, `${entry.id} is priced in round fifties`);
    assert.equal(typeof entry.owned, 'boolean');
  }
  // A slower class is cheaper than a faster one.
  assert.ok(vehiclePrice('compact-sedan') < vehiclePrice('sports-coupe'));
  assert.ok(vehiclePrice('motorcycle') > vehiclePrice('family-sedan'), 'the bike is not the cheapest thing on the floor');
  assert.equal(vehiclePrice('hovercraft'), null, 'an unknown model has no price');
  assert.equal(resaleValue('hovercraft'), null);
});

test('a purchase charges the price and adds the vehicle to the garage', () => {
  const save = baseSave();
  const stock = dealershipStock(save).find((entry) => !entry.owned && entry.id === 'sports-coupe');
  assert.ok(stock, 'the coupe is not owned by default');
  const before = save.profile.cash;

  const result = purchaseVehicle(save, 'sports-coupe', 1234);
  assert.ok(result, 'the purchase went through');
  assert.equal(result.price, stock.price);
  assert.equal(result.save.profile.cash, before - stock.price);
  assert.equal(result.save.modified, 1234);
  const vehicles = garageVehicles(result.save);
  assert.equal(vehicles.length, garageVehicles(save).length + 1);
  const bought = vehicles.find((vehicle) => vehicle.id === 'sports-coupe');
  assert.ok(bought, 'the bought vehicle is in the garage');
  assert.equal(bought.condition, 100);
  assert.ok(bought.fuel > 0);
  assert.equal(result.save.world.garage.activeVehicleId, save.world.garage.activeVehicleId, 'the active vehicle does not change');
});

test('a purchase is refused when it is a duplicate, unaffordable or over the cap', () => {
  const save = baseSave();
  assert.equal(canPurchase(save, 'family-sedan').ok, false, 'the starting car is already owned');
  assert.match(canPurchase(save, 'family-sedan').reason, /already own/);
  assert.equal(canPurchase(save, 'hovercraft').ok, false);
  assert.equal(purchaseVehicle(save, 'hovercraft'), null);

  const broke = baseSave({ cash: 100 });
  assert.equal(canPurchase(broke, 'sports-coupe').ok, false);
  assert.match(canPurchase(broke, 'sports-coupe').reason, /more/);
  assert.equal(purchaseVehicle(broke, 'sports-coupe'), null);
  assert.equal(broke.profile.cash, 100, 'a refused purchase spends nothing');

  const full = baseSave({
    vehicles: VEHICLE_IDS.slice(0, GARAGE_CAP).map((id) => ({ id, name: id, plate: 'TGG FULL', condition: 100, fuel: 90 })),
  });
  assert.equal(canPurchase(full, 'pickup').ok, false);
  assert.match(canPurchase(full, 'pickup').reason, /Sell one first/);
});

test('selling pays the resale value and never leaves the garage empty', () => {
  const save = baseSave();
  const withCoupe = purchaseVehicle(save, 'sports-coupe').save;
  const coupe = garageVehicles(withCoupe).find((vehicle) => vehicle.id === 'sports-coupe');
  const before = withCoupe.profile.cash;
  const result = sellVehicle(withCoupe, 'sports-coupe', 99);
  assert.ok(result);
  assert.equal(result.price, resaleValue('sports-coupe'));
  assert.equal(result.save.profile.cash, before + result.price);
  assert.equal(garageVehicles(result.save).some((vehicle) => vehicle.id === coupe.id), false, 'it is gone from the garage');
  assert.equal(result.save.world.garage.activeVehicleId, withCoupe.world.garage.activeVehicleId);
});

test('selling the active vehicle hands the garage to the next car', () => {
  const save = baseSave();
  const withCoupe = purchaseVehicle(save, 'sports-coupe').save;
  const active = withCoupe.world.garage.activeVehicleId;
  assert.equal(active, 'family-sedan');
  const result = sellVehicle(withCoupe, 'family-sedan');
  assert.ok(result);
  assert.equal(result.save.world.garage.activeVehicleId, 'sports-coupe', 'the remaining car becomes active');
  assert.equal(garageVehicles(result.save).length, 1);
  assert.equal(canSell(result.save, 'sports-coupe').ok, false, 'the last vehicle cannot be sold');
  assert.equal(sellVehicle(result.save, 'sports-coupe'), null);
});

test('a purchase keeps the existing vehicles exactly as they were', () => {
  const save = baseSave({
    vehicles: [{ id: 'cargo-van', name: 'Old Faithful', plate: 'TGG 808', condition: 41, fuel: 12, paint: '#6e2a2e' }],
  });
  const result = purchaseVehicle(save, 'suv');
  assert.ok(result);
  const original = garageVehicles(result.save).find((vehicle) => vehicle.id === 'cargo-van');
  assert.deepEqual(original, save.world.garage.vehicles[0], 'name, plate, condition, fuel and paint survive');
  assert.equal(result.save.world.garage.activeVehicleId, 'cargo-van', 'and it stays active');
});
