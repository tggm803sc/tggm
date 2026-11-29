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
  bookStudioRoom,
  clearStudioBooking,
  readStudioBooking,
  studioBookingDesk,
  studioBookingPrompt,
} from '../src/world/studio-booking.js';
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
