/**
 * Studio 808 — one clean session, end to end.
 *
 * The unit files pin each piece; this walks the loop the player actually
 * plays: book the room, cut a take, settle through the venue table and the
 * booked rate, open Northside with the scored take, sign, and then check that
 * none of it can pay twice after a reload.
 *
 * The host's `onVenue` callback lives in main.js next to the HUD, so the payout
 * step is mirrored here from that callback — same fields, same clamping — and
 * kept in one helper so a save written by the test is the save the game writes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { STUDIO_BOOKING_OPTIONS, applyBookedRate, bookStudioRoom, readStudioBooking } from '../src/world/studio-booking.js';
import { payVenueActivity } from '../src/world/venue-activity-run.js';
import { scoreTake } from '../src/world/studio-recording.js';
import {
  LABEL_ADVANCE,
  LABEL_CAREER_XP,
  LABEL_FOLLOWING,
  labelPrompt,
  northsideSession,
  passLabelDeal,
  readLabelDeal,
  signLabelDeal,
  unlockLabelOffer,
} from '../src/world/label-deal.js';
import { addSessionTrack, readMusic, releaseTrack, settleReleaseDay } from '../src/world/releases.js';
import { createCareerSave, validateSave } from '../src/world/save.js';
import { readVenueState } from '../src/world/venues.js';
import { levelForXp } from '../src/world/avatar-config.js';

function newSave() {
  const save = createCareerSave({
    profile: {
      id: 'studio-flow-test',
      name: 'Ade Goode',
      careerId: 'producer',
      careerLabel: 'Producer',
      districtId: 'studio-row',
      cash: 5000,
      reputation: 4,
      xp: 120,
      energy: 90,
      skills: { performance: 2, writing: 2, production: 3, business: 1 },
    },
  }).save;
  // The career block is what `awardCareerXp` reads; a fresh save has the track
  // but no career record until the first night is worked.
  return { ...save, world: { ...save.world, career: { ...save.world.career, careerId: 'producer', xp: 0 } } };
}

/** The `onVenue` callback in main.js, as a pure step. */
function commitVenuePayout(save, { venueId, state, cash = 0, reputation = 0, xp = 0 }) {
  const profile = save.profile;
  const nextXp = Math.max(0, (profile.xp || 0) + (Number(xp) || 0));
  return {
    ...save,
    world: { ...(save.world || {}), venues: { ...(save.world?.venues || {}), [venueId]: state } },
    profile: {
      ...profile,
      cash: Math.max(0, (profile.cash || 0) + (Number(cash) || 0)),
      reputation: Math.max(0, (profile.reputation || 0) + (Number(reputation) || 0)),
      xp: nextXp,
    },
    progress: { ...save.progress, level: levelForXp(nextXp).level, xp: nextXp },
    modified: Date.now(),
  };
}

/** Book, cut and record one session the way `commitVenueOutcome` settles it. */
function settleSession(save, { day, hour, take }) {
  const table = payVenueActivity('studio-808', readVenueState(save, 'studio-808'), day, hour);
  assert.ok(table, 'the venue table should pay the session');
  const settled = applyBookedRate(table, { day, hour, take });
  const next = commitVenuePayout(save, {
    venueId: 'studio-808',
    state: settled.state,
    cash: settled.cash,
    reputation: settled.reputation,
    xp: settled.xp,
  });
  const recorded = addSessionTrack(next, { result: settled, day, hour });
  return { save: recorded.save, track: recorded.track, settled };
}

const cleanTake = scoreTake({
  beatId: 'boom-bap',
  mixId: 'low-end',
  hits: Array.from({ length: 12 }, () => ({ delta: 3 })),
});

test('book, cut, settle, unlock Northside and sign — each step once', () => {
  assert.equal(cleanTake.grade, 'S');

  // 1. The desk sells the room and lifts the console's daily lock.
  const start = newSave();
  const booked = bookStudioRoom(start, { optionId: 'studio-two-hours', day: 3, hour: 22, at: 1000 });
  assert.equal(booked.ok, true, booked.reason);
  assert.equal(booked.save.profile.cash, 5000 - STUDIO_BOOKING_OPTIONS[0].cost);
  assert.equal(readStudioBooking(booked.save, { day: 3, hour: 22 }).bookedToday, true);

  // 2. The venue table pays the session; the booked rate pays the take.
  const table = payVenueActivity('studio-808', readVenueState(booked.save, 'studio-808'), 3, 23);
  assert.ok(table, 'the venue table should pay the session');
  const settled = applyBookedRate(table, { day: 3, hour: 23, take: cleanTake });
  assert.ok(settled.bookedRate, 'a scored take should earn the booked rate');
  assert.equal(settled.state.booking.status, 'played');
  assert.equal(settled.state.booking.record.take.grade, 'S');
  assert.equal(settled.state.booking.record.cash, Math.round(STUDIO_BOOKING_OPTIONS[0].bonus.cash * cleanTake.payMultiplier));

  let save = commitVenuePayout(booked.save, {
    venueId: 'studio-808',
    state: settled.state,
    cash: settled.cash,
    reputation: settled.reputation,
    xp: settled.xp,
  });
  assert.equal(save.profile.cash, booked.save.profile.cash + settled.cash);
  assert.equal(readStudioBooking(save, { day: 3, hour: 23 }).played, true);

  // 3. Nothing pays a second time: the day is spent and the slot is closed.
  assert.equal(payVenueActivity('studio-808', readVenueState(save, 'studio-808'), 3, 23), null);
  const replay = applyBookedRate(
    { state: readVenueState(save, 'studio-808'), cash: 140, reputation: 6, xp: 90, line: '' },
    { day: 3, hour: 23, take: cleanTake },
  );
  assert.equal(replay.bookedRate, undefined);
  assert.equal(replay.cash, 140);
  assert.equal(replay.state.booking.status, 'played');

  // 4. The clean take opens the label; signing pays and records the deal.
  const opened = unlockLabelOffer(save, { take: cleanTake, day: 3, hour: 23, at: 2000 });
  assert.equal(opened.ok, true);
  save = opened.save;
  assert.equal(labelPrompt(save).action, 'offer');

  const cashBeforeSign = save.profile.cash;
  const careerXpBefore = save.world.career.xp;
  const followingBefore = readVenueState(save, 'studio-808').following;
  const signed = signLabelDeal(save, { at: 3000 });
  assert.equal(signed.ok, true);
  save = signed.save;
  assert.equal(save.profile.cash, cashBeforeSign + LABEL_ADVANCE);
  assert.equal(save.world.career.xp, careerXpBefore + LABEL_CAREER_XP);
  assert.equal(readVenueState(save, 'studio-808').following, followingBefore + LABEL_FOLLOWING);
  assert.equal(readLabelDeal(save).status, 'signed');
  assert.equal(readLabelDeal(save).deal.advance, LABEL_ADVANCE);
  // No unpaid royalty field: a rate that pays nothing must not be recorded as if it would.
  assert.equal(readLabelDeal(save).deal.royalty, undefined);
  assert.equal(validateSave(save).ok, true, JSON.stringify(validateSave(save).errors));

  // 5. The reload cannot pay the advance or the offer again.
  const reloaded = JSON.parse(JSON.stringify(save));
  assert.equal(signLabelDeal(reloaded).ok, false);
  assert.equal(unlockLabelOffer(reloaded, { take: cleanTake, day: 4, hour: 22 }).ok, false);
  assert.equal(readStudioBooking(reloaded, { day: 3 }).played, true);
  assert.equal(labelPrompt(reloaded).action, 'signed');
});

test('the signed deal buys a second master, and its 45% pays once a night', () => {
  // 1. One clean session — the first master.
  let save = newSave();
  save = bookStudioRoom(save, { optionId: 'studio-two-hours', day: 3, hour: 22, at: 1000 }).save;
  const first = settleSession(save, { day: 3, hour: 23, take: cleanTake });
  save = first.save;
  assert.equal(readMusic(save).tracks.length, 1);

  // 2. Sign: the first master stays the player's, and the deal owes one room.
  save = signLabelDeal(unlockLabelOffer(save, { take: cleanTake, day: 3, hour: 23 }).save, { at: 2000 }).save;
  assert.equal(readMusic(save).tracks[0].master, 'player');
  assert.equal(readMusic(save).tracks[0].status, 'unreleased');
  assert.equal(northsideSession(save).available, true);

  // 3. The covered session is free and produces the second master.
  const cashBeforeRoom = save.profile.cash;
  const covered = bookStudioRoom(save, { optionId: 'northside-session', day: 4, hour: 22 });
  assert.equal(covered.ok, true, covered.reason);
  assert.equal(covered.save.profile.cash, cashBeforeRoom);
  const second = settleSession(covered.save, { day: 4, hour: 23, take: cleanTake });
  save = second.save;
  const tracks = readMusic(save).tracks;
  assert.equal(tracks.length, 2);
  assert.notEqual(tracks[0].id, tracks[1].id);

  // 4. Northside takes the new master at 45%, once.
  const released = releaseTrack(save, { trackId: tracks[1].id, channel: 'northside', day: 4, hour: 23 });
  assert.equal(released.ok, true, released.reason);
  assert.equal(released.rate, 45);
  save = released.save;
  assert.equal(releaseTrack(save, { trackId: tracks[1].id, channel: 'northside', day: 5 }).ok, false);

  // 5. Night five pays the royalty through the wallet; the unreleased master earns nothing.
  const cashBefore = save.profile.cash;
  const night = settleReleaseDay(save, { day: 5 });
  assert.equal(night.entries.length, 1);
  assert.equal(night.entries[0].trackId, tracks[1].id);
  assert.equal(night.save.profile.cash, cashBefore + night.paid);
  assert.equal(readMusic(night.save).tracks[0].revenue.paid, 0);
  save = night.save;
  assert.equal(validateSave(save).ok, true);

  // 6. A reload cannot pay night five twice, but night six still pays.
  const reloaded = JSON.parse(JSON.stringify(save));
  assert.equal(settleReleaseDay(reloaded, { day: 5 }).paid, 0);
  assert.equal(readMusic(reloaded).ledger.length, 1);
  const sixth = settleReleaseDay(reloaded, { day: 6 });
  assert.ok(sixth.paid > 0);
  assert.equal(readMusic(sixth.save).ledger.length, 2);
});

test('a session with no take earns no booked rate, and passing stays passed', () => {
  const start = newSave();
  const booked = bookStudioRoom(start, { optionId: 'studio-night', day: 4, hour: 23 });
  const table = payVenueActivity('studio-808', readVenueState(booked.save, 'studio-808'), 4, 23);
  const bare = applyBookedRate(table, { day: 4, hour: 23 });
  assert.equal(bare.bookedRate, undefined);
  assert.equal(bare.state.booking.status, 'booked');
  assert.equal(bare.cash, table.cash);

  // Passing the original deal is respected: no advance, and no signing after.
  const opened = unlockLabelOffer(start, { take: cleanTake, day: 4, hour: 23 });
  const passed = passLabelDeal(opened.save, { at: 4000 });
  assert.equal(passed.ok, true);
  assert.equal(passed.save.profile.cash, start.profile.cash);
  assert.equal(readLabelDeal(passed.save).status, 'passed');
  assert.equal(signLabelDeal(passed.save).ok, false);
  assert.equal(labelPrompt(passed.save).action, 'passed');
  assert.equal(validateSave(passed.save).ok, true);
});
