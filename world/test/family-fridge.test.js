import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { canReachFamilyFridge, eatFamilyFridgePlate, eatFamilyMeal, readFamilyVisits } from '../src/world/life/family-visits.js';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { collectKeys, signLease } from '../src/world/life/apartments.js';
import { readNeeds } from '../src/world/life/needs.js';

const saveAt = (stage) => createCareerSave({ profile: {
  id: 'fridge-fixture', name: 'Fridge fixture', cash: 4000, careerId: 'producer',
}, stage }).save;
const returnedSave = () => collectKeys(signLease(saveAt('first-apartment'), { unitId: '2b', day: 1 }).save).save;

test('the family fridge is reachable on clear kitchen floor only after collecting the apartment keys', () => {
  const save = returnedSave();
  const { colliders } = buildFamilyHome({ settings: { dynamicLights: 0 } });
  for (const x of [7.06, 7.11, 7.5, 7.68]) for (const z of [1.50, 1.9, 2.20, 2.32]) {
    assert.ok(canReachFamilyFridge({ x, z }, save));
    assert.equal(colliders.some(c => x + 0.42 > c.minX && x - 0.42 < c.maxX &&
      z + 0.42 > c.minZ && z - 0.42 < c.maxZ), false);
  }
  assert.equal(canReachFamilyFridge({ x: 8.5, z: 1.9 }, save), false);
  assert.equal(canReachFamilyFridge({ x: 6.9, z: 1.9 }, save), false);
  assert.equal(canReachFamilyFridge({ x: 7.11, z: 2.5 }, save), false);
  assert.equal(canReachFamilyFridge({ x: 7.5, z: 1.9 }, saveAt('family-home')), false);
  assert.equal(canReachFamilyFridge({ x: 7.5, z: 1.9 }, saveAt('first-apartment')), false);
  assert.equal(eatFamilyFridgePlate(saveAt('family-home'), { day: 1 }), null);
});

test('fridge and table share the daily family meal even after restoring the save', () => {
  const save = returnedSave(), day = 3;
  const plated = eatFamilyFridgePlate(save, { day });
  assert.equal(readNeeds(plated.save).hunger, readNeeds(save).hunger + 24);
  assert.equal(plated.save.profile.cash, save.profile.cash);
  assert.equal(readFamilyVisits(plated.save).mealDay, day);
  const values = new Map();
  const storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
  assert.equal(writeSave(plated.save, storage).ok, true);
  const restored = loadSave('slot-1', storage).save;
  assert.ok(restored);
  assert.equal(eatFamilyMeal(restored, { day }).already, true);
  assert.equal(eatFamilyFridgePlate(restored, { day }).already, true);
  assert.equal(eatFamilyFridgePlate(eatFamilyMeal(save, { day }).save, { day }).already, true);
  assert.equal(eatFamilyFridgePlate(restored, { day: day + 1 }).already, false);
});
