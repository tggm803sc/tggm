import assert from 'node:assert/strict';
import test from 'node:test';
import { canReachFamilyTv, canWatchFamilyTv, FAMILY_TV, finishFamilyTv, readFamilyVisits, eatFamilyMeal } from '../src/world/life/family-visits.js';
import { readNeeds } from '../src/world/life/needs.js';

test('family TV control is local to the cabinet and the sofa can watch it', () => {
  assert.ok(canReachFamilyTv(FAMILY_TV));
  assert.ok(canWatchFamilyTv({ x: -6.85, z: 4.72 }));
  assert.ok(!canReachFamilyTv({ x: -6, z: 5.6 }), 'Atlas remains a separate interaction');
  assert.ok(!canWatchFamilyTv({ x: 0, z: 5.4 }), 'hall/exit is not a viewing spot');
  assert.ok(!canWatchFamilyTv({ x: NaN, z: 5 }));
});

test('family television shares life save data with dinner and only credits one break per day', () => {
  const before = { world: { entry: { stage: 'chester' }, life: { activities: { stats: { mood: 58, stress: 25, hunger: 42 } } } } };
  const meal = eatFamilyMeal(before, { day: 3, at: 1 });
  const first = finishFamilyTv(meal.save, { day: 3, at: 2 });
  assert.equal(readNeeds(first.save).mood, 62);
  assert.equal(readNeeds(first.save).stress, 22);
  assert.equal(readNeeds(first.save).hunger, 66);
  const restored = JSON.parse(JSON.stringify(first.save));
  assert.equal(readFamilyVisits(restored).mealDay, 3);
  assert.equal(readFamilyVisits(restored).tvDay, 3);
  assert.equal(finishFamilyTv(restored, { day: 3 }).save, restored);
  assert.equal(readNeeds(finishFamilyTv(restored, { day: 4 }).save).mood, 66);
  assert.equal(restored.world.entry.stage, 'chester');
});
