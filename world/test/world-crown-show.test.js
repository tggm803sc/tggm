import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CROWN_CAPACITY,
  CROWN_CUES,
  CROWN_DOOR_OPTIONS,
  applyCrownShow,
  crownCueWindow,
  crownShowDoors,
  crownShowPlan,
} from '../src/world/crown-show.js';
import { applySideWork, sideWork } from '../src/world/careers.js';
import { readVenueState } from '../src/world/venues.js';

function crownSave(overrides = {}) {
  return {
    profile: { id: 'crown-test', name: 'Buffy', cash: 800, reputation: 20, xp: 0, ...(overrides.profile || {}) },
    progress: { level: 1, xp: 0, ...(overrides.progress || {}) },
    world: {
      day: 4,
      hour: 22,
      career: { careerId: 'artist', xp: 200, gigs: 0, history: [], ...(overrides.career || {}) },
      story: { flags: { 'crown-signed': true, ...(overrides.flags || {}) } },
      venues: {},
      ...(overrides.world || {}),
    },
  };
}

test('Crown show demand comes from reputation, career XP and the Crown flag', () => {
  const plan = crownShowPlan(crownSave(), { day: 4, hour: 22 });
  assert.equal(plan.status, 'ready');
  assert.equal(plan.format.id, 'crown-sessions');
  assert.equal(plan.capacity, CROWN_CAPACITY);
  assert.ok(plan.demand > 1000, `expected a real demand, got ${plan.demand}`);

  const unsigned = crownShowPlan(
    crownSave({ flags: { 'crown-signed': false }, profile: { reputation: 0 } }),
    { day: 4, hour: 22 },
  );
  assert.ok(plan.demand > unsigned.demand, 'the Crown list and reputation sell the room');
  assert.equal(crownShowPlan(crownSave(), { day: 4, hour: 12 }).status, 'closed');
});

test('one Crown show per in-game day, and the same day cannot settle twice', () => {
  const plan = crownShowPlan(crownSave(), { day: 4, hour: 22 });
  const show = { doors: crownShowDoors(plan, 'list'), energy: 70, cues: 2 };
  const settled = applyCrownShow(crownSave(), { plan, show, at: 1000 });
  assert.ok(settled);
  assert.equal(settled.result.sold, show.doors.sold);
  assert.equal(readVenueState(settled.save, 'the-crown').shows, 1);
  assert.equal(readVenueState(settled.save, 'the-crown').lastShowDay, 4);
  assert.equal(readVenueState(settled.save, 'the-crown').following, settled.result.following);

  assert.equal(crownShowPlan(settled.save, { day: 4, hour: 22 }).status, 'locked');
  assert.equal(applyCrownShow(settled.save, { plan, show, at: 1001 }), null);
  assert.equal(crownShowPlan(settled.save, { day: 5, hour: 22 }).status, 'ready');
});

test('the doors decision trades ticket revenue against room energy', () => {
  const plan = crownShowPlan(crownSave(), { day: 4, hour: 22 });
  const open = crownShowDoors(plan, 'open');
  const cap = crownShowDoors(plan, 'cap');
  assert.ok(open.sold > cap.sold);
  assert.ok(open.ticketRevenue > cap.ticketRevenue);
  assert.ok(cap.energy > open.energy);
  assert.equal(CROWN_DOOR_OPTIONS.length, 3);
  assert.ok(cap.sold <= 900, 'the capped room honours its advertised ceiling');
  assert.ok(open.sold <= CROWN_CAPACITY);
});

test('cue windows are three distinct beats, not a single auto-pass', () => {
  assert.equal(CROWN_CUES.length, 3);
  assert.equal(crownCueWindow(0.5), null);
  assert.equal(crownCueWindow(CROWN_CUES[0].at + 0.2)?.index, 0);
  assert.equal(crownCueWindow(CROWN_CUES[1].at + 0.2)?.index, 1);
  assert.equal(crownCueWindow(CROWN_CUES[2].at + 0.2)?.index, 2);
  assert.equal(crownCueWindow(CROWN_CUES[2].at + 90), null);
});

test('a strong Crown night sets followers, career XP and the headliner unlock', () => {
  const save = crownSave();
  const plan = crownShowPlan(save, { day: 4, hour: 22 });
  const show = { doors: crownShowDoors(plan, 'open'), energy: 88, cues: 3 };
  const settled = applyCrownShow(save, { plan, show, encore: true, at: 2000 });
  assert.ok(settled);
  const result = settled.result;
  assert.ok(result.cash > 0 && result.reputation > 0 && result.careerXp > 0);
  assert.ok(result.following > 0);
  assert.equal(result.headliner, true, 'a full, cued, encored room makes a headliner');
  assert.equal(settled.save.world.story.flags['crown-headliner'], true);
  assert.ok(settled.save.world.career.xp > save.world.career.xp);
  assert.equal(settled.save.world.career.history.at(-1).kind, 'crown-show');
  assert.equal(readVenueState(settled.save, 'the-crown').encores, 1);
  assert.equal(readVenueState(settled.save, 'the-crown').bestAttendance, show.doors.sold);

  const offers = sideWork(settled.save, { venueId: 'the-crown', hour: 22, day: 5 });
  const headline = offers.find((offer) => offer.id === 'crown-headline-set');
  assert.ok(headline, 'the show unlocks a repeat headline booking');
  assert.equal(headline.available, true);
  const booking = applySideWork(settled.save, {
    sideId: 'crown-headline-set',
    venueId: 'the-crown',
    hour: 22,
    day: 5,
  });
  assert.ok(booking);
  assert.equal(booking.cash, 420);
});

test('a thin room pays less and does not mint a headliner', () => {
  const save = crownSave({ profile: { reputation: 0 }, flags: { 'crown-signed': false } });
  const plan = crownShowPlan(save, { day: 7, hour: 22 });
  const show = { doors: crownShowDoors(plan, 'open'), energy: 48, cues: 0 };
  const settled = applyCrownShow(save, { plan, show, encore: false, at: 3000 });
  assert.ok(settled);
  assert.equal(settled.result.headliner, false);
  assert.equal(settled.save.world.story.flags['crown-headliner'], undefined);
  assert.ok(settled.result.cash > 0);
});
