/**
 * TGG World — district scenes and support slots.
 *
 * A room's scene is built from nights actually played, and the support bill is
 * only opened by that progress. These pin the parts that make the loop a loop:
 * the fit bonus is bounded and room-specific, a weak night is recoverable,
 * an offer is earned, a support set must carry the current release, and a
 * support night settles exactly once against the night it was scheduled for —
 * including a set that runs past midnight.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { acceptBooking, bookingBoard, ensureBookings } from '../src/world/bookings.js';
import { createCareerSave } from '../src/world/save.js';
import { applyVenueAction, readVenueState } from '../src/world/venues.js';
import { payVenueActivity, planVenueActivity } from '../src/world/venue-activity-run.js';
import { crownSetlistOptions } from '../src/world/crown-show.js';
import {
  acceptedSupportFor,
  acceptSupportOffer,
  declineSupportOffer,
  ensureSupportOffers,
  readSupportSlots,
} from '../src/world/support-slots.js';
import { applySceneNight, crownScene, readScene, sceneFit, sceneSummary } from '../src/world/scenes.js';
import { applyCircuitShow, circuitBookingFor, circuitGig, circuitSetlistCheck, circuitSummary, readLiveCircuit } from '../src/world/live-circuit.js';
import { promoterStandings } from '../src/world/live-circuit-state.js';

function master(id, title, percent, audience = 0, releaseDay = 2) {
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
    release: { channel: 'northside', day: releaseDay, hour: 22, rate: 45, ownership: 'label', eligibleFrom: releaseDay + 1 },
    revenue: { gross: 0, paid: 0, days: 0 },
    audience,
    promo: null,
    history: [],
  };
}

function baseSave(world = {}) {
  const save = createCareerSave({
    profile: {
      id: 'scene-test',
      name: 'Ade Goode',
      careerId: 'artist',
      careerLabel: 'Artist',
      districtId: 'runway',
      cash: 1000,
      reputation: 12,
      xp: 200,
      energy: 90,
      skills: { voice: 4, writing: 3 },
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
          master('master-001', 'Open Late', 100, 319, 3),
          master('master-002', 'Room Tone', 96, 80, 2),
          master('master-003', 'After Hours', 21, 0, 1),
          master('master-004', 'Loading Bay', 30, 0, 1),
        ],
        count: 4,
        ledger: [],
        history: [],
      },
      ...world,
    },
  };
}

/** A save whose Neon Room scene has already been held long enough to open a bill. */
function progressedSave(world = {}) {
  return baseSave({
    scenes: {
      'neon-room': {
        venueId: 'neon-room',
        reputation: 30,
        recognition: 2,
        nights: 4,
        streak: 2,
        best: 68,
        lastNight: 3,
        lastScore: 68,
        lastSuccess: true,
        lastMomentum: 72,
        history: [],
      },
      'the-vault': {
        venueId: 'the-vault',
        reputation: 30,
        recognition: 2,
        nights: 3,
        streak: 1,
        best: 55,
        lastNight: 2,
        lastScore: 55,
        lastSuccess: true,
        lastMomentum: 60,
        history: [],
      },
    },
    liveCircuit: {
      promoters: {
        'neon-room': { shows: 4, misses: 0, trust: 2, lastDay: 3, lastQuality: 68 },
        'the-vault': { shows: 2, misses: 0, trust: 2, lastDay: 2, lastQuality: 55 },
      },
      history: [],
    },
    ...world,
  });
}

function acceptedNeonArtists(save) {
  const offers = ensureSupportOffers(save, { day: 4, hour: 22, standing: promoterStandings(save) });
  const neon = offers.offers.find((offer) => offer.venueId === 'neon-room');
  assert.ok(neon, 'the Neon Room bill is open');
  const accepted = acceptSupportOffer(offers.save, {
    id: neon.id,
    day: 4,
    hour: 22,
    standing: promoterStandings(offers.save),
  });
  assert.equal(accepted.ok, true, accepted.reason);
  return { save: accepted.save, offer: accepted.offer };
}

function strongShow() {
  return {
    songs: [
      { id: 'master-001', title: 'Open Late', percent: 100, audience: 319 },
      { id: 'master-002', title: 'Room Tone', percent: 96, audience: 80 },
    ],
    energy: 80,
    accuracy: 0.92,
  };
}

test('scene fit is room-specific and bounded', () => {
  const save = baseSave();
  const fresh = [{ id: 'master-001', title: 'Open Late', percent: 96, audience: 8 }];
  const neon = sceneFit(save, 'neon-room', { songs: fresh, energy: 90, accuracy: 0.9, quality: 80 });
  const vault = sceneFit(save, 'the-vault', { songs: fresh, energy: 60, accuracy: 0.5, quality: 55 });
  assert.ok(neon.fit > vault.fit, `neon ${neon.fit} vs vault ${vault.fit}`);
  assert.ok(neon.bonus >= 0 && neon.bonus <= 4);
  assert.ok(vault.bonus >= -3 && vault.bonus <= 2);
  assert.equal(neon.prefers, 'energy');
  assert.equal(vault.prefers, 'consistency');

  const tight = [
    { id: 'master-001', title: 'Open Late', percent: 92, audience: 300 },
    { id: 'master-002', title: 'Room Tone', percent: 90, audience: 280 },
  ];
  const vaultTight = sceneFit(save, 'the-vault', { songs: tight, energy: 70, accuracy: 0.95, quality: 80 });
  assert.ok(vaultTight.fit > 55, `a consistent set reads to the Vault (${vaultTight.fit})`);
});

test('a weak night dents the scene without erasing it, and the Crown scene is derived', () => {
  const save = baseSave();
  const good = applySceneNight(save, {
    venueId: 'neon-room',
    night: 3,
    quality: 78,
    threshold: 42,
    success: true,
    momentum: 82,
    setlist: [{ title: 'Open Late' }],
    at: 100,
  });
  const sceneAfterGood = readScene(good, 'neon-room');
  assert.equal(sceneAfterGood.nights, 1);
  assert.ok(sceneAfterGood.reputation > 0);
  assert.equal(sceneAfterGood.recognition, 1, 'a strong night builds recognition');

  const weak = applySceneNight(good, {
    venueId: 'neon-room',
    night: 4,
    quality: 20,
    threshold: 42,
    success: false,
    momentum: 30,
    setlist: [{ title: 'After Hours' }],
    at: 200,
  });
  const sceneAfterWeak = readScene(weak, 'neon-room');
  assert.ok(sceneAfterWeak.reputation < sceneAfterGood.reputation);
  assert.ok(sceneAfterWeak.reputation > 0, 'one bad night does not erase the scene');
  assert.equal(sceneAfterWeak.recognition, sceneAfterGood.recognition);
  assert.equal(sceneAfterWeak.streak, 0);
  assert.equal(readScene(weak, 'neon-room').history.length, 2);

  const withRecords = baseSave({
    performances: {
      count: 2,
      records: [
        { day: 2, score: 82, crowd: { momentum: 70 }, setlist: [{ title: 'Open Late' }] },
        { day: 3, score: 90, crowd: { momentum: 88 }, setlist: [{ title: 'Room Tone' }] },
      ],
    },
  });
  const crown = crownScene(withRecords);
  assert.equal(crown.nights, 2);
  assert.ok(crown.reputation > 0);
  assert.equal(applySceneNight(withRecords, { venueId: 'the-crown', night: 4, quality: 50, success: true }), withRecords);
});

test('support offers stay closed until the scene has earned them', () => {
  const fresh = ensureSupportOffers(baseSave(), { day: 4, hour: 22, standing: {} });
  assert.equal(fresh.changed, true);
  assert.equal(fresh.offers.length, 0, 'no headliner asks a room with no history');
  const summary = circuitSummary(fresh.save);
  assert.equal(summary.support.offers.length, 0);
  assert.ok(summary.support.gates.length > 0);
  assert.equal(summary.scenes.length, 4);

  const progressed = progressedSave();
  const offers = ensureSupportOffers(progressed, { day: 4, hour: 22, standing: promoterStandings(progressed) });
  assert.equal(offers.offers.length, 2, 'one bill per eligible room');
  const neon = offers.offers.find((offer) => offer.venueId === 'neon-room');
  assert.equal(neon.artistId, 'kite-season');
  assert.equal(neon.newestRequired, true);
  assert.equal(neon.guarantee, 240 + 2 * 15);
  assert.match(neon.requirementsLine, /scene reputation/i);
  assert.equal(neon.night, 4);

  // A room that already knows the name asks for a shared bill, not the same slot again.
  const known = {
    ...progressed,
    world: {
      ...progressed.world,
      scenes: {
        ...progressed.world.scenes,
        'neon-room': { ...progressed.world.scenes['neon-room'], recognition: 4 },
      },
    },
  };
  const shared = ensureSupportOffers(known, { day: 5, hour: 22, standing: promoterStandings(known) });
  const sharedNeon = shared.offers.find((offer) => offer.venueId === 'neon-room');
  assert.equal(sharedNeon.title, 'Shared bill · Kite Season');
  assert.equal(sharedNeon.guarantee, Math.round(240 * 1.3) + 2 * 15);

  const declined = declineSupportOffer(offers.save, { id: neon.id, day: 4, hour: 22 });
  assert.equal(declined.ok, true);
  assert.equal(declined.save.profile.cash, offers.save.profile.cash, 'passing costs nothing');
  assert.equal(readSupportSlots(declined.save).offers.find((offer) => offer.id === neon.id).status, 'declined');
});

test('the support set must carry the newest release, and only one bill a night', () => {
  const { save, offer } = acceptedNeonArtists(progressedSave());
  assert.equal(acceptedSupportFor(save, { venueId: 'neon-room', day: 4, hour: 22 }).id, offer.id);
  assert.equal(circuitBookingFor(save, { venueId: 'neon-room', day: 4, hour: 22 }).support, true);

  const oldSet = circuitSetlistCheck(save, { venueId: 'neon-room', trackIds: ['master-003', 'master-004'] });
  assert.equal(oldSet.ok, false);
  assert.match(oldSet.reason, /newest release/i);
  const realSet = circuitSetlistCheck(save, { venueId: 'neon-room', trackIds: ['master-001', 'master-002'] });
  assert.equal(realSet.ok, true);

  const gig = circuitGig(save, { venueId: 'neon-room', day: 4, hour: 22 });
  assert.equal(gig.ok, true);
  assert.equal(gig.headliner, 'Kite Season');
  assert.equal(gig.support.artistId, 'kite-season');
  assert.equal(gig.threshold, 43);

  // A room already booked on the board cannot also take a support slot.
  const refreshed = ensureBookings(progressedSave(), { day: 4, hour: 22 });
  const bookingOffer = bookingBoard(refreshed.save, { day: 4, hour: 22 }).groups.find(
    (group) => group.venueId === 'neon-room',
  ).offer;
  const booked = acceptBooking(refreshed.save, { id: bookingOffer.id, day: 4, hour: 22 });
  const withBill = ensureSupportOffers(booked.save, { day: 4, hour: 22, standing: promoterStandings(booked.save) });
  const blocked = acceptSupportOffer(withBill.save, {
    id: withBill.offers.find((entry) => entry.venueId === 'neon-room').id,
    day: 4,
    hour: 22,
    standing: promoterStandings(withBill.save),
  });
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason, /already have a room/i);
});

test('a support night pays once, closes the slot, raises trust and moves the scene', () => {
  const { save, offer } = acceptedNeonArtists(progressedSave());
  assert.ok(save);
  const before = {
    cash: save.profile.cash,
    following: readVenueState(save, 'neon-room').following || 0,
    reputation: readScene(save, 'neon-room').reputation,
  };
  const settled = applyCircuitShow(save, { venueId: 'neon-room', bookingId: offer.id, show: strongShow(), at: 7000 });
  assert.ok(settled, 'the support set settles');
  const result = settled.result;
  assert.equal(result.support, true);
  assert.equal(result.headliner, 'Kite Season');
  assert.equal(result.success, true);
  assert.equal(result.guarantee, offer.guarantee);
  assert.equal(result.cash, offer.guarantee + Math.round(result.score * 1.5));
  assert.equal(settled.save.profile.cash, before.cash + result.cash, 'the guarantee is paid once');
  assert.equal(result.followers, offer.following);
  assert.equal(readVenueState(settled.save, 'neon-room').following, before.following + offer.following);

  const slot = readSupportSlots(settled.save).offers.find((entry) => entry.id === offer.id);
  assert.equal(slot.status, 'completed');
  assert.equal(slot.result.cash, result.cash);
  assert.equal(readLiveCircuit(settled.save).promoters['neon-room'].shows, 5);
  assert.equal(readLiveCircuit(settled.save).promoters['neon-room'].trust, 3);
  assert.equal(readLiveCircuit(settled.save).history.length, 1);
  const scene = readScene(settled.save, 'neon-room');
  assert.ok(scene.reputation > before.reputation);
  assert.equal(scene.recognition, 3);
  assert.ok(result.scene.bonus >= -3 && result.scene.bonus <= 4);
  assert.equal(sceneSummary(settled.save).find((entry) => entry.venueId === 'neon-room').nights, 5);

  assert.equal(
    applyCircuitShow(settled.save, { venueId: 'neon-room', bookingId: offer.id, show: strongShow(), at: 7001 }),
    null,
    'a support slot never pays twice',
  );
});

test('a support night that misses withholds the guarantee and leaves the door open', () => {
  const { save, offer } = acceptedNeonArtists(progressedSave());
  const cash = save.profile.cash;
  const weak = {
    songs: [
      { id: 'master-003', title: 'After Hours', percent: 21, audience: 0 },
      { id: 'master-004', title: 'Loading Bay', percent: 30, audience: 0 },
    ],
    energy: 40,
    accuracy: 0.15,
  };
  const settled = applyCircuitShow(save, { venueId: 'neon-room', bookingId: offer.id, show: weak, at: 7100 });
  assert.ok(settled);
  assert.equal(settled.result.success, false);
  assert.equal(settled.result.cash, 0);
  assert.equal(settled.save.profile.cash, cash);
  assert.equal(readSupportSlots(settled.save).offers.find((entry) => entry.id === offer.id).status, 'failed');
  assert.equal(readLiveCircuit(settled.save).promoters['neon-room'].trust, 1);
  assert.equal(readLiveCircuit(settled.save).promoters['neon-room'].misses, 1);

  // The next night can still open a slot: a miss is a setback, not a lockout.
  const next = ensureSupportOffers(settled.save, { day: 5, hour: 22, standing: promoterStandings(settled.save) });
  assert.ok(next.offers.some((entry) => entry.venueId === 'neon-room'));
});

test('a support set that runs past midnight settles against its scheduled night', () => {
  const { save, offer } = acceptedNeonArtists(progressedSave());
  const afterMidnight = { ...save, world: { ...save.world, day: 5, hour: 2 } };
  const before = afterMidnight.profile.cash;
  assert.equal(acceptedSupportFor(afterMidnight, { venueId: 'neon-room', day: 5, hour: 2 }).id, offer.id);
  assert.equal(circuitGig(afterMidnight, { venueId: 'neon-room', day: 5, hour: 2 }).headliner, 'Kite Season');

  const settled = applyCircuitShow(afterMidnight, { venueId: 'neon-room', bookingId: offer.id, show: strongShow(), at: 7200 });
  assert.ok(settled, 'a 2am support set still closes its slot');
  assert.equal(settled.result.day, 4, 'the record keeps the scheduled night');
  assert.equal(settled.save.profile.cash, before + settled.result.cash);
  const slot = readSupportSlots(settled.save).offers.find((entry) => entry.id === offer.id);
  assert.equal(slot.status, 'completed');
  assert.equal(readSupportSlots(settled.save).history.filter((entry) => entry.id === offer.id).length, 1);
  assert.equal(readLiveCircuit(settled.save).history.filter((entry) => entry.bookingId === offer.id).length, 1);
  assert.equal(readLiveCircuit(settled.save).promoters['neon-room'].trust, 3);
  assert.equal(
    applyCircuitShow(settled.save, { venueId: 'neon-room', bookingId: offer.id, show: strongShow(), at: 7201 }),
    null,
    'no duplicate payment after midnight',
  );
});

test('the board does not re-normalise a resolved night at 02:00', () => {
  const refreshed = ensureBookings(baseSave(), { day: 4, hour: 22 });
  const offer = bookingBoard(refreshed.save, { day: 4, hour: 22 }).groups.find(
    (group) => group.venueId === 'neon-room',
  ).offer;
  const accepted = acceptBooking(refreshed.save, { id: offer.id, day: 4, hour: 22 });
  const afterMidnight = { ...accepted.save, world: { ...accepted.save.world, day: 5, hour: 2 } };

  const sync = ensureBookings(afterMidnight, { day: 5, hour: 2 });
  assert.equal(sync.board.day, 4, 'the board still belongs to night 4');
  assert.equal(sync.board.groups.find((group) => group.venueId === 'neon-room').offer.id, offer.id);
  assert.equal(bookingBoard(afterMidnight, { night: 4, hour: 2 }).day, 4);
  assert.equal(bookingBoard(afterMidnight, { day: 5, hour: 2 }).day, 4);
});

test('an accepted support bill survives reload and appears on the phone', () => {
  const { save, offer } = acceptedNeonArtists(progressedSave());
  const reloaded = JSON.parse(JSON.stringify(save));
  const summary = circuitSummary(reloaded);
  assert.equal(summary.support.accepted.id, offer.id);
  assert.equal(summary.support.offers.filter((entry) => entry.status === 'accepted').length, 1);
  assert.equal(summary.support.accepted.artistName, 'Kite Season');
  assert.ok(summary.support.artists.some((artist) => artist.name === 'Kite Season'));
  assert.equal(summary.venues.find((room) => room.venueId === 'neon-room').booked.support, true);
  assert.equal(readSupportSlots(reloaded).offers[0].status, 'accepted');
});

test('the picker can mark the newest release a support bill requires', () => {
  const options = crownSetlistOptions(progressedSave());
  const newest = options.filter((track) => track.newest);
  assert.equal(newest.length, 1, 'exactly one master is the newest');
  assert.equal(newest[0].id, 'master-001', 'the latest release day decides it');
  assert.ok(!options.find((track) => track.id === 'master-002').newest);
});

test('a support show owns the room for its scheduled night, in both directions', () => {
  const { save, offer } = acceptedNeonArtists(progressedSave());
  // The room's own activity already ran that night. The accepted bill still
  // plays: the ring belongs to the bill, not to the activity it replaced.
  const worked = applyVenueAction('neon-room', readVenueState(save, 'neon-room'), 'set', {
    day: 4,
    hour: 22,
    night: 4,
  });
  assert.ok(worked, 'the room paid its own activity first');
  const withActivity = {
    ...save,
    world: { ...save.world, venues: { ...(save.world.venues || {}), 'neon-room': worked.state } },
  };
  const settled = applyCircuitShow(withActivity, {
    venueId: 'neon-room',
    bookingId: offer.id,
    show: strongShow(),
    at: 7400,
  });
  assert.ok(settled, 'an earlier activity does not block the accepted support bill');
  assert.equal(readVenueState(settled.save, 'neon-room').lastActivityNight, 4);

  // The same night is closed to the room's own activity, even after midnight.
  const roomState = readVenueState(settled.save, 'neon-room');
  assert.equal(planVenueActivity('neon-room', roomState, 4, 4).status, 'locked');
  assert.equal(payVenueActivity('neon-room', roomState, 5, 2, 4), null, '02:00 is still night 4');

  // The next night is the room's again.
  assert.equal(planVenueActivity('neon-room', roomState, 5, 5).status, 'ready');
  const nextNight = payVenueActivity('neon-room', roomState, 5, 22, 5);
  assert.ok(nextNight, 'the room can run its own set on a later night');
  assert.equal(nextNight.state.lastActivityNight, 5);
});

test('a support bill settles on its scheduled night even when the room is closed', () => {
  const { save, offer } = acceptedNeonArtists(progressedSave());
  // The Neon Room's doors are 21:00–05:00; a 10:00 set is outside them.
  const closedHour = { ...save, world: { ...save.world, day: 4, hour: 10 } };
  const before = closedHour.profile.cash;
  const settled = applyCircuitShow(closedHour, {
    venueId: 'neon-room',
    bookingId: offer.id,
    show: strongShow(),
    at: 7500,
  });
  assert.ok(settled, 'a 10:00 support set still closes its night-4 slot');
  assert.equal(settled.result.day, 4, 'the record keeps the scheduled night');
  assert.equal(settled.save.profile.cash, before + settled.result.cash, 'the guarantee is paid once');
  assert.equal(readSupportSlots(settled.save).offers.find((entry) => entry.id === offer.id).status, 'completed');
  const roomState = readVenueState(settled.save, 'neon-room');
  assert.equal(roomState.lastActivityNight, 4);
  assert.equal(planVenueActivity('neon-room', roomState, 4, 4).status, 'locked');
  assert.equal(
    applyCircuitShow(settled.save, { venueId: 'neon-room', bookingId: offer.id, show: strongShow(), at: 7501 }),
    null,
    'a late support set never pays twice',
  );
});
