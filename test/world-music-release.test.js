/**
 * TGG World — the portfolio, the masters and the first release.
 *
 * What these pin: a settled session makes exactly one master; signing never
 * takes a master that already exists; the signed deal buys one covered session
 * and that session makes a second master; a master is released once; an
 * unreleased master never earns; a released one pays its agreement's rate once
 * per city day and not again after a reload; and a legacy `deal.royalty` field
 * is not a payment entitlement.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { STUDIO_BOOKING_OPTIONS, applyBookedRate, bookStudioRoom } from '../src/world/studio-booking.js';
import { payVenueActivity } from '../src/world/venue-activity-run.js';
import { scoreTake } from '../src/world/studio-recording.js';
import { labelPrompt, northsideSession, readLabelDeal, signLabelDeal, unlockLabelOffer } from '../src/world/label-deal.js';
import {
  FOLLOWUP_RATE,
  PROMO_COST,
  PROMO_FOLLOWING,
  addSessionTrack,
  checkFollowUp,
  dailyGross,
  promoteTrack,
  readMusic,
  recordBoard,
  releaseDesk,
  releaseTrack,
  settleReleaseDay,
} from '../src/world/releases.js';
import { createCareerSave, validateSave } from '../src/world/save.js';
import { readVenueState } from '../src/world/venues.js';
import { receiveMessage } from '../src/world/phone.js';

const cleanTake = scoreTake({
  beatId: 'boom-bap',
  mixId: 'low-end',
  hits: Array.from({ length: 12 }, () => ({ delta: 3 })),
});

function baseSave({ cash = 3000 } = {}) {
  const save = createCareerSave({
    profile: {
      id: 'music-release-test',
      name: 'Ade Goode',
      careerId: 'producer',
      careerLabel: 'Producer',
      districtId: 'studio-row',
      cash,
      reputation: 6,
      xp: 250,
      energy: 90,
      skills: { performance: 2, writing: 2, production: 3, business: 1 },
    },
  }).save;
  return {
    ...save,
    world: { ...save.world, day: 3, hour: 22, career: { ...save.world.career, careerId: 'producer', xp: 0 } },
  };
}

/** Book, cut and record one session the way the session layer settles it. */
function recordSession(save, { day = 3, hour = 23, optionId = 'studio-two-hours', book = true } = {}) {
  let at = save;
  if (book) {
    const booked = bookStudioRoom(save, { optionId, day, hour: 22, at: 1000 + day });
    assert.equal(booked.ok, true, booked.reason);
    at = booked.save;
  }
  const table = payVenueActivity('studio-808', readVenueState(at, 'studio-808'), day, hour);
  assert.ok(table, 'the venue table should pay the session');
  const settled = applyBookedRate(table, { day, hour, take: cleanTake });
  const recorded = addSessionTrack(at, { result: settled, day, hour });
  assert.equal(recorded.ok, true);
  return { save: recorded.save, track: recorded.track, settled };
}

function signFrom(save, { day = 3, hour = 23 } = {}) {
  const opened = unlockLabelOffer(save, { take: cleanTake, day, hour, at: 2000 });
  assert.equal(opened.ok, true);
  const signed = signLabelDeal(opened.save, { at: 3000 });
  assert.equal(signed.ok, true);
  return signed.save;
}

test('a settled session becomes one master, and the same session cannot clone it', () => {
  const first = recordSession(baseSave());
  const music = readMusic(first.save);
  assert.equal(music.tracks.length, 1);
  assert.equal(music.tracks[0].id, 'master-001');
  assert.equal(music.tracks[0].title, 'Late Bus');
  assert.equal(music.tracks[0].sessionId, 'studio-808:d3');
  assert.equal(music.tracks[0].status, 'unreleased');
  assert.equal(music.tracks[0].master, 'player');
  assert.equal(music.tracks[0].grade, 'S');
  assert.equal(music.tracks[0].recordedDay, 3);
  assert.equal(music.tracks[0].coverage, 'desk');

  const replay = addSessionTrack(first.save, { result: first.settled, day: 3, hour: 23 });
  assert.equal(replay.ok, false);
  assert.equal(replay.duplicate, true);
  assert.equal(readMusic(replay.save).tracks.length, 1);
});

test('signing keeps the masters it did not record, and buys one covered session', () => {
  const first = recordSession(baseSave());
  const before = readMusic(first.save).tracks[0];
  const signed = signFrom(first.save);

  const label = readLabelDeal(signed);
  assert.equal(label.status, 'signed');
  assert.equal(label.terms.royaltyPct, 45);
  assert.equal(label.coveredSessions, 1);
  assert.equal(label.deal.royalty, undefined);

  // The master recorded before the deal is untouched by the signature.
  const after = readMusic(signed).tracks[0];
  assert.deepEqual(after, before);
  assert.equal(after.master, 'player');
  assert.equal(northsideSession(signed).available, true);

  // The covered room costs nothing and spends the voucher exactly once.
  const cashBefore = signed.profile.cash;
  const covered = bookStudioRoom(signed, { optionId: 'northside-session', day: 4, hour: 22, at: 4000 });
  assert.equal(covered.ok, true, covered.reason);
  assert.equal(covered.save.profile.cash, cashBefore);
  assert.equal(covered.booking.covered, true);
  assert.equal(covered.booking.cost, 0);
  assert.equal(readLabelDeal(covered.save).coveredSessions, 0);
  assert.equal(northsideSession(covered.save).available, false);
  const twice = bookStudioRoom(covered.save, { optionId: 'northside-session', day: 5, hour: 22 });
  assert.equal(twice.ok, false);

  // The second take is its own master: nothing is overwritten.
  const second = recordSession(covered.save, { day: 4, book: false });
  const tracks = readMusic(second.save).tracks;
  assert.equal(tracks.length, 2);
  assert.notEqual(tracks[0].id, tracks[1].id);
  assert.equal(new Set(tracks.map((track) => track.id)).size, 2);
  assert.equal(tracks[1].coverage, 'northside');
  assert.equal(tracks[1].title, 'Room Tone');
  assert.equal(tracks[0].id, 'master-001');
});

test('a master is released once, and keeping it earns nothing', () => {
  const first = recordSession(baseSave());
  const signed = signFrom(first.save);
  const { save } = recordSession(signed, { day: 4, optionId: 'northside-session' });
  const [track] = readMusic(save).tracks;

  const released = releaseTrack(save, { trackId: track.id, channel: 'independent', day: 4, hour: 23, at: 5000 });
  assert.equal(released.ok, true, released.reason);
  assert.equal(released.rate, 100);
  assert.equal(released.master, 'player');
  assert.equal(released.track.status, 'released');
  const again = releaseTrack(released.save, { trackId: track.id, channel: 'northside', day: 5 });
  assert.equal(again.ok, false);
  assert.match(again.reason, /already out/);

  // The release day itself pays nothing; an unreleased master never pays.
  assert.equal(settleReleaseDay(released.save, { day: 4 }).paid, 0);
  assert.equal(settleReleaseDay(released.save, { day: 5 }).entries.length, 1);
  const unreleased = readMusic(released.save).tracks.find((entry) => entry.status === 'unreleased');
  assert.ok(unreleased, 'the second master should still be unreleased');
  const held = settleReleaseDay(released.save, { day: 6 });
  assert.equal(held.entries.some((entry) => entry.trackId === unreleased.id), false);
  assert.equal(readMusic(held.save).tracks.find((entry) => entry.id === unreleased.id).revenue.gross, 0);
});

test('the 45% royalty settles once per city day and no reload pays it twice', () => {
  const first = recordSession(baseSave());
  const signed = signFrom(first.save);
  const second = recordSession(signed, { day: 4, optionId: 'northside-session' });
  const track = readMusic(second.save).tracks[1];

  const released = releaseTrack(second.save, { trackId: track.id, channel: 'northside', day: 4, hour: 23, at: 5000 });
  assert.equal(released.ok, true, released.reason);
  assert.equal(released.rate, 45);
  assert.equal(released.master, 'northside');

  const cashBefore = released.save.profile.cash;
  const night = settleReleaseDay(released.save, { day: 5, at: 6000 });
  assert.equal(night.entries.length, 1);
  assert.equal(night.entries[0].trackId, track.id);
  assert.equal(night.entries[0].rate, 45);
  assert.equal(night.entries[0].payout, Math.round(night.entries[0].gross * 0.45));
  assert.ok(night.paid > 0);
  assert.equal(night.save.profile.cash, cashBefore + night.paid);
  assert.equal(readMusic(night.save).ledger.length, 1);

  // A reload is the same save, so the same night is already settled.
  const reloaded = JSON.parse(JSON.stringify(night.save));
  assert.equal(validateSave(reloaded).ok, true, JSON.stringify(validateSave(reloaded).errors));
  const replay = settleReleaseDay(reloaded, { day: 5 });
  assert.equal(replay.paid, 0);
  assert.equal(replay.entries.length, 0);
  assert.equal(replay.save, reloaded);
  assert.equal(readMusic(replay.save).ledger.length, 1);
  assert.equal(readMusic(replay.save).ledger[0].id, `${track.id}:d5`);

  // The ledger survives a round trip and keeps every settlement id.
  const stored = JSON.parse(JSON.stringify(readMusic(replay.save).ledger));
  assert.equal(stored[0].id, `${track.id}:d5`);
  assert.equal(stored[0].gross, night.entries[0].gross);

  // The next night is a new settlement, not a duplicate of the last one.
  const next = settleReleaseDay(reloaded, { day: 6 });
  assert.equal(next.entries.length, 1);
  assert.notEqual(next.entries[0].id, night.entries[0].id);
  assert.equal(readMusic(next.save).ledger.length, 2);
});

test('promotion spends the wallet on one track and only that track gets the push', () => {
  const first = recordSession(baseSave());
  const signed = signFrom(first.save);
  const second = recordSession(signed, { day: 4, optionId: 'northside-session' });
  const [one, two] = readMusic(second.save).tracks;
  let save = releaseTrack(second.save, { trackId: one.id, channel: 'independent', day: 4 }).save;
  save = releaseTrack(save, { trackId: two.id, channel: 'northside', day: 4 }).save;

  const cashBefore = save.profile.cash;
  const followingBefore = readVenueState(save, 'studio-808').following;
  const promoted = promoteTrack(save, { trackId: two.id, day: 5, at: 7000 });
  assert.equal(promoted.ok, true, promoted.reason);
  assert.equal(promoted.save.profile.cash, cashBefore - PROMO_COST);
  assert.equal(readVenueState(promoted.save, 'studio-808').following, followingBefore + PROMO_FOLLOWING);
  assert.equal(readMusic(promoted.save).tracks.find((track) => track.id === one.id).promo, null);
  assert.equal(readMusic(promoted.save).tracks.find((track) => track.id === two.id).promo.spend, PROMO_COST);

  // Compare at the same audience, so the difference is the push and nothing else:
  // the promoted master earns more, and the other master's own maths is unchanged.
  const promotedTwo = readMusic(promoted.save).tracks.find((track) => track.id === two.id);
  const unpromotedTwo = readMusic(save).tracks.find((track) => track.id === two.id);
  const gross = (track) => dailyGross(track, { day: 6, following: followingBefore });
  assert.ok(gross(promotedTwo) > gross(unpromotedTwo));
  assert.equal(promotedTwo.promo.multiplier, 1.35);
  assert.equal(
    dailyGross(readMusic(promoted.save).tracks[0], { day: 6, following: followingBefore }),
    dailyGross(readMusic(save).tracks[0], { day: 6, following: followingBefore }),
    'the other master is the same record either way',
  );

  // The push cannot be bought twice for the same track.
  assert.equal(promoteTrack(promoted.save, { trackId: two.id, day: 6 }).ok, false);
});

test('a legacy deal.royalty field is data, never an entitlement', () => {
  const recorded = recordSession(baseSave());
  const legacy = {
    ...recorded.save,
    world: {
      ...recorded.save.world,
      label: {
        status: 'signed',
        deal: { advance: 750, signedDay: 2, signedAt: 1, royalty: 99 },
        history: [],
      },
    },
  };
  // No terms block, no release: the old field pays nothing on its own.
  assert.equal(readLabelDeal(legacy).terms.royaltyPct, 45);
  assert.equal(settleReleaseDay(legacy, { day: 5 }).paid, 0);
  assert.equal(settleReleaseDay(legacy, { day: 6 }).paid, 0);
  assert.equal(readMusic(legacy).ledger.length, 0);

  // A signed deal with no master at all is just a signed deal.
  const empty = { ...baseSave(), world: { ...baseSave().world, label: legacy.world.label } };
  assert.equal(settleReleaseDay(empty, { day: 9 }).paid, 0);

  // Releasing under the standard terms uses 45, not the legacy 99.
  const track = readMusic(legacy).tracks[0];
  const released = releaseTrack(legacy, { trackId: track.id, channel: 'northside', day: 6 });
  assert.equal(released.ok, true, released.reason);
  assert.equal(released.rate, 45);
  const paid = settleReleaseDay(released.save, { day: 7 });
  assert.equal(paid.entries[0].rate, 45);
  assert.equal(paid.entries[0].payout, Math.round(paid.entries[0].gross * 0.45));
});

test('the Records board reads the portfolio, the push and the settled royalties', () => {
  const first = recordSession(baseSave());
  const signed = signFrom(first.save);
  const second = recordSession(signed, { day: 4, optionId: 'northside-session' });
  let save = releaseTrack(second.save, { trackId: readMusic(second.save).tracks[1].id, channel: 'northside', day: 4 }).save;
  save = settleReleaseDay(save, { day: 5 }).save;
  save = settleReleaseDay(save, { day: 6 }).save;

  const board = recordBoard(save);
  assert.equal(board.totals.masters, 2);
  assert.equal(board.totals.released, 1);
  assert.equal(board.totals.royalties, readMusic(save).tracks[1].revenue.paid);
  assert.equal(board.tracks.length, 2, 'newest master first');

  const [out, held] = board.tracks;
  assert.equal(held.title, 'Late Bus');
  assert.equal(held.status, 'unreleased');
  assert.equal(held.masterLabel, 'You');
  assert.match(held.royaltyLabel, /earns nothing/);

  assert.equal(out.title, 'Room Tone');
  assert.equal(out.gradeLabel, 'Mastered');
  assert.equal(out.masterLabel, 'Northside');
  assert.equal(out.statusLabel, 'Released · Northside');
  assert.equal(out.rate, 45);
  assert.equal(out.promoLabel, '');
  assert.equal(out.days, 2);
  assert.match(out.royaltyLabel, /settled over 2 nights/);
  assert.ok(out.royalties > 0);

  // The push is track-specific and shows up on that row only.
  save = settleReleaseDay(save, { day: 7 }).save;
  const promoted = promoteTrack(save, { trackId: out.id, day: 7 });
  const after = recordBoard(promoted.save);
  assert.match(after.tracks[0].promoLabel, /\$140 · night 7/);
  assert.equal(after.tracks[1].promoLabel, '', 'the unreleased master has no push');
});

test('a record that moves earns a follow-up: better rate, a covered room, once', () => {
  let save = recordSession(baseSave()).save;
  save = signFrom(save);
  save = recordSession(save, { day: 4, optionId: 'northside-session' }).save;
  const track = readMusic(save).tracks[1];
  save = releaseTrack(save, { trackId: track.id, channel: 'northside', day: 4 }).save;

  // One settled night is not a record yet.
  save = settleReleaseDay(save, { day: 5 }).save;
  assert.equal(readLabelDeal(save).followUp, null);
  assert.equal(checkFollowUp(save, { day: 5 }).ok, false);

  // Two nights and the money that came with them earn the second chance.
  save = settleReleaseDay(save, { day: 6 }).save;
  const offered = checkFollowUp(save, { day: 6, at: 8000 });
  assert.equal(offered.ok, true, offered.reason);
  assert.equal(offered.followUp.rate, FOLLOWUP_RATE);
  assert.equal(offered.followUp.coveredSessions, 1);
  assert.equal(offered.followUp.trackId, track.id);
  assert.ok(offered.followUp.basedOn.gross >= 150);
  assert.match(offered.line, /Room Tone/);
  save = offered.save;
  assert.equal(readLabelDeal(save).followUp.status, 'offer');
  // The callback writes the phone note onto the offer save, not the settlement.
  const noted = receiveMessage(offered.save, 'imani-rowe', offered.line, 9000);
  assert.equal(readLabelDeal(noted).followUp.status, 'offer');
  assert.equal(checkFollowUp(save, { day: 7 }).ok, false, 'the offer is written once');

  // The follow-up covers the next room, and the desk quotes the new rate.
  assert.equal(northsideSession(save).source, 'follow-up');
  assert.equal(recordBoard(save).followUp.status, 'offer');
  assert.equal(releaseDesk(save).rate, 55);
  assert.match(labelPrompt(save, { masters: 2 }).label, /55% follow-up/, 'the buzzer names the follow-up rate');
  const covered = bookStudioRoom(save, { optionId: 'northside-session', day: 7, hour: 22 });
  assert.equal(covered.ok, true, covered.reason);
  assert.equal(covered.save.profile.cash, save.profile.cash);
  assert.equal(readLabelDeal(covered.save).followUp.coveredSessions, 0);
  assert.equal(northsideSession(covered.save).available, false);

  // An independent release does not spend the improved Northside rate.
  const third = recordSession(covered.save, { day: 7, book: false });
  const indie = releaseTrack(third.save, { trackId: third.track.id, channel: 'independent', day: 7 });
  assert.equal(indie.rate, 100);
  assert.equal(readLabelDeal(indie.save).followUp.status, 'offer');

  // The Northside release spends it, once, and the standard 45% comes back.
  const followUpRelease = releaseTrack(third.save, { trackId: third.track.id, channel: 'northside', day: 7 });
  assert.equal(followUpRelease.rate, 55);
  assert.equal(readLabelDeal(followUpRelease.save).followUp.status, 'used');
  assert.equal(releaseDesk(followUpRelease.save).rate, 45);
  const cashBefore = followUpRelease.save.profile.cash;
  const night = settleReleaseDay(followUpRelease.save, { day: 8 });
  assert.equal(night.entries.find((entry) => entry.trackId === third.track.id).rate, 55);
  assert.equal(night.save.profile.cash, cashBefore + night.paid);
});

test('the top tier pays 60%, on the next master only, and only once', () => {
  const first = recordSession(baseSave());
  const signed = signFrom(first.save);
  const second = recordSession(signed, { day: 4, optionId: 'northside-session' });
  const [, out] = readMusic(second.save).tracks;
  const released = releaseTrack(second.save, { trackId: out.id, channel: 'northside', day: 4 }).save;
  const withRevenue = (save, revenue) => ({
    ...save,
    world: {
      ...save.world,
      music: {
        ...save.world.music,
        tracks: save.world.music.tracks.map((track) => (track.id === out.id ? { ...track, revenue } : track)),
      },
    },
  });

  // Under $450 the follow-up is the standard 55%.
  const base = checkFollowUp(withRevenue(released, { gross: 449, paid: 200, days: 4 }), { day: 5 });
  assert.equal(base.ok, true);
  assert.equal(base.followUp.rate, 55);

  // At $450 it is the top tier, and the desk quotes it before the release.
  const top = checkFollowUp(withRevenue(released, { gross: 450, paid: 202, days: 4 }), { day: 5 });
  assert.equal(top.ok, true, top.reason);
  assert.equal(top.followUp.rate, 60);
  assert.equal(releaseDesk(top.save).rate, 60);

  // The follow-up room is still covered, and the next release takes 60%.
  const covered = bookStudioRoom(top.save, { optionId: 'northside-session', day: 6, hour: 22 });
  assert.equal(covered.ok, true, covered.reason);
  const third = recordSession(covered.save, { day: 6, book: false });
  assert.equal(releaseDesk(third.save).followUp.rate, 60);
  const atSixty = releaseTrack(third.save, { trackId: third.track.id, channel: 'northside', day: 6 });
  assert.equal(atSixty.rate, 60);
  assert.equal(readLabelDeal(atSixty.save).followUp.status, 'used');
  assert.equal(releaseDesk(atSixty.save).rate, 45, 'the agreement was for one master');

  // The master after that really is a standard 45% release.
  const booked = bookStudioRoom(atSixty.save, { optionId: 'studio-two-hours', day: 7, hour: 22 });
  assert.equal(booked.ok, true, booked.reason);
  const fourth = recordSession(booked.save, { day: 7, book: false });
  const standard = releaseTrack(fourth.save, { trackId: fourth.track.id, channel: 'northside', day: 7 });
  assert.equal(standard.rate, 45);
});

test('the room, the desk and the career still settle as before', () => {
  const start = baseSave();
  const booked = bookStudioRoom(start, { optionId: STUDIO_BOOKING_OPTIONS[1].id, day: 3, hour: 22 });
  assert.equal(booked.ok, true);
  assert.equal(booked.save.profile.cash, start.profile.cash - STUDIO_BOOKING_OPTIONS[1].cost);
  assert.equal(booked.save.world.career.xp, start.world.career.xp + STUDIO_BOOKING_OPTIONS[1].careerXp);
  const table = payVenueActivity('studio-808', readVenueState(booked.save, 'studio-808'), 3, 23);
  assert.ok(table);
  const settled = applyBookedRate(table, { day: 3, hour: 23, take: cleanTake });
  assert.ok(settled.bookedRate.cash > 0);
  assert.equal(settled.state.booking.status, 'played');
  // The slot is closed by the settlement itself, so the persisted room cannot pay twice.
  const replayed = applyBookedRate({ ...table, state: settled.state }, { day: 3, hour: 23, take: cleanTake });
  assert.equal(replayed.bookedRate, undefined);
});
