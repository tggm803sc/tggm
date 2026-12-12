import test from 'node:test';
import assert from 'node:assert/strict';
import { collectKeys, readApartment, signLease } from '../src/world/life/apartments.js';
import { laundryMenu, laundryStatus, useLaundry, WASH_MINUTES, DRY_MINUTES } from '../src/world/life/apartment-laundry.js';
import { readNeeds } from '../src/world/life/needs.js';

const atMinute = (m) => ({ day: Math.floor(m / 1440) + 1, hour: (m % 1440 + 0.001) / 60 });
const seed = (cash = 18) => ({ profile: { cash }, world: { day: 1, hour: 23, entry: { mode: 'new-life', stage: 'charlotte' } } });
const sign = save => signLease(save, { unitId: '2b', firstKey: true }).save;
const resident = cash => collectKeys(sign(seed(cash))).save;
const roundtrip = save => JSON.parse(JSON.stringify(save));

test('wash, transfer, and collect are persisted once across midnight and reload', () => {
  const original = resident();
  const lastNight = 1435;
  const wash = useLaundry(original, 'wash', atMinute(lastNight), 123);
  assert.equal(wash.ok, true);
  assert.equal(wash.save.profile.cash, 13);
  assert.equal(original.profile.cash, 18);
  assert.equal(wash.save.modified, 123);
  assert.equal(laundryStatus(roundtrip(wash.save)).phase, 'washing');
  assert.equal(laundryStatus(roundtrip(wash.save)).remaining, WASH_MINUTES);
  assert.equal(useLaundry(wash.save, 'wash', atMinute(lastNight)).ok, false);
  assert.equal(useLaundry(wash.save, 'dry', atMinute(lastNight + WASH_MINUTES - 1)).ok, false);
  const transferAt = atMinute(lastNight + WASH_MINUTES);
  const dry = useLaundry(roundtrip(wash.save), 'dry', transferAt);
  assert.equal(dry.ok, true);
  assert.equal(dry.save.profile.cash, 13);
  assert.equal(laundryStatus(roundtrip(dry.save), transferAt).remaining, DRY_MINUTES);
  assert.equal(useLaundry(dry.save, 'collect', atMinute(lastNight + WASH_MINUTES + DRY_MINUTES - 1)).ok, false);
  const collectAt = atMinute(lastNight + WASH_MINUTES + DRY_MINUTES);
  const collected = useLaundry(roundtrip(dry.save), 'collect', collectAt);
  assert.ok(collected.ok);
  assert.equal(readNeeds(collected.save).comfort, readNeeds(original).comfort + 14);
  assert.equal(readNeeds(collected.save).stress, readNeeds(original).stress - 5);
  assert.equal(collected.save.profile.cash, 13);
  assert.equal(readApartment(collected.save).laundry.loads, 1);
  assert.equal(readApartment(collected.save).keys, true);
  assert.deepEqual(readApartment(collected.save).lease, readApartment(original).lease);
  assert.equal(useLaundry(roundtrip(collected.save), 'collect', collectAt).ok, false);
});

test('unleased, keyless, and insufficient-funds players never incur charges', () => {
  for (const save of [seed(), sign(seed()), resident(4)]) {
    const result = useLaundry(save, 'wash', atMinute(1435));
    assert.equal(result.ok, false);
    assert.equal(result.save, save);
    assert.deepEqual(laundryMenu(save, atMinute(1435)).options.map(o => o.id), ['leave']);
  }
});

test('existing HUD receives only the correct button for each stage', () => {
  const start = resident();
  const time = 100;
  const options = (save, minutes) => laundryMenu(save, atMinute(minutes)).options.map(o => o.id);
  assert.deepEqual(options(start, time), ['wash', 'leave']);
  const wash = useLaundry(start, 'wash', atMinute(time)).save;
  assert.deepEqual(options(wash, time), ['leave']);
  assert.deepEqual(options(wash, time + WASH_MINUTES), ['dry', 'leave']);
  const dry = useLaundry(wash, 'dry', atMinute(time + WASH_MINUTES)).save;
  assert.deepEqual(options(dry, time + WASH_MINUTES + DRY_MINUTES), ['collect', 'leave']);
});
