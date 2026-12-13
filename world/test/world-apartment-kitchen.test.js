import test from 'node:test';
import assert from 'node:assert/strict';
import { collectKeys, signLease, moveInStep } from '../src/world/life/apartments.js';
import { buyChesterGrocery, readChesterGroceries } from '../src/world/life/chester-market.js';
import { cookApartmentMeal } from '../src/world/life/apartment-kitchen.js';
import { readNeeds } from '../src/world/life/needs.js';

const base = () => ({ profile: { cash: 4000 }, world: { day: 1, hour: 12, life: { activities: { stats: { hunger: 50 } } } } });
const bag = save => buyChesterGrocery(save, 'market-grocery-bag', { hour: 12 }).save;
const lease = (s, unitId = '2b') => signLease(s, { unitId, day: 1 }).save;
const stocked = s => moveInStep(collectKeys(lease(s)).save, 'kitchen').save;

test('2B cooking consumes bought groceries once, with no second charge or save migration', () => {
  const before = stocked(bag(base()));
  const next = cookApartmentMeal(before);
  assert.ok(next.ok);
  assert.equal(readNeeds(before).hunger, 50);
  assert.equal(readNeeds(next.save).hunger, 82);
  assert.equal(next.save.profile.cash, before.profile.cash);
  assert.deepEqual(next.save.world.life.apartment, before.world.life.apartment);
  assert.equal(readChesterGroceries(before).length, 1);
  assert.equal(readChesterGroceries(next.save).length, 0);
  const restored = JSON.parse(JSON.stringify(next.save));
  assert.equal(cookApartmentMeal(restored).save, restored);
  assert.match(cookApartmentMeal(restored).reason, /Chester Market/);
});

test('cannot cook without keys, before kitchen setup, or while full; no ingredients lost', () => {
  const keyless = lease(bag(base()));
  const unstocked = collectKeys(keyless).save;
  const wrongUnit = moveInStep(collectKeys(lease(bag(base()), '1a')).save, 'kitchen').save;
  const full = base();
  full.world.life.activities.stats.hunger = 100;
  for (const save of [keyless, unstocked, wrongUnit, stocked(bag(full))]) {
    const denied = cookApartmentMeal(save);
    assert.equal(denied.ok, false);
    assert.equal(denied.save, save);
    assert.equal(readChesterGroceries(save)[0].count, 1);
  }
});
