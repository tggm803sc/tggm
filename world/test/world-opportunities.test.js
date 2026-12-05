import test from 'node:test';
import assert from 'node:assert/strict';

import {
  acceptOpportunity,
  activeOpportunityAt,
  availableOpportunityAt,
  completeOpportunity,
  declineOpportunity,
  ensureOpportunities,
  opportunityBoard,
  opportunityRequirement,
  OPPORTUNITY_TEMPLATES,
  readOpportunities,
  settleOpportunityAfterVenueWork,
} from '../src/world/opportunities.js';
import { ensureBookings, readBookings } from '../src/world/bookings.js';
import { createCareerSave } from '../src/world/save.js';
import { readRelationships, recordBookingPlayed } from '../src/world/relationships.js';
import { applyVenueShift, readVenueState } from '../src/world/venues.js';

function baseSave({ careerId = 'artist', reputation = 8, day = 1, xp = 0 } = {}) {
  const save = createCareerSave({
    profile: {
      id: 'opportunity-test',
      name: 'Ade Goode',
      careerId,
      careerLabel: 'Artist',
      districtId: 'runway',
      cash: 1000,
      reputation,
      xp: 250,
      energy: 90,
      skills: { performance: 3, writing: 2, production: 1, business: 0 },
    },
  }).save;
  return {
    ...save,
    world: {
      ...save.world,
      day,
      hour: 22,
      career: { ...save.world.career, careerId, xp },
    },
  };
}

const openAt = (save, venueId) => availableOpportunityAt(save, venueId);

test('the board rolls once a night and never rerolls the same night', () => {
  const first = ensureOpportunities(baseSave(), { day: 1, hour: 22, at: 5000 });
  assert.equal(first.changed, true);
  assert.ok(first.offers.length >= 3, 'at least three posts are up');
  assert.ok(first.offers.length <= 4);

  const again = ensureOpportunities(first.save, { day: 1, hour: 23, at: 6000 });
  assert.equal(again.changed, false, 'the same night does not reroll');
  assert.deepEqual(
    readOpportunities(again.save).offers.map((offer) => offer.id),
    readOpportunities(first.save).offers.map((offer) => offer.id),
  );

  const nextNight = ensureOpportunities(first.save, { day: 2, hour: 22, at: 9000 });
  assert.equal(nextNight.changed, true);
  assert.ok(nextNight.offers.every((offer) => offer.day === 2));
});

test('one post per venue, and reputation gates the rooms that withhold theirs', () => {
  const low = ensureOpportunities(baseSave({ reputation: 0 }), { day: 1, hour: 22 });
  const venues = low.offers.map((offer) => offer.venueId);
  assert.equal(new Set(venues).size, venues.length, 'no duplicate queues at one door');
  assert.equal(
    low.offers.some((offer) => offer.venueId === 'the-crown'),
    false,
    'the Crown does not post for an unknown name',
  );

  const high = ensureOpportunities(baseSave({ reputation: 20, day: 3 }), { day: 3, hour: 22 });
  assert.equal(
    high.offers.some((offer) => offer.venueId === 'the-crown'),
    true,
    'a name with standing gets the Crown slot',
  );
});

test('a career gets its own work posted first', () => {
  const producer = ensureOpportunities(baseSave({ careerId: 'producer' }), { day: 1, hour: 22 });
  const first = producer.offers[0];
  assert.ok(
    first.venueId === 'studio-808' || first.kind === 'production' || first.kind === 'dj',
    `expected producer work first, got ${first.kind} at ${first.venueId}`,
  );
});

test('the night board rotates the authored posts instead of pinning the first four', () => {
  let save = baseSave({ careerId: 'producer', reputation: 20 });
  const perNight = [];
  const kinds = new Set();
  for (let day = 1; day <= 24; day += 1) {
    const rolled = ensureOpportunities(save, { day, hour: 22, at: day * 1000 });
    save = rolled.save;
    perNight.push(rolled.offers.map((offer) => offer.id));
    rolled.offers.forEach((offer) => kinds.add(offer.kind));
  }
  assert.ok(
    kinds.has('production'),
    `a producer's studio slot posts the beat pack on some nights, saw ${[...kinds].join(', ')}`,
  );
  assert.ok(kinds.has('recording'), 'and the studio still books sessions on others');
  assert.ok(new Set(perNight.map((ids) => ids.join(','))).size > 1, 'different nights post different work');

  const replay = ensureOpportunities(baseSave({ careerId: 'producer', reputation: 20 }), { day: 1, hour: 22 });
  assert.deepEqual(replay.offers.map((offer) => offer.id), perNight[0], 'the same night replays the same board');
});

test('accepting books the job, names the deadline and blocks a second live job', () => {
  const rolled = ensureOpportunities(baseSave(), { day: 1, hour: 22 });
  const offer = rolled.offers[0];
  const accepted = acceptOpportunity(rolled.save, { id: offer.id, day: 1, hour: 22, at: 7000 });

  assert.equal(accepted.ok, true);
  const live = activeOpportunityAt(accepted.save, offer.venueId);
  assert.equal(live.id, offer.id);
  assert.equal(live.status, 'accepted');
  assert.equal(live.deadlineNight, 1);
  assert.equal(live.acceptedAt, 7000);
  assert.equal(openAt(accepted.save, offer.venueId), null, 'an accepted post leaves the open board');

  const other = rolled.offers.find((entry) => entry.id !== offer.id);
  const second = acceptOpportunity(accepted.save, { id: other.id, day: 1, hour: 22 });
  assert.equal(second.ok, false, 'one live job at a time');
  assert.match(second.message, /Finish/);
});

test('working the room settles the job once, across cash, xp, rep, followers, skills and career', () => {
  const rolled = ensureOpportunities(baseSave(), { day: 1, hour: 22 });
  const offer = rolled.offers[0];
  const accepted = acceptOpportunity(rolled.save, { id: offer.id, day: 1, hour: 22 }).save;
  const before = accepted;

  const done = completeOpportunity(accepted, { venueId: offer.venueId, day: 1, hour: 23, at: 8000 });
  assert.equal(done.ok, true);
  assert.equal(done.reward.cash, offer.pay);
  assert.equal(done.save.profile.cash, before.profile.cash + offer.pay);
  assert.equal(done.save.profile.reputation, before.profile.reputation + offer.reputation);
  assert.equal(done.save.profile.xp, before.profile.xp + offer.xp);
  assert.equal(done.save.world.career.xp, (before.world.career.xp || 0) + offer.careerXp);
  assert.equal(readVenueState(done.save, offer.venueId).following >= offer.followers, true);
  assert.equal(done.save.profile.skills[offer.skill], (before.profile.skills[offer.skill] || 0) + 1);

  const relationships = readRelationships(done.save);
  assert.equal(relationships[offer.hostId].shows, 1, 'the host remembers the night');
  assert.equal(relationships[offer.hostId].lastVenueId, offer.venueId);

  const history = readOpportunities(done.save).history;
  assert.equal(history.at(-1).status, 'completed');
  assert.equal(history.at(-1).title, offer.title);

  const twice = completeOpportunity(done.save, { venueId: offer.venueId, day: 1, hour: 23 });
  assert.equal(twice.ok, false, 'the same job cannot pay twice');
  assert.equal(twice.save.profile.cash, done.save.profile.cash);
});

test('a missed deadline costs reputation, marks the host and lands in history', () => {
  const rolled = ensureOpportunities(baseSave(), { day: 1, hour: 22 });
  const offer = rolled.offers[0];
  const accepted = acceptOpportunity(rolled.save, { id: offer.id, day: 1, hour: 22 }).save;

  const nextDay = ensureOpportunities(accepted, { day: 2, hour: 22, at: 12000 });
  assert.equal(nextDay.missed.length, 1);
  assert.equal(nextDay.save.profile.reputation, accepted.profile.reputation - 3);

  const entry = readOpportunities(nextDay.save).history.at(-1);
  assert.equal(entry.status, 'missed');
  assert.equal(entry.id, offer.id);
  assert.equal(readRelationships(nextDay.save)[offer.hostId].misses, 1);
});

test('declining takes the post down without paying and is remembered as passed', () => {
  const rolled = ensureOpportunities(baseSave(), { day: 1, hour: 22 });
  const offer = rolled.offers[0];
  const passed = declineOpportunity(rolled.save, { id: offer.id, at: 7100 });

  assert.equal(passed.ok, true);
  assert.equal(passed.save.profile.cash, rolled.save.profile.cash);
  assert.equal(openAt(passed.save, offer.venueId), null);
  assert.equal(readOpportunities(passed.save).history.at(-1).status, 'declined');
  assert.equal(readRelationships(passed.save)[offer.hostId]?.misses ?? 0, 0, 'a pass is not a no-show');
});

test('opportunity work leaves the booking board and the rest of the save alone', () => {
  const booked = ensureBookings(baseSave(), { day: 1, hour: 22 }).save;
  const rolled = ensureOpportunities(booked, { day: 1, hour: 22 });
  const offer = rolled.offers[0];
  const accepted = acceptOpportunity(rolled.save, { id: offer.id, day: 1, hour: 22 }).save;
  const done = completeOpportunity(accepted, { venueId: offer.venueId, day: 1, hour: 23 }).save;

  assert.deepEqual(readBookings(done).offers, readBookings(booked).offers, 'bookings are untouched');
  assert.deepEqual(done.progress.missionsCompleted, booked.progress.missionsCompleted);
  assert.deepEqual(done.releases, booked.releases);
  assert.deepEqual(done.world.story, booked.world.story);
});

test('a plain venue shift settles the job accepted for that room, once', () => {
  const rolled = ensureOpportunities(baseSave({ reputation: 12 }), { day: 1, hour: 21 });
  const offer = rolled.offers.find((entry) => entry.venueId === 'studio-808');
  assert.ok(offer, 'the studio posts a session for an artist');
  assert.equal(offer.kind, 'recording');
  const accepted = acceptOpportunity(rolled.save, { id: offer.id, day: 1, hour: 21, at: 7000 }).save;

  // The console shift is the room's existing paid work and commits no activity
  // action at all — the path that used to leave an accepted job open.
  const shift = applyVenueShift('studio-808', readVenueState(accepted, 'studio-808'), { day: 1, hour: 21 });
  assert.ok(shift, 'the shift is available');
  const paid = {
    ...accepted,
    profile: { ...accepted.profile, cash: accepted.profile.cash + shift.cash },
    world: { ...accepted.world, venues: { ...accepted.world.venues, 'studio-808': shift.state } },
  };

  const settled = settleOpportunityAfterVenueWork(paid, { venueId: 'studio-808', day: 1, hour: 21, at: 8000 });
  assert.equal(settled.ok, true);
  assert.equal(settled.settled, true);
  assert.equal(settled.save.profile.cash, paid.profile.cash + offer.pay, 'the shift and the job both pay');
  assert.equal(settled.save.profile.reputation, paid.profile.reputation + offer.reputation);
  assert.equal(settled.save.world.career.xp, (paid.world.career.xp || 0) + offer.careerXp);
  assert.equal(readRelationships(settled.save)[offer.hostId].shows, 1, 'the host counts the job');
  assert.ok(readVenueState(settled.save, 'studio-808').following >= offer.followers);
  assert.equal(readVenueState(settled.save, 'studio-808').shifts, 1, 'the shift itself is still banked');
  assert.equal(readOpportunities(settled.save).history.at(-1).status, 'completed');

  const twice = settleOpportunityAfterVenueWork(settled.save, { venueId: 'studio-808', day: 1, hour: 21 });
  assert.equal(twice.ok, false, 'the same job cannot pay twice');
  assert.equal(twice.settled, false);
  assert.equal(twice.save.profile.cash, settled.save.profile.cash);

  const elsewhere = settleOpportunityAfterVenueWork(accepted, { venueId: 'neon-room', day: 1, hour: 21 });
  assert.equal(elsewhere.settled, false, 'work in another room settles nothing');
  assert.equal(activeOpportunityAt(elsewhere.save, 'studio-808').id, offer.id, 'the job is still live');
});

test('a host withholds the booth until they know your name, then pays a preferred rate', () => {
  const dj = baseSave({ careerId: 'dj', reputation: 8, day: 3 });
  const template = OPPORTUNITY_TEMPLATES.find((entry) => entry.id === 'vault-back-to-back');
  assert.match(opportunityRequirement(template, dj, { day: 3 }).reason, /history/i);

  const fresh = ensureOpportunities(dj, { day: 3, hour: 22, at: 5000 });
  assert.equal(
    fresh.offers.some((offer) => offer.templateId === 'vault-back-to-back'),
    false,
    'Rome does not hand the second set to a stranger',
  );

  let known = recordBookingPlayed(dj, { npcId: 'rome-castellanos', venueId: 'the-vault', night: 1, at: 1000 });
  known = recordBookingPlayed(known, { npcId: 'rome-castellanos', venueId: 'the-vault', night: 2, at: 2000 });
  const rolled = ensureOpportunities(known, { day: 3, hour: 22, at: 6000 });
  const vault = rolled.offers.find((offer) => offer.templateId === 'vault-back-to-back');
  assert.ok(vault, 'two nights with Rome open the back-to-back');
  assert.equal(vault.hostStanding, 'Trusted');
  assert.equal(vault.relationshipBonus, 0.1);
  assert.equal(vault.pay, Math.round(320 * 1.1), 'a trusted host pays the preferred rate');
  assert.equal(vault.followers, Math.round(55 * 1.1));

  const accepted = acceptOpportunity(rolled.save, { id: vault.id, day: 3, hour: 22 }).save;
  const done = completeOpportunity(accepted, { venueId: 'the-vault', day: 3, hour: 23, at: 7000 });
  assert.equal(done.reward.cash, vault.pay, 'the settlement pays the posted rate exactly once');
});

test('encore posts only reach a host who counts you as family', () => {
  const vaultEncore = OPPORTUNITY_TEMPLATES.find((entry) => entry.id === 'vault-members-close');
  const crownEncore = OPPORTUNITY_TEMPLATES.find((entry) => entry.id === 'crown-private-room');
  let save = baseSave({ careerId: 'dj', reputation: 12, day: 3 });
  assert.equal(opportunityRequirement(vaultEncore, save, { day: 3 }).ok, false);

  for (let night = 1; night <= 4; night += 1) {
    save = recordBookingPlayed(save, { npcId: 'rome-castellanos', venueId: 'the-vault', night, at: night * 1000 });
  }
  assert.equal(opportunityRequirement(vaultEncore, save, { day: 3 }).ok, true, 'four nights with Rome open the close');

  const rich = baseSave({ careerId: 'dj', reputation: 20, day: 4 });
  assert.match(opportunityRequirement(crownEncore, rich, { day: 4 }).reason, /history/i, 'Ivy keeps the private room for names she knows');
  let ivy = rich;
  for (let night = 1; night <= 4; night += 1) {
    ivy = recordBookingPlayed(ivy, { npcId: 'ivy-sloane', venueId: 'the-crown', night, at: night * 1000 });
  }
  assert.equal(opportunityRequirement(crownEncore, ivy, { day: 4 }).ok, true);
});

test('the phone board shows the open posts, the live job and the record', () => {
  const rolled = ensureOpportunities(baseSave(), { day: 1, hour: 22 });
  const offer = rolled.offers[0];
  const accepted = acceptOpportunity(rolled.save, { id: offer.id, day: 1, hour: 22 }).save;

  const board = opportunityBoard(accepted, { day: 1, hour: 22 });
  assert.equal(board.active.length, 1);
  assert.equal(board.active[0].id, offer.id);
  assert.ok(board.active[0].venueName, 'the live job names its room');
  assert.equal(board.open.some((entry) => entry.id === offer.id), false);
  assert.equal(board.open.length, rolled.offers.length - 1);
  assert.ok(board.open.every((entry) => entry.hoursLabel.includes('–')));
});
