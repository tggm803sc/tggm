import test from 'node:test';
import assert from 'node:assert/strict';
import { buyChesterGrocery, eatChesterGrocery, isChesterMarketOpen, readChesterGroceries } from '../src/world/life/chester-market.js';
import { readNeeds } from '../src/world/life/needs.js';

const fixture = () => ({ profile: { cash: 31, name: 'Test' }, world: { entry: { stage: 'chester' }, life: { apartment: { keys: true }, activities: { stats: { hunger: 50 } } } } });

test('grocery checkout debits the real wallet and puts an item in persistent inventory', () => {
  const before = fixture();
  const receipt = buyChesterGrocery(before, 'market-grocery-bag', { hour: 7, at: 1 });
  assert.ok(receipt.ok);
  assert.equal(receipt.save.profile.cash, 9);
  assert.equal(before.profile.cash, 31);
  assert.equal(receipt.save.world.entry, before.world.entry);
  assert.equal(receipt.save.world.life.apartment, before.world.life.apartment);
  const reloaded = JSON.parse(JSON.stringify(receipt.save));
  assert.deepEqual(readChesterGroceries(reloaded).map(({ id, count }) => [id, count]), [['market-grocery-bag', 1]]);
  const meal = eatChesterGrocery(reloaded, 'market-grocery-bag', { at: 2 });
  assert.ok(meal.ok);
  assert.equal(meal.save.profile.cash, 9);
  assert.equal(readNeeds(meal.save).hunger, 82);
  assert.deepEqual(readChesterGroceries(meal.save), []);
  assert.equal(eatChesterGrocery(meal.save, 'market-grocery-bag').save, meal.save);
});

test('closed, unaffordable, invalid and full purchases leave the save as-is', () => {
  const before = fixture();
  assert.equal(isChesterMarketOpen(6.99), false);
  assert.equal(isChesterMarketOpen(7), true);
  assert.equal(isChesterMarketOpen(21), false);
  assert.equal(buyChesterGrocery(before, 'market-sandwich', { hour: 21 }).save, before);
  assert.equal(buyChesterGrocery(before, '__proto__', { hour: 7 }).save, before);
  const poor = { ...before, profile: { cash: 7 } };
  assert.equal(buyChesterGrocery(poor, 'market-sandwich', { hour: 7 }).save, poor);
  const limit = { ...before, world: { ...before.world, life: { ...before.world.life, chesterGroceries: { 'market-sandwich': 12 } } } };
  assert.equal(buyChesterGrocery(limit, 'market-sandwich', { hour: 7 }).save, limit);
});

test('eating at full hunger does not discard the purchased item', () => {
  const filled = fixture();
  filled.world.life.activities.stats.hunger = 100;
  const bought = buyChesterGrocery(filled, 'market-sandwich', { hour: 8 }).save;
  const attempt = eatChesterGrocery(bought, 'market-sandwich');
  assert.ok(!attempt.ok);
  assert.equal(attempt.save, bought);
});
