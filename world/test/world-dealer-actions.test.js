import test from 'node:test';
import assert from 'node:assert/strict';
import { dealershipAction } from '../src/world/dealer-actions.js';
import { dealershipStock, resaleValue, vehiclePrice } from '../src/world/dealership.js';
import { garageVehicles } from '../src/world/garage.js';

const makeSave = () => ({
  profile: { cash: 200000, xp: 40 },
  progress: { missionsCompleted: ['example'] },
  world: { garage: { activeVehicleId: 'family-sedan',
    vehicles: [{ id: 'family-sedan', name: 'Family car', condition: 70, fuel: 50 }] } },
});
test('phone purchase and sale use the authoritative garage and wallet', () => {
  const before = makeSave();
  const bought = dealershipAction(before, 'buyVehicle', 'sports-coupe', {at: 1});
  assert.equal(bought.ok, true);
  assert.equal(bought.save.profile.cash, before.profile.cash - vehiclePrice('sports-coupe'));
  assert.equal(dealershipStock(bought.save).find(v=>v.id==='sports-coupe').owned,true);
  const sold = dealershipAction(bought.save, 'sellVehicle', 'sports-coupe', {at: 2});
  assert.equal(sold.ok,true);
  assert.equal(sold.save.profile.cash,bought.save.profile.cash+resaleValue('sports-coupe'));
  assert.deepEqual(garageVehicles(sold.save),garageVehicles(before));
  assert.deepEqual(sold.save.progress,before.progress);
  assert.equal(before.profile.cash,200000);
});
test('active car, mission and invalid transactions cannot change the save', () => {
  const before = makeSave();
  const bought = dealershipAction(before,'buyVehicle','sports-coupe').save;
  for (const r of [
    dealershipAction(bought,'sellVehicle','family-sedan'),
    dealershipAction(bought,'buyVehicle','pickup',{missionId:'m1'}),
    dealershipAction(bought,'sellVehicle','sports-coupe',{missionId:'m1'}),
    dealershipAction(bought,'buyVehicle','sports-coupe'),
    dealershipAction(bought,'unknown','pickup'),
  ]) {
    assert.equal(r.ok,false);
    assert.equal(r.save,bought);
    assert.ok(r.reason);
  }
});
