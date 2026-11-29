/**
 * Studio 808 — the booking desk.
 *
 * The desk is a pure layer over the save: it charges the existing wallet, pays
 * the existing career ladder and records the slot in the venue block the save
 * already had. These tests pin the three refusals (hours, price, one a night)
 * and the one thing paying buys: the day's session lock is lifted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STUDIO_BOOKING_OPTIONS,
  applyBookedRate,
  bookStudioRoom,
  clearStudioBooking,
  readStudioBooking,
  studioBookingCard,
  studioBookingDesk,
  studioBookingPrompt,
} from '../src/world/studio-booking.js';
import { bookingBoard } from '../src/world/bookings.js';
import { scoreTake } from '../src/world/studio-recording.js';
import { createCareerSave, validateSave } from '../src/world/save.js';
import { readVenueState } from '../src/world/venues.js';

function baseSave({ cash = 1000, careerXp = 0 } = {}) {
  const save = createCareerSave({
    profile: {
      id: 'studio-booking-test',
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
    world: {
      ...save.world,
      day: 3,
      hour: 22,
      career: { ...save.world.career, careerId: 'producer', xp: careerXp },
    },
  };
}

test('the desk stands outside Studio 808 and prices a room in the open hours', () => {
  const desk = studioBookingDesk();
  assert.equal(desk.label, 'Studio 808 booking desk');
  assert.ok(desk.radius > 0);

  const open = studioBookingPrompt(baseSave(), { day: 3, hour: 22 });
  assert.equal(open.action, 'book');
  assert.match(open.label, /Press E to book Studio 808/);
  assert.match(open.label, /\$180/);

  const closed = studioBookingPrompt(baseSave(), { day: 3, hour: 12 });
  assert.equal(closed.action, 'closed');
  assert.match(closed.label, /closed/);

  const broke = studioBookingPrompt(baseSave({ cash: 40 }), { day: 3, hour: 22 });
  assert.equal(broke.action, 'short');
  assert.match(broke.label, /you have \$40/);
});

test('booking a room charges the wallet, pays both XP ladders and records the slot', () => {
  const save = baseSave();
  const before = readVenueState(save, 'studio-808');
  assert.equal(before.lastActivityDay ?? null, null);

  const booked = bookStudioRoom(save, { optionId: 'studio-two-hours', day: 3, hour: 22, at: 9000 });
  assert.equal(booked.ok, true, booked.reason);
  assert.equal(booked.booking.hours, 2);
  assert.equal(booked.booking.cost, 180);
  assert.equal(booked.cash, -180);

  const next = booked.save;
  assert.equal(next.profile.cash, save.profile.cash - 180);
  assert.equal(next.profile.xp, save.profile.xp + STUDIO_BOOKING_OPTIONS[0].xp);
  assert.equal(next.world.career.xp, save.world.career.xp + STUDIO_BOOKING_OPTIONS[0].careerXp);
  assert.equal(validateSave(next).ok, true, JSON.stringify(validateSave(next).errors));

  const state = readVenueState(next, 'studio-808');
  assert.equal(state.appointments, 1);
  assert.equal(state.booking.optionId, 'studio-two-hours');
  assert.equal(state.booking.day, 3);
  // Paying for the room is what lets the console run again today.
  assert.equal(state.lastActivityDay, null);

  const sheet = readStudioBooking(next, { day: 3, hour: 23 });
  assert.equal(sheet.bookedToday, true);
  assert.equal(sheet.appointments, 1);
  assert.equal(studioBookingPrompt(next, { day: 3, hour: 23 }).action, 'booked');
});

test('one room a night, and the desk says why it refused', () => {
  const save = baseSave();
  const first = bookStudioRoom(save, { optionId: 'studio-two-hours', day: 3, hour: 22 });
  const twice = bookStudioRoom(first.save, { optionId: 'studio-night', day: 3, hour: 23 });
  assert.equal(twice.ok, false);
  assert.match(twice.reason, /already booked/);

  // The next night sells again, and the longer rate is the one on the sheet.
  const nextNight = bookStudioRoom(first.save, { optionId: 'studio-night', day: 4, hour: 21 });
  assert.equal(nextNight.ok, true, nextNight.reason);
  assert.equal(nextNight.booking.hours, 6);
  assert.equal(readVenueState(nextNight.save, 'studio-808').appointments, 2);
});

test('the desk refuses a closed door, an empty wallet and a rate it does not sell', () => {
  const closed = bookStudioRoom(baseSave(), { optionId: 'studio-two-hours', day: 3, hour: 12 });
  assert.equal(closed.ok, false);
  assert.match(closed.reason, /closed/);

  const broke = bookStudioRoom(baseSave({ cash: 100 }), { optionId: 'studio-two-hours', day: 3, hour: 22 });
  assert.equal(broke.ok, false);
  assert.match(broke.reason, /\$180/);

  const unknown = bookStudioRoom(baseSave(), { optionId: 'studio-free', day: 3, hour: 22 });
  assert.equal(unknown.ok, false);
  assert.match(unknown.reason, /not on the sheet/);
});

test('clearing the slot returns the room to the desk', () => {
  const booked = bookStudioRoom(baseSave(), { optionId: 'studio-two-hours', day: 3, hour: 22 });
  const cleared = clearStudioBooking(booked.save, { at: 12000 });
  assert.equal(readStudioBooking(cleared, { day: 3 }).bookedToday, false);
  assert.equal(readVenueState(cleared, 'studio-808').lastOutcome.action, 'booking-cleared');
  assert.equal(studioBookingPrompt(cleared, { day: 3, hour: 22 }).action, 'book');
});

test('a take pays the booked rate once and closes the slot', () => {
  const booked = bookStudioRoom(baseSave(), { optionId: 'studio-two-hours', day: 3, hour: 22, at: 9000 });
  const take = scoreTake({ beatId: 'boom-bap', mixId: 'ride', hits: Array.from({ length: 12 }, () => ({ delta: 4 })) });
  const table = { state: readVenueState(booked.save, 'studio-808'), cash: 140, reputation: 3, xp: 90, line: 'One take.' };

  const clean = applyBookedRate(table, { day: 3, hour: 23, take });
  assert.equal(clean.cash, 140 + Math.round(STUDIO_BOOKING_OPTIONS[0].bonus.cash * take.payMultiplier));
  assert.equal(clean.reputation, 3 + Math.max(1, Math.round(STUDIO_BOOKING_OPTIONS[0].bonus.reputation * take.payMultiplier)));
  assert.equal(clean.xp, 90 + Math.round(STUDIO_BOOKING_OPTIONS[0].bonus.xp * take.payMultiplier));
  assert.equal(clean.state.booking.status, 'played');
  assert.equal(clean.state.sessions, 1);
  assert.equal(clean.bookedRate.quality, 3);
  assert.equal(clean.bookedRate.qualityLabel, 'Mastered');
  assert.match(clean.line, /pays \$[0-9]+ on the take/);

  // The slot is closed: a second cut the same night pays the plain table.
  const again = applyBookedRate({ ...table, state: clean.state }, { day: 3, hour: 23, take });
  assert.equal(again.bookedRate, undefined);
  assert.equal(again.cash, 140);
});

test('settling a booked room without a take pays no booked rate', () => {
  // The old dialogue-scored path is gone: the rate is earned by the lane, and a
  // session that never cut one settles at the venue table alone.
  const night = bookStudioRoom(baseSave(), { optionId: 'studio-night', day: 3, hour: 23 });
  const table = { state: readVenueState(night.save, 'studio-808'), cash: 140, reputation: 6, xp: 90, line: '' };
  const bare = applyBookedRate(table, { day: 3, hour: 23 });
  assert.equal(bare.bookedRate, undefined);
  assert.equal(bare.cash, 140);
  assert.equal(bare.state.booking.status, 'booked');
  // Even the old `choiceId` argument cannot resurrect it.
  const legacyArg = applyBookedRate(table, { day: 3, hour: 23, choiceId: 'voice' });
  assert.equal(legacyArg.bookedRate, undefined);
  assert.equal(legacyArg.cash, 140);
});

test('the desk and the phone board tell one booking story', () => {
  const save = baseSave();
  assert.equal(studioBookingCard(save, { day: 3, hour: 22 }), null);

  const booked = bookStudioRoom(save, { optionId: 'studio-two-hours', day: 3, hour: 22 });
  const card = studioBookingCard(booked.save, { day: 3, hour: 22 });
  assert.equal(card.status, 'booked');
  assert.match(card.title, /Two hours/);
  assert.match(card.payoutLabel, /\+\$150/);
  const board = bookingBoard(booked.save, { day: 3, hour: 22 });
  assert.equal(board.studio.status, 'booked');
  assert.equal(board.studio.detail, card.detail);

  const playedState = applyBookedRate(
    { state: readVenueState(booked.save, 'studio-808'), cash: 0, reputation: 0, xp: 0, line: '' },
    {
      day: 3,
      hour: 23,
      take: scoreTake({ beatId: 'boom-bap', mixId: 'ride', hits: Array.from({ length: 12 }, () => ({ delta: 2 })) }),
    },
  ).state;
  const playedSave = {
    ...booked.save,
    world: { ...booked.save.world, venues: { ...booked.save.world.venues, 'studio-808': playedState } },
  };
  assert.equal(studioBookingCard(playedSave, { day: 3, hour: 23 }).status, 'played');
  assert.equal(bookingBoard(playedSave, { day: 3, hour: 23 }).studio.statusLabel, 'Recorded');
  assert.equal(studioBookingPrompt(playedSave, { day: 3, hour: 23 }).action, 'played');
  // The next night the desk sells again; nothing about tonight leaks forward.
  assert.equal(bookingBoard(playedSave, { day: 4, hour: 22 }).studio, null);
  assert.equal(studioBookingPrompt(playedSave, { day: 4, hour: 22 }).action, 'book');
});

test('a booking written before the lifecycle is read as booked and settles once', () => {
  // Day-one saves keep a booking record with no `status`. It must still hold the
  // room, still read as booked on the desk and still settle exactly once.
  const base = baseSave();
  const state = readVenueState(base, 'studio-808');
  const legacy = {
    ...base,
    world: {
      ...base.world,
      venues: {
        ...base.world.venues,
        'studio-808': {
          ...state,
          appointments: 1,
          lastActivityDay: null,
          booking: { optionId: 'studio-two-hours', label: 'Two hours · $180', hours: 2, cost: 180, day: 3, hour: 21 },
        },
      },
    },
  };
  const read = readStudioBooking(legacy, { day: 3, hour: 22 });
  assert.equal(read.bookedToday, true);
  assert.equal(read.played, false);
  assert.equal(studioBookingPrompt(legacy, { day: 3, hour: 22 }).action, 'booked');

  const legacyTake = scoreTake({ beatId: 'boom-bap', mixId: 'ride', hits: Array.from({ length: 12 }, () => ({ delta: 3 })) });
  const table = { state: readVenueState(legacy, 'studio-808'), cash: 340, reputation: 6, xp: 90, line: '' };
  const settled = applyBookedRate(table, { day: 3, hour: 23, take: legacyTake });
  assert.equal(settled.state.booking.status, 'played');
  assert.equal(settled.bookedRate.cash, Math.round(STUDIO_BOOKING_OPTIONS[0].bonus.cash * legacyTake.payMultiplier));

  const again = applyBookedRate({ ...table, state: settled.state }, { day: 3, hour: 23, take: legacyTake });
  assert.equal(again.bookedRate, undefined);
  assert.equal(again.cash, 340);
});

test('a scored take sets the booked rate through the same settlement', () => {
  const booked = bookStudioRoom(baseSave(), { optionId: 'studio-two-hours', day: 3, hour: 22 });
  const take = scoreTake({ beatId: 'boom-bap', mixId: 'ride', hits: Array.from({ length: 12 }, () => ({ delta: 4 })) });
  const paid = applyBookedRate(
    { state: readVenueState(booked.save, 'studio-808'), cash: 340, reputation: 6, xp: 90, line: '' },
    { day: 3, hour: 23, take },
  );
  assert.equal(paid.bookedRate.cash, Math.round(STUDIO_BOOKING_OPTIONS[0].bonus.cash * take.payMultiplier));
  assert.equal(paid.bookedRate.qualityLabel, 'Mastered');
  assert.equal(paid.state.booking.record.take.grade, 'S');
  assert.equal(paid.state.booking.record.take.percent, 100);
  // A room that never cut a take earns nothing extra — the dead dialogue path
  // must not quietly pay a booked rate.
  const fallback = applyBookedRate(
    { state: readVenueState(bookStudioRoom(baseSave(), { optionId: 'studio-two-hours', day: 3, hour: 22 }).save, 'studio-808'), cash: 340, reputation: 6, xp: 90, line: '' },
    { day: 3, hour: 23, choiceId: 'voice' },
  );
  assert.equal(fallback.bookedRate, undefined);
  assert.equal(fallback.cash, 340);
});
