/**
 * TGG World — the Live Circuit.
 *
 * The booking board already opens rooms; these pin what happens when a booked
 * room is actually played: the promoter's set size and guarantee, one shared
 * scoring engine, a booking closed exactly once, promoter trust and a record
 * that reloads. A weak set withholds the guarantee and closes the booking as
 * missed rather than paying for attendance.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { acceptBooking, bookingBoard, declineBooking, ensureBookings, readBookings } from '../src/world/bookings.js';
import { createCareerSave } from '../src/world/save.js';
import { readVenueState } from '../src/world/venues.js';
import {
  applyCircuitShow,
  circuitBookingFor,
  circuitGig,
  circuitSetlistCheck,
  circuitSummary,
  readLiveCircuit,
} from '../src/world/live-circuit.js';

function master(id, title, percent, audience = 0) {
  return {
    id,
    sessionId: `studio-808:${id}`,
    title,
    beatId: 'boom-bap',
    mixId: 'ride',
    beatLabel: 'Boom bap · 92',
    mixLabel: 'Ride the fader',
    grade: percent >= 78 ? 'A' : 'D',
    gradeLabel: percent >= 78 ? 'Mastered' : 'Salvage',
    percent,
    quality: percent >= 78 ? 3 : 1,
    recordedDay: 2,
    master: 'player',
    status: 'released',
    release: { channel: 'northside', day: 2, hour: 22, rate: 45, ownership: 'label', eligibleFrom: 3 },
    revenue: { gross: 0, paid: 0, days: 0 },
    audience,
    promo: null,
    history: [],
  };
}

function baseSave(profile = {}) {
  const save = createCareerSave({
    profile: {
      id: 'circuit-test',
      name: 'Ade Goode',
      careerId: 'artist',
      careerLabel: 'Artist',
      districtId: 'runway',
      cash: 1000,
      reputation: 12,
      xp: 200,
      energy: 90,
      skills: { voice: 4, writing: 3 },
      ...profile,
    },
  }).save;
  return {
    ...save,
    world: {
      ...save.world,
      day: 4,
      hour: 22,
      venues: {},
      music: {
        tracks: [
          master('master-001', 'Open Late', 100, 319),
          master('master-002', 'Room Tone', 96, 80),
          master('master-003', 'After Hours', 21),
          master('master-004', 'Loading Bay', 30),
        ],
        count: 4,
        ledger: [],
        history: [],
      },
    },
  };
}

function acceptedNeon(options = {}) {
  const refreshed = ensureBookings(baseSave(options.profile), { day: 4, hour: 22 });
  const board = bookingBoard(refreshed.save, { day: 4, hour: 22 });
  const offer = board.groups.find((group) => group.venueId === 'neon-room').offer;
  const accepted = acceptBooking(refreshed.save, { id: offer.id, day: 4, hour: 22 });
  assert.equal(accepted.ok, true);
  return { save: accepted.save, offer, board };
}

function song(id, title, percent, audience) {
  return { id, title, percent, audience };
}

test('a locked-in booking exposes the promoter, guarantee and set terms', () => {
  const { save, offer } = acceptedNeon();
  assert.equal(circuitBookingFor(save, { venueId: 'neon-room', day: 4, hour: 22 }).id, offer.id);
  assert.equal(circuitBookingFor(save, { venueId: 'the-vault', day: 4, hour: 22 }), null);
  assert.equal(circuitGig(save, { venueId: 'the-vault', day: 4, hour: 22 }).ok, false);

  const gig = circuitGig(save, { venueId: 'neon-room', day: 4, hour: 22 });
  assert.equal(gig.ok, true);
  assert.equal(gig.promoter.name, 'Nia Bellamy');
  assert.equal(gig.guarantee, 180);
  assert.equal(gig.minSongs, 2);
  assert.equal(gig.threshold, 38);
  assert.match(gig.conditions, /released songs/i);

  // The offer itself now carries the promoter's contract for the phone.
  assert.equal(offer.promoterName, 'Nia Bellamy');
  assert.equal(offer.guarantee, 180);
  assert.equal(offer.minSongs, 2);
});

test('the setlist honours released masters and the promoter minimum', () => {
  const { save } = acceptedNeon();
  assert.equal(circuitSetlistCheck(save, { venueId: 'neon-room', trackIds: ['master-001'] }).ok, false, 'one song is short');
  assert.equal(circuitSetlistCheck(save, { venueId: 'neon-room', trackIds: ['master-001', 'master-005'] }).ok, false);
  assert.equal(circuitSetlistCheck(save, { venueId: 'neon-room', trackIds: ['master-001', 'master-003'] }).ok, true);
  assert.equal(
    circuitSetlistCheck(save, { venueId: 'neon-room', trackIds: ['master-001', 'master-002', 'master-003', 'master-004'] }).ok,
    false,
    'the circuit caps at three songs',
  );
});

test('a played booking pays the guarantee once, closes the offer and survives reload', () => {
  const { save, offer } = acceptedNeon();
  const before = save.profile.cash;
  const show = {
    songs: [song('master-001', 'Open Late', 100, 319), song('master-002', 'Room Tone', 96, 80)],
    energy: 80,
    accuracy: 0.9,
  };
  const settled = applyCircuitShow(save, { venueId: 'neon-room', bookingId: offer.id, show, at: 5000 });
  assert.ok(settled);
  const result = settled.result;
  assert.equal(result.success, true);
  assert.ok(result.score >= 70, `score ${result.score}`);
  assert.equal(result.guarantee, 180);
  assert.equal(result.cash, 180 + Math.round(result.score * 2));
  assert.equal(settled.save.profile.cash, before + result.cash, 'the guarantee is paid exactly once');
  assert.equal(result.followers, offer.following);
  assert.equal(readVenueState(settled.save, 'neon-room').following, offer.following);
  assert.equal(readBookings(settled.save).offers.find((entry) => entry.id === offer.id).status, 'completed');
  assert.equal(readLiveCircuit(settled.save).promoters['neon-room'].shows, 1);
  assert.equal(readLiveCircuit(settled.save).promoters['neon-room'].trust, 1);
  assert.equal(settled.save.world.performances, undefined, 'the circuit keeps its own history, not The Crown record');

  // The same booking cannot settle twice, before or after a reload.
  assert.equal(applyCircuitShow(settled.save, { venueId: 'neon-room', bookingId: offer.id, show, at: 5001 }), null);
  const reloaded = JSON.parse(JSON.stringify(settled.save));
  assert.equal(reloaded.world.liveCircuit.history.length, 1);
  assert.equal(reloaded.world.liveCircuit.history[0].bookingId, offer.id);
  assert.equal(
    circuitSummary(reloaded).venues.find((room) => room.venueId === 'neon-room').shows,
    1,
  );
});

test('a booked set that runs past midnight still settles to its own night', () => {
  const { save, offer } = acceptedNeon();
  // 02:00 is already the next city day; the board and the offer belong to
  // night 4, so settlement must not subtract a second day from the clock.
  const afterMidnight = { ...save, world: { ...save.world, day: 5, hour: 2 } };
  assert.equal(readBookings(afterMidnight).day, 4);
  assert.equal(circuitBookingFor(afterMidnight, { venueId: 'neon-room', day: 5, hour: 2 }).id, offer.id);

  const before = afterMidnight.profile.cash;
  const show = {
    songs: [song('master-001', 'Open Late', 100, 319), song('master-002', 'Room Tone', 96, 80)],
    energy: 78,
    accuracy: 0.92,
  };
  const settled = applyCircuitShow(afterMidnight, {
    venueId: 'neon-room',
    bookingId: offer.id,
    show,
    at: 5500,
  });
  assert.ok(settled, 'a 2am set still closes its booking');
  assert.equal(settled.result.day, 4, 'the record keeps the night that was booked');
  assert.equal(settled.result.success, true);
  assert.equal(settled.save.profile.cash, before + settled.result.cash, 'the guarantee is paid once after midnight too');
  assert.equal(readBookings(settled.save).offers.find((entry) => entry.id === offer.id).status, 'completed');
  assert.equal(readLiveCircuit(settled.save).history.length, 1);
  assert.equal(readLiveCircuit(settled.save).promoters['neon-room'].shows, 1);

  // Still exactly one settlement when the same night is attempted again.
  assert.equal(applyCircuitShow(settled.save, { venueId: 'neon-room', bookingId: offer.id, show, at: 5501 }), null);
});

test('a set that misses the room withholds the guarantee and costs confidence', () => {
  const { save, offer } = acceptedNeon();
  const before = save.profile.cash;
  const show = {
    songs: [song('master-003', 'After Hours', 21), song('master-004', 'Loading Bay', 30)],
    energy: 40,
    accuracy: 0.15,
  };
  const settled = applyCircuitShow(save, { venueId: 'neon-room', bookingId: offer.id, show, at: 6000 });
  assert.ok(settled);
  const result = settled.result;
  assert.equal(result.success, false);
  assert.ok(result.score < result.threshold, `${result.score} vs ${result.threshold}`);
  assert.equal(result.cash, 0);
  assert.equal(settled.save.profile.cash, before);
  assert.equal(readBookings(settled.save).offers.find((entry) => entry.id === offer.id).status, 'failed');
  const standing = readLiveCircuit(settled.save).promoters['neon-room'];
  assert.equal(standing.shows, 0);
  assert.equal(standing.misses, 1);
  assert.equal(standing.trust, 0);
  assert.equal(settled.save.world.liveCircuit.history[0].success, false);
});

test('declining a booking costs nothing and leaves the room unbooked', () => {
  const refreshed = ensureBookings(baseSave(), { day: 4, hour: 22 });
  const offer = bookingBoard(refreshed.save, { day: 4, hour: 22 }).groups.find((group) => group.venueId === 'neon-room').offer;
  const declined = declineBooking(refreshed.save, { id: offer.id, day: 4, hour: 22 });
  assert.ok(declined);
  const cash = declined.save?.profile?.cash ?? refreshed.save.profile.cash;
  assert.equal(cash, refreshed.save.profile.cash);
  assert.equal(circuitBookingFor(declined.save, { venueId: 'neon-room', day: 4, hour: 22 }), null);
  assert.equal(
    readBookings(declined.save).offers.find((entry) => entry.id === offer.id).status,
    'declined',
  );
});

test('promoter confidence raises the next guarantee', () => {
  const { save } = acceptedNeon();
  const withTrust = {
    ...save,
    world: {
      ...save.world,
      liveCircuit: { promoters: { 'neon-room': { shows: 3, misses: 0, trust: 3, lastDay: 3, lastQuality: 72 } }, history: [] },
    },
  };
  assert.equal(circuitGig(withTrust, { venueId: 'neon-room', day: 4, hour: 22 }).guarantee, 240);
  assert.equal(readLiveCircuit(withTrust).promoters['neon-room'].shows, 3);
});
