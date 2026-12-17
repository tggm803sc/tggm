import assert from 'node:assert/strict';
import test from 'node:test';
import { createCareerSave } from '../src/world/save.js';
import { doActivity } from '../src/world/life/city-activities.js';
import { eatFamilyMeal } from '../src/world/life/family-visits.js';
import { advanceNeeds } from '../src/world/life/needs.js';
import { activeMoodlets, grantMoodlet, studioMoodletBonus } from '../src/world/life/moodlets.js';
import { makeBeat, readProducer, recordTake } from '../src/world/life/producer.js';
import { saveStudioSession } from '../src/world/studio-sessions.js';

function career() {
  const save = createCareerSave({ profile: { id: 'moodlet-qa', xp: 0, cash: 1000 }, now: 1 }).save;
  save.world.hour = 9;
  return save;
}
const ids = (save, clock) => activeMoodlets(save, clock).map(row => row.id);

test('2B key gate, an actual meal, and active rest create optional career-local moodlets', () => {
  const save = career();
  assert.equal(doActivity(save, 'tidy-apartment', { hour: 9 }).ok, false);
  save.world.life = { apartment: { keys: true, lease: { unitId: '2b' } } };
  const tidy = doActivity(save, 'tidy-apartment', { day: 1, hour: 9, at: 20 });
  assert.ok(tidy.ok);
  assert.deepEqual(ids(tidy.save), ['inspired']);
  assert.deepEqual(tidy.save.progress, save.progress);
  assert.equal(tidy.save.profile.cash, save.profile.cash);
  const meal = eatFamilyMeal(tidy.save, { day: 1, at: 21 });
  assert.deepEqual(ids(meal.save), ['inspired', 'energized']);
  assert.equal(eatFamilyMeal(meal.save, { day: 1 }).save, meal.save);
  const partial = advanceNeeds(meal.save, { day: 1, hour: 9, activeMinutes: 31, seatedMinutes: 7 }, 25);
  assert.deepEqual(ids(partial), ['inspired', 'energized']);
  const rested = advanceNeeds(JSON.parse(JSON.stringify(partial)), { day: 1, hour: 10, activeMinutes: 10, seatedMinutes: 8 }, 26);
  assert.deepEqual(ids(rested, { day: 1, hour: 10 }), ['inspired', 'energized', 'focused']);
  assert.equal(studioMoodletBonus(rested, { day: 1, hour: 10 }), 20);
});

test('expiration uses in-game minutes, never wall time or same-day refresh', () => {
  const save = career();
  const next = grantMoodlet(save, 'energized', { day: 1, hour: 23 }, 9);
  assert.equal(grantMoodlet(next, 'energized', { day: 1, hour: 23.5 }, 1000), next);
  assert.deepEqual(ids(next, { day: 2, hour: 1.99 }), ['energized']);
  assert.deepEqual(ids(next, { day: 2, hour: 2 }), []);
  assert.deepEqual(ids(next, { day: 1, hour: 22 }), []);
  assert.deepEqual(ids(career()), []);
});

test('moodlets boost producer takes and award Studio 808 recording bonus only once per game day', () => {
  const save = career();
  const beat = makeBeat(save, { seed: 77, at: 2 }).save;
  const inspired = grantMoodlet(beat, 'inspired', {}, 3);
  const baseline = recordTake(beat, { seed: 21, at: 4 });
  const boosted = recordTake(inspired, { seed: 21, at: 4 });
  assert.ok(baseline.ok && boosted.ok);
  assert.equal(boosted.take.score, baseline.take.score);
  assert.equal(boosted.xp - baseline.xp, 12);
  const blank = saveStudioSession(inspired, { id: 'scratch' });
  assert.equal(blank.moodletXp, 0);
  const recording = { id: 'cut1', recorded: true, durationSeconds: 4 };
  const kept = saveStudioSession(blank.save, recording);
  assert.equal(kept.moodletXp, 12);
  assert.equal(readProducer(kept.save).xp, readProducer(beat).xp + 12);
  const repeated = saveStudioSession(JSON.parse(JSON.stringify(kept.save)), { ...recording, id: 'cut2' });
  assert.equal(repeated.moodletXp, 0);
  assert.deepEqual(repeated.save.progress, save.progress);
  assert.equal(repeated.save.profile.cash, save.profile.cash);
});
