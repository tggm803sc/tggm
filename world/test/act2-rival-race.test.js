import test from 'node:test';
import assert from 'node:assert/strict';
import { beginRivalRace, readRivalBackup, rivalRaceOffers, settleRivalRace } from '../src/world/act2-rival-race.js';
import { createCareerSave, SAVE_KEY } from '../src/world/save.js';
import { startTrial, driveTrial, ROLLING_SPEED } from '../src/world/game/exit78-drive.js';
import { EXIT78_TRIAL } from '../src/world/exit78-race.js';

function fixture(name = 'Jordan') {
  const { save } = createCareerSave({ profile: { id: name, name, careerId: 'music-producer', cash: 120 }, now: 10 });
  const garage = save.world.garage;
  Object.assign(garage.vehicles[0], { paint: '#123456' });
  garage.vehicles.push({ id: 'sports-coupe', name: 'Custom Vortex', paint: '#aa55ee', fuel: 92, condition: 100 });
  garage.vehicles.push({ id: 'pickup', name: 'Plain Ranger', fuel: 92, condition: 100 });
  garage.vehicles.push({ id: 'cargo-van', name: 'Company van', paint: '#aa55ee', fuel: 92, condition: 100 });
  return save;
}
function storage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k,v) => map.set(k,v) };
}
const req = { rivalId: 'relay', kind: 'car', stakeId: 'sports-coupe', confirmed: true };
const result = (phase, seconds, gate = 3) => ({ route: EXIT78_TRIAL.id, rollingStarted: true, phase, seconds, gate });
const action = (save, store = storage(), overrides = {}) =>
  beginRivalRace(save, { ...req, ...overrides }, { storage: store, id: 'round-1', at: 20 });

test('Pink Slip offers only a spare custom car, protecting required cars, career van and current ride', () => {
  const save = fixture();
  assert.deepEqual(rivalRaceOffers(save).find(({ id }) => id === 'relay').carStakes.map(({ id }) => id), ['sports-coupe']);
  save.world.garage.activeVehicleId = 'sports-coupe';
  assert.deepEqual(rivalRaceOffers(save).find(({ id }) => id === 'relay').carStakes, []);
  save.world.garage.activeVehicleId = 'family-sedan';
  save.world.entry.vehicleId = 'sports-coupe';
  assert.deepEqual(rivalRaceOffers(save).find(({ id }) => id === 'relay').carStakes, []);
});
test('a confirm and a read-back verified backup are mandatory, and the ordinary save is never modified by staging', () => {
  const save = fixture();
  const store = storage();
  store.setItem(SAVE_KEY, 'different existing ordinary save marker');
  assert.equal(action(save, store, { confirmed: false }).ok, false);
  assert.equal(readRivalBackup(save, store), null);
  assert.equal(action(save, { getItem: () => null, setItem() {} }).ok, false);
  assert.equal(action(save, { getItem() { throw Error('blocked'); }, setItem() { throw Error('quota'); } }).ok, false);
  assert.equal(action(save, null).ok, false);
  assert.equal(action(save, store).ok, true);
  assert.deepEqual(JSON.parse(readRivalBackup(save, store)).save, save);
  assert.equal(readRivalBackup(fixture('Nia'), store), null);
  assert.equal(store.getItem(SAVE_KEY), 'different existing ordinary save marker');
});
test('a rival win keeps the custom car, awards a distinct named model once, and does not touch cash/progress', () => {
  const save = fixture();
  const { ticket } = action(save);
  const race = result('finished', 4);
  const first = settleRivalRace(save, ticket, race);
  assert.equal(first.outcome, 'won');
  assert.equal(first.save.world.garage.vehicles.find(({ id }) => id === 'muscle-car').name, 'Relay’s Gold Rumble');
  assert.ok(first.save.world.garage.vehicles.some(({ id }) => id === 'sports-coupe'));
  assert.equal(first.save.progress, save.progress);
  assert.equal(first.save.profile, save.profile);
  const second = settleRivalRace(first.save, ticket, race);
  assert.equal(second.already, true);
  assert.equal(second.save, first.save);
});
test('a loss transfers only the pledged optional vehicle; a tie changes neither side', () => {
  const save = fixture();
  const { ticket } = action(save);
  const lost = settleRivalRace(save, ticket, result('finished', 5.2));
  assert.equal(lost.outcome, 'lost');
  assert.deepEqual(lost.save.world.garage.vehicles.map(({ id }) => id), ['family-sedan', 'pickup', 'cargo-van']);
  assert.equal(lost.save.world.garage.activeVehicleId, 'family-sedan');
  assert.equal(lost.save.world.entry, save.world.entry);
  const tied = settleRivalRace(save, ticket, result('finished', 4.8));
  assert.equal(tied.outcome, 'tied');
  assert.equal(tied.save.world.garage, save.world.garage);
});
test('Beat Slip transfers only the explicit fictional license, preserving all producer and release data', () => {
  const save = fixture();
  save.releases = [{ id: 'fictional-release' }];
  save.world.producer = { takes: [{ title: 'Original material stays intact' }] };
  const store = storage();
  const { ticket } = action(save, store, { rivalId: 'noir', kind: 'stem', stakeId: 'jordan-midnight' });
  const wins = settleRivalRace(save, ticket, result('finished', 5.2));
  assert.equal(wins.outcome, 'won');
  assert.deepEqual(wins.save.world.midnightRivals.stems, ['jordan-midnight', 'noir-afterhours']);
  const lost = settleRivalRace(save, ticket, result('timed-out', 55, 0));
  assert.equal(lost.outcome, 'lost');
  assert.deepEqual(lost.save.world.midnightRivals.stems, []);
  assert.equal(lost.save.releases, save.releases);
  assert.equal(lost.save.world.producer, save.world.producer);
  assert.ok(JSON.parse(readRivalBackup(lost.save, store)).save.releases.length);
});
test('settlement rejects a stationary/aborted-before-start result, incomplete gates and other or stale careers', () => {
  const save = fixture();
  const { ticket } = action(save);
  assert.equal(settleRivalRace(save, ticket, { ...result('aborted', 0, 0), rollingStarted: false }).ok, false);
  assert.equal(settleRivalRace(save, ticket, result('finished', 2, 1)).ok, false);
  assert.equal(settleRivalRace(fixture('Dante'), ticket, result('finished', 2)).ok, false);
  assert.equal(settleRivalRace({ ...save, revision: 2 }, ticket, result('finished', 2)).ok, false);
  assert.equal(action({ ...save, session: { mission: 'required' } }).ok, false);
});
test('rolling starts cannot flash from rest, then require the real driving model and three checkpoints', () => {
  let run = startTrial({ rolling: true });
  const dt = 1 / 60;
  run = driveTrial(run, { flash: true }, dt);
  assert.equal(run.race.phase, 'armed');
  for (let i=0; i<38; i++) run = driveTrial(run, { accelerate: true }, dt);
  assert.equal(run.race.phase, 'armed');
  assert.ok(run.car.speed >= ROLLING_SPEED.min);
  run = driveTrial(run, { accelerate: true, flash: true }, dt);
  assert.equal(run.race.phase, 'running');
  assert.equal(run.race.rollingStarted, true);
  for (let i=0; i<600 && run.race.phase==='running'; i++) run = driveTrial(run, { accelerate: true }, dt);
  assert.equal(run.race.phase, 'finished');
  assert.equal(run.race.gate, 3);
  assert.ok(run.race.seconds < 5.8);
});
