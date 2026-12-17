import test from 'node:test';
import assert from 'node:assert/strict';
import { burnFuel, installGarageTune, isTouringTuned, TOURING_TUNE } from '../src/world/garage.js';
import { createCareerSave, defaultStorage, loadSave, writeSave } from '../src/world/save.js';
import { garageVehicles } from '../src/world/phone.js';

function career(cash = 200) {
  const save = createCareerSave({ profile: { id: 'slice2', name: 'Garage QA', careerId: 'producer', cash }, now: 1 }).save;
  save.world.garage.vehicles.push({ id: 'cargo-van', name: 'Test Van', condition: 90, fuel: 92, paint: '#123456' });
  save.world.position = { sceneId: 'scene-family-home' };
  save.world.phone.trainingFixture = 'preserve';
  return save;
}

test('a real saved installation debits once and only tunes its owned vehicle', () => {
  const save = career();
  const quote = { ...TOURING_TUNE };
  assert.equal(save.profile.cash, 200);
  const before = JSON.stringify(save);
  const install = installGarageTune(save, 'cargo-van', quote.id, 12);
  assert.equal(install.ok, true);
  assert.equal(install.save.profile.cash, 80);
  assert.equal(JSON.stringify(save), before);
  assert.equal(install.save.world.garage.activeVehicleId, 'family-sedan');
  assert.deepEqual(install.save.world.garage.vehicles[0], save.world.garage.vehicles[0]);
  assert.deepEqual(install.save.world.position, save.world.position);
  assert.deepEqual(install.save.world.phone, save.world.phone);
  const storage = defaultStorage();
  assert.equal(writeSave(install.save, storage).ok, true);
  const resumed = loadSave('slot-1', storage).save;
  const [sedan, van] = garageVehicles(resumed);
  assert.equal(isTouringTuned(sedan), false);
  assert.equal(isTouringTuned(van), true);
  assert.equal(van.paint, '#123456');
  assert.equal(van.condition, 90);
  assert.equal(resumed.profile.cash, 80);
  assert.equal(installGarageTune(resumed, 'cargo-van', quote.id, 30).ok, false);
  assert.equal(burnFuel(resumed, 'cargo-van', 100).world.garage.vehicles[1].fuel, 90.8);
  assert.equal(burnFuel(resumed, 'family-sedan', 100).world.garage.vehicles[0].fuel, 90.5);
});

test('low cash, unowned/fallback vehicles and unknown tunes cannot debit or apply', () => {
  const poor = career(119);
  assert.equal(installGarageTune(poor, 'cargo-van', TOURING_TUNE.id).ok, false);
  const rich = career(1000);
  assert.equal(installGarageTune(rich, 'unowned', TOURING_TUNE.id).ok, false);
  assert.equal(installGarageTune(rich, 'cargo-van', 'unlisted').ok, false);
  assert.equal(installGarageTune({profile:{cash:1000}}, 'family-sedan', TOURING_TUNE.id).ok, false);
  assert.equal(rich.profile.cash, 1000);
  assert.equal(burnFuel(rich,'cargo-van',100).world.garage.vehicles[1].fuel,90.5);
});
