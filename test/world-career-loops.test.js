import test from 'node:test';
import assert from 'node:assert/strict';

import { CAREERS } from '../src/world/data/bible.js';
import { createCareerSave, readSaveSlots, writeSave } from '../src/world/save.js';
import { isVenueOpen, venueById } from '../src/world/venues.js';
import { VENUE_ACTIVITY_SCRIPTS } from '../src/world/venue-activities.js';
import {
  CAREER_LOOPS,
  applyCareerActivity,
  careerLoop,
  careerLoopView,
} from '../src/world/career-loops.js';

function baseSave(careerId) {
  const career = CAREERS.find((entry) => entry.id === careerId);
  const created = createCareerSave({
    profile: {
      id: `p-${careerId}`,
      name: `Test ${career.label}`,
      careerId,
      careerLabel: career.label,
      districtId: 'runway',
      cash: 1000,
      reputation: 10,
      xp: 0,
    },
  });
  assert.ok(created.ok);
  return { ...created.save, world: { ...created.save.world, day: 1, hour: 23 } };
}

function openHour(venue) {
  for (let hour = 0; hour < 24; hour += 1) if (isVenueOpen(venue, hour)) return hour;
  throw new Error(`${venue.id} never opens`);
}

function memoryStore() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

test('all seven careers have three real venue gigs and three milestones', () => {
  assert.equal(Object.keys(CAREER_LOOPS).length, 7);
  const ids = new Set();
  for (const career of CAREERS) {
    const loop = careerLoop(career.id);
    assert.ok(loop, `${career.id} has a loop`);
    assert.ok(loop.intro.length > 20, `${career.id} has an introduction`);
    assert.ok(loop.objective.length > 20, `${career.id} has an objective`);
    assert.ok(loop.success.length > 20, `${career.id} has a success outcome`);
    assert.ok(loop.failure.length > 20, `${career.id} has a failure outcome`);
    assert.equal(loop.activities.length, 3, `${career.id} has three gigs`);
    assert.equal(loop.milestones.length, 3, `${career.id} has three milestones`);
    loop.activities.forEach((gigEntry, index) => {
      assert.ok(!ids.has(gigEntry.id), `${gigEntry.id} is unique`);
      ids.add(gigEntry.id);
      assert.ok(venueById(gigEntry.venueId), `${gigEntry.id} has a real venue`);
      assert.ok(VENUE_ACTIVITY_SCRIPTS[gigEntry.venueId], `${gigEntry.id} has a venue script`);
      assert.equal(VENUE_ACTIVITY_SCRIPTS[gigEntry.venueId].action, gigEntry.action, `${gigEntry.id} reuses its venue action`);
      assert.equal(gigEntry.unlockAt, index, `${gigEntry.id} unlocks in sequence`);
      assert.ok(gigEntry.bonusCash > 0 && gigEntry.careerXp > 0 && gigEntry.reputation > 0);
      assert.ok(gigEntry.title && gigEntry.brief && gigEntry.success && gigEntry.failure);
    });
  }
  assert.equal(ids.size, 21);
});

test('each career unlocks and completes three gigs with cash, XP, reputation and milestones', () => {
  for (const career of CAREERS) {
    let save = baseSave(career.id);
    const loop = careerLoop(career.id);
    const startCash = save.profile.cash;
    const startRep = save.profile.reputation;

    for (let index = 0; index < 3; index += 1) {
      const gigEntry = loop.activities[index];
      const venue = venueById(gigEntry.venueId);
      const hour = openHour(venue);
      const day = index + 1;
      const before = careerLoopView(save, { hour, day });
      const activity = before.activities[index];
      assert.equal(activity.unlocked, true, `${career.id} gig ${index} is unlocked`);
      assert.equal(activity.available, true, `${career.id} gig ${index} is available at ${hour}:00`);
      if (index > 0) assert.equal(before.activities[index - 1].completed, true);

      const result = applyCareerActivity(save, {
        venueId: gigEntry.venueId,
        action: gigEntry.action,
        day,
        success: true,
      });
      assert.ok(result, `${career.id} gig ${index} records`);
      assert.equal(result.success, true);
      assert.ok(result.cash > 0);
      assert.ok(result.careerXp > 0);
      assert.ok(result.reputation > 0);
      assert.ok(result.milestones.length >= 1, `${career.id} gig ${index} claims a milestone`);
      save = result.save;
      save = { ...save, world: { ...save.world, day, hour } };

      const after = careerLoopView(save, { hour, day });
      assert.equal(after.completedCount, index + 1);
      assert.equal(after.activities[index].completed, true);
      assert.equal(after.lastOutcome.kind, 'success');
      assert.equal(after.milestones.filter((item) => item.claimed).length, index + 1);
    }

    const finished = careerLoopView(save, { hour: 23, day: 3 });
    assert.equal(finished.festivalUnlockXp, 120);
    assert.equal(finished.festivalReady, true, `${career.id} earns its festival room through its own gigs`);
    assert.equal(finished.festivalMissingXp, 0);

    const expectedCash = startCash
      + loop.activities.reduce((sum, entry) => sum + entry.bonusCash, 0)
      + loop.milestones.reduce((sum, entry) => sum + entry.rewardCash, 0);
    assert.equal(save.profile.cash, expectedCash, `${career.id} gig and milestone cash is exact`);
    assert.ok(save.profile.reputation > startRep);
    assert.ok(save.world.career.xp > 0);
    assert.equal(save.world.career.gigs, 3);
    assert.equal(Object.keys(save.world.career.completedGigs).length, 3);
    assert.equal(save.world.career.milestones.length, 3);
    assert.equal(save.world.career.unlocks.length, 3);
    assert.equal(save.world.career.lastOutcome.kind, 'success');
  }
});

test('every career’s completed ladder survives a save round trip intact', () => {
  for (const career of CAREERS) {
    let save = baseSave(career.id);
    const loop = careerLoop(career.id);
    loop.activities.forEach((entry, index) => {
      const result = applyCareerActivity(save, { venueId: entry.venueId, action: entry.action, day: index + 1, success: true });
      assert.ok(result, `${career.id} records gig ${index + 1}`);
      save = result.save;
      save = { ...save, world: { ...save.world, day: index + 1 } };
    });

    const store = memoryStore();
    assert.ok(writeSave(save, store).ok);
    const loaded = readSaveSlots(store).saves[0];
    assert.deepEqual(loaded.world.career, save.world.career, `${career.id} career block reloads identically`);
    assert.equal(loaded.profile.cash, save.profile.cash, `${career.id} cash reloads`);
    assert.equal(loaded.profile.reputation, save.profile.reputation, `${career.id} reputation reloads`);
    assert.equal(loaded.profile.xp, save.profile.xp, `${career.id} global XP reloads`);
    assert.equal(loaded.progress.level, save.progress.level, `${career.id} level reloads`);
  }
});

test('a career gig pays its career bonus only once, even after a reload', () => {
  const save = baseSave('artist');
  const gigEntry = careerLoop('artist').activities[0];
  const hour = openHour(venueById(gigEntry.venueId));
  const first = applyCareerActivity({ ...save, world: { ...save.world, hour } }, {
    venueId: gigEntry.venueId,
    action: gigEntry.action,
    day: 1,
    success: true,
  });
  assert.ok(first);

  const store = memoryStore();
  assert.ok(writeSave(first.save, store).ok);
  const loaded = readSaveSlots(store).saves[0];
  const again = applyCareerActivity(loaded, {
    venueId: gigEntry.venueId,
    action: gigEntry.action,
    day: 2,
    success: true,
  });
  assert.equal(again, null, 'completed career gigs do not pay again');
  assert.equal(loaded.world.career.completedGigs[gigEntry.id].day, 1);
});

test('a failed attempt records the failure without paying and can retry the next day', () => {
  const save = baseSave('producer');
  const gigEntry = careerLoop('producer').activities[0];
  const failed = applyCareerActivity(save, {
    venueId: gigEntry.venueId,
    action: gigEntry.action,
    day: 1,
    success: false,
  });
  assert.ok(failed);
  assert.equal(failed.success, false);
  assert.equal(failed.cash, 0);
  assert.equal(failed.careerXp, 0);
  assert.equal(failed.reputation, 0);
  assert.equal(failed.save.world.career.failures, 1);
  assert.equal(failed.save.world.career.lastOutcome.kind, 'failure');
  assert.equal(failed.save.profile.cash, save.profile.cash);
  assert.equal(
    applyCareerActivity(failed.save, { venueId: gigEntry.venueId, action: gigEntry.action, day: 1, success: true }),
    null,
    'the same day cannot retry',
  );
  const retry = applyCareerActivity(failed.save, {
    venueId: gigEntry.venueId,
    action: gigEntry.action,
    day: 2,
    success: true,
  });
  assert.ok(retry);
  assert.equal(retry.success, true);
  assert.equal(retry.save.world.career.failures, 1);
});

test('locked gigs and mismatched activities cannot be claimed', () => {
  const save = baseSave('dj');
  const loop = careerLoop('dj');
  assert.equal(
    applyCareerActivity(save, { venueId: loop.activities[1].venueId, action: loop.activities[1].action, day: 1 }),
    null,
    'the second gig is locked before the first is complete',
  );
  assert.equal(
    applyCareerActivity(save, { venueId: 'meridian-diner', action: 'serve', day: 1 }),
    null,
    'another career’s gig is not claimable',
  );
});

test('career loop view exposes people, places, outcomes and progress', () => {
  const save = baseSave('creator');
  const hour = openHour(venueById('the-current'));
  const view = careerLoopView({ ...save, world: { ...save.world, hour } }, { hour, day: 1 });
  assert.equal(view.careerId, 'creator');
  assert.equal(view.activities.length, 3);
  assert.equal(view.activities[0].available, true);
  assert.equal(view.activities[0].npc.name, 'Skye');
  assert.ok(view.activities[0].venue.name.includes('The Current'));
  assert.equal(view.activities[1].unlocked, false);
  assert.equal(view.activities[1].status, 'locked');
  assert.equal(view.milestones[0].unlocked, false);
  assert.equal(view.festivalReady, false);
  assert.equal(view.festivalMissingXp, 120);
  assert.equal(view.lastOutcome, null);
});
