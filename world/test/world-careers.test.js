import test from 'node:test';
import assert from 'node:assert/strict';

import { CAREERS } from '../src/world/data/bible.js';
import {
  applyCareerWork,
  applySideWork,
  careerCard,
  careerLeverage,
  careerRoster,
  careerTrack,
  careerWork,
  readCareer,
  readCareerBank,
  rankFor,
  sideWork,
  switchCareer,
} from '../src/world/careers.js';
import { isVenueOpen, venueById } from '../src/world/venues.js';
import { relationshipFor } from '../src/world/relationships.js';
import { createCareerSave, readSaveSlots, writeSave } from '../src/world/save.js';

function baseSave(careerId = 'artist', world = {}) {
  const created = createCareerSave({
    profile: {
      id: 'p-career',
      name: 'Test Player',
      careerId,
      careerLabel: CAREERS.find((career) => career.id === careerId)?.label,
      districtId: 'runway',
      cash: 1000,
      reputation: 10,
      xp: 0,
    },
  });
  assert.ok(created.ok);
  return {
    ...created.save,
    world: { ...created.save.world, day: 1, hour: 23, ...world },
  };
}

/** An hour the venue is open, and one it is not, straight from the schedule. */
function openHour(venue) {
  for (let hour = 0; hour < 24; hour += 1) if (isVenueOpen(venue, hour)) return hour;
  throw new Error('venue never opens');
}

function memoryStore() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

test('all seven careers have a track with a real venue and four rising ranks', () => {
  assert.equal(CAREERS.length, 7);
  CAREERS.forEach((career) => {
    const track = careerTrack(career.id);
    assert.ok(track, `${career.id} has a track`);
    assert.ok(venueById(track.homeVenueId), `${career.id} works at a real venue`);
    assert.equal(track.ranks.length, 4);
    track.ranks.forEach((rank, i) => {
      assert.ok(rank.name && rank.perk, `${career.id} rank ${i} is written`);
      assert.ok(rank.pay >= 1, `${career.id} rank ${i} pays`);
      if (i > 0) assert.ok(rank.xp > track.ranks[i - 1].xp, `${career.id} ranks climb`);
    });
    assert.ok(track.basePay > 0);
  });
});

test('career work is only offered at the career home venue while it is open', () => {
  const save = baseSave('artist');
  const artist = careerWork(save, { hour: openHour(venueById('neon-room')) });
  assert.equal(artist.venue.id, 'neon-room');
  assert.equal(artist.available, true);
  assert.equal(artist.pay, 220);

  const elsewhere = careerWork({ ...save, world: { ...save.world, career: { ...save.world.career, careerId: 'dj' } } }, { hour: openHour(venueById('the-vault')) });
  assert.equal(elsewhere.venue.id, 'the-vault');

  const closed = careerWork(save, { hour: openHour(venueById('neon-room')) === 12 ? 3 : 12 });
  assert.equal(closed.available, false);
  assert.ok(closed.reason);
});

test('a day of career work pays, awards career XP, and cannot pay twice', () => {
  const venue = venueById('neon-room');
  const hour = openHour(venue);
  const save = baseSave('artist', { hour });
  const result = applyCareerWork(save, { hour, day: 2 });
  assert.ok(result);
  assert.equal(result.cash, 220);
  assert.equal(result.save.profile.cash, 1220);
  assert.equal(result.save.profile.reputation, 12);
  assert.equal(result.save.world.career.gigs, 1);
  assert.equal(result.save.world.career.lastWorkDay, 2);
  assert.ok(result.save.world.career.xp > 0);
  assert.equal(result.save.world.career.history.length, 1);
  assert.equal(result.save.progress.xp, Math.round(result.careerXp / 2), 'global XP and the level display use the same total');

  const again = applyCareerWork({ ...result.save, world: { ...result.save.world, hour } }, { hour, day: 2 });
  assert.equal(again, null, 'the same day does not pay twice');

  const tomorrow = applyCareerWork({ ...result.save, world: { ...result.save.world, hour, day: 3 } }, { hour, day: 3 });
  assert.ok(tomorrow, 'the next day pays again');
});

test('working a room is a night its host remembers', () => {
  const venue = venueById('the-vault');
  const hour = openHour(venue);
  const save = { ...baseSave('dj'), world: { ...baseSave('dj').world, hour } };
  const result = applyCareerWork(save, { hour, day: 2, night: 2 });
  assert.ok(result);

  const rome = relationshipFor(result.save, 'rome-castellanos');
  assert.equal(rome.shows, 1, 'the host of the room counts the night');
  assert.equal(rome.lastVenueId, 'the-vault');
  assert.equal(rome.lastNight, 2);
  assert.equal(relationshipFor(result.save, 'nia-bellamy').shows, 0, 'another room is not credited');
});

test('career work outside the home venue pays nothing', () => {
  const hour = openHour(venueById('the-vault'));
  const save = baseSave('artist', { hour });
  assert.equal(applyCareerWork(save, { venueId: 'the-vault', hour, day: 1 }), null);
  assert.ok(applyCareerWork(save, { venueId: 'neon-room', hour, day: 1 }), 'pays inside the home venue');
});

test('four days of work take the artist from open mic to support act with better pay', () => {
  let save = baseSave('artist');
  const venue = venueById('neon-room');
  const hour = openHour(venue);
  save = { ...save, world: { ...save.world, hour } };
  const lines = [];
  for (let day = 1; day <= 12; day += 1) {
    const before = careerWork(save, { hour });
    const result = applyCareerWork({ ...save, world: { ...save.world, hour, day } }, { hour, day });
    assert.ok(result, `day ${day} pays`);
    lines.push({ day, pay: result.cash, tierUp: result.tierUp, rank: result.rank, was: before.rank.name });
    save = result.save;
  }
  const rankUp = lines.find((line) => line.tierUp);
  assert.ok(rankUp, 'work eventually promotes the player');
  const before = lines[lines.indexOf(rankUp) - 1];
  assert.equal(rankUp.was, 'Open mic');
  assert.equal(rankUp.rank, 'Support act');
  assert.ok(lines[lines.length - 1].pay > before.pay, 'the new rank pays more');
  assert.ok(save.profile.reputation > 10, 'rank ups earned reputation');
});

test('rankFor reports progress toward the next rank and stops at the top', () => {
  const track = careerTrack('dj');
  assert.equal(rankFor(track, 0).index, 0);
  assert.equal(rankFor(track, 130).index, 1);
  assert.equal(rankFor(track, 130).percent, Math.round(((130 - 120) / 200) * 100));
  const top = rankFor(track, 99999, { 'vault-encore': true });
  assert.equal(top.index, 3);
  assert.equal(top.next, null);
  assert.equal(top.percent, 100);
});

function withFlags(save, flags) {
  return { ...save, world: { ...save.world, story: { decisions: {}, flags } } };
}

test('Day 4 flags move the pay and XP of the careers they belong to', () => {
  const hour = openHour(venueById('neon-room'));
  const plain = baseSave('artist', { hour });
  assert.equal(careerWork(plain, { hour }).pay, 220);
  assert.equal(careerWork(plain, { hour }).leverage.length, 0);

  const independent = withFlags(plain, { independent: true });
  const boosted = careerWork(independent, { hour });
  assert.equal(boosted.pay, 264, 'independent adds 20% to a self-released set');
  assert.equal(boosted.xpBonus, 2);
  assert.deepEqual(boosted.leverage.map((entry) => entry.flag), ['independent']);
  const result = applyCareerWork(independent, { hour, day: 1 });
  assert.equal(result.cash, 264);
  assert.equal(result.careerXp, 14, 'the flat XP bonus lands on the day');
  assert.deepEqual(result.save.world.career.history[0].flags, ['independent']);

  const crown = withFlags(plain, { 'crown-deal': true });
  assert.equal(careerWork(crown, { hour }).pay, 187, 'Crown takes its cut');
  const both = withFlags(plain, { independent: true, 'vault-encore': true });
  assert.equal(careerWork(both, { hour }).pay, 297, 'leverage stacks');
  assert.equal(careerLeverage('creator', { independent: true }).length, 1);
  assert.equal(careerLeverage('promoter', { independent: true }).length, 0, 'leverage is career-specific');
});

test('a rank gate holds the title until the decision that earns it', () => {
  const artist = careerTrack('artist');
  const capped = rankFor(artist, 700, {});
  assert.equal(capped.index, 1);
  assert.equal(capped.rank.name, 'Support act');
  assert.equal(capped.blocked.rank.name, 'Headliner');
  assert.deepEqual(capped.blocked.requires.flags, ['independent', 'vault-encore']);
  assert.equal(rankFor(artist, 700, { independent: true }).index, 3);
  assert.equal(rankFor(artist, 700, { 'vault-encore': true }).blocked, null);

  assert.equal(rankFor(careerTrack('dj'), 99999, {}).index, 1, 'the DJ needs the encore');
  assert.equal(rankFor(careerTrack('dj'), 99999, { 'vault-encore': true }).index, 3);
  assert.equal(rankFor(careerTrack('entrepreneur'), 99999, {}).index, 2);
  assert.equal(rankFor(careerTrack('entrepreneur'), 99999, { 'harborline-control': true }).index, 3);
  assert.equal(rankFor(careerTrack('producer'), 99999, {}).index, 3, 'ungated tracks are unaffected');
});

test('work keeps paying but cannot promote past an unmet gate', () => {
  const venue = venueById('neon-room');
  const hour = openHour(venue);
  const save = baseSave('artist', {
    hour,
    career: { careerId: 'artist', xp: 318, gigs: 0, lastWorkDay: null, sideDay: {}, history: [] },
  });
  const held = applyCareerWork(save, { hour, day: 2 });
  assert.ok(held, 'the night still pays');
  assert.equal(held.tierUp, false);
  assert.equal(held.rank, 'Support act');
  assert.ok(held.save.world.career.xp >= 320, 'XP keeps counting toward the gated rank');

  const independent = withFlags(
    { ...save, world: { ...save.world, career: held.save.world.career } },
    { independent: true },
  );
  const promoted = applyCareerWork(independent, { hour, day: 3 });
  assert.equal(promoted.tierUp, true);
  assert.equal(promoted.rank, 'Headliner');
});

test('a decision unlocks side work at a second room, once per day', () => {
  const hour = openHour(venueById('the-vault'));
  const save = baseSave('artist', { hour });
  assert.equal(sideWork(save, { venueId: 'the-vault', hour }).length, 0, 'locked without the flag');

  const unlocked = withFlags(save, { 'vault-encore': true });
  const offers = sideWork(unlocked, { venueId: 'the-vault', hour });
  assert.equal(offers.length, 1);
  assert.equal(offers[0].id, 'vault-encore-slot');
  assert.equal(offers[0].available, true);
  assert.equal(offers[0].pay, 180);
  assert.equal(offers[0].venue.id, 'the-vault');
  assert.equal(sideWork(unlocked, { venueId: 'neon-room', hour }).length, 0, 'only in that room');
  assert.equal(sideWork(baseSave('producer', { hour }), { hour }).length, 0, 'only the careers it belongs to');

  const result = applySideWork(unlocked, { sideId: 'vault-encore-slot', venueId: 'the-vault', hour, day: 1 });
  assert.ok(result);
  assert.equal(result.cash, 180);
  assert.equal(result.save.world.career.sideDay['vault-encore-slot'], 1);
  assert.equal(result.save.world.career.gigs, 1);
  assert.equal(result.save.world.career.history.at(-1).sideId, 'vault-encore-slot');
  assert.equal(
    applySideWork(result.save, { sideId: 'vault-encore-slot', venueId: 'the-vault', hour, day: 1 }),
    null,
    'the same day does not pay twice',
  );
  assert.equal(
    applySideWork(result.save, { sideId: 'vault-encore-slot', venueId: 'neon-room', hour, day: 2 }),
    null,
    'not from another room',
  );
  const tomorrow = applySideWork(
    { ...result.save, world: { ...result.save.world, day: 2 } },
    { sideId: 'vault-encore-slot', venueId: 'the-vault', hour, day: 2 },
  );
  assert.ok(tomorrow, 'the next day pays again');
});

test('the phone card is one surface: label, track and today’s work', () => {
  const save = baseSave('promoter');
  const hour = openHour(venueById('neon-room'));
  const card = careerCard({ ...save, world: { ...save.world, hour } }, { hour });
  assert.equal(card.label, 'Event Promoter');
  assert.equal(card.track.id, 'promoter');
  assert.equal(card.work.venue.id, 'neon-room');
  assert.equal(card.work.rank.name, 'Flyer run');
  assert.equal(card.rows, undefined, 'the old all-careers gig list is gone');
});

test('the phone card lists work a decision unlocked in another room', () => {
  const hour = openHour(venueById('the-vault'));
  const plain = baseSave('artist', { hour });
  assert.deepEqual(careerCard(plain, { hour }).side, [], 'nothing is listed before the decision');

  const unlocked = withFlags(plain, { 'vault-encore': true });
  const card = careerCard(unlocked, { hour });
  assert.equal(card.side.length, 1);
  assert.equal(card.side[0].id, 'vault-encore-slot');
  assert.equal(card.side[0].venue.name, 'The Vault');
  assert.equal(card.side[0].available, true);
  assert.equal(card.side[0].pay, 180);
});

test('switching careers banks the one you leave and keeps lifetime progress', () => {
  const hour = openHour(venueById('the-vault'));
  const worked = applyCareerWork(baseSave('dj', { hour }), { hour, day: 2, night: 2 });
  assert.ok(worked);
  const save = {
    ...worked.save,
    world: {
      ...worked.save.world,
      career: { ...worked.save.world.career, completedGigs: { 'dj-vault-slot': { day: 2 } } },
      relationships: { 'rome-castellanos': { shows: 2, misses: 0, lastNight: 2, lastAt: 1, lastVenueId: 'the-vault' } },
      bookings: { day: 2, offers: [], history: [{ id: 'b1', npcId: 'rome-castellanos', status: 'completed', title: 'Close', venueName: 'The Vault', day: 2 }] },
      phone: { threads: [{ contactId: 'rome-castellanos', messages: [{ from: 'me', text: 'Tonight?', at: 5 }] }], calls: [], alerts: [] },
    },
  };
  const cash = save.profile.cash;
  const reputation = save.profile.reputation;
  const globalXp = save.profile.xp;
  const djXp = save.world.career.xp;

  const result = switchCareer(save, 'producer', { day: 2 });
  assert.ok(result.ok, result.reason);
  assert.equal(result.label, 'Music Producer');
  assert.equal(result.from, 'dj');
  assert.equal(result.venueId, 'the-vault');
  assert.equal(result.save.profile.careerId, 'producer');
  assert.equal(result.save.profile.careerLabel, 'Music Producer');
  // Lifetime progress is untouched by the switch.
  assert.equal(result.save.profile.cash, cash);
  assert.equal(result.save.profile.reputation, reputation);
  assert.equal(result.save.profile.xp, globalXp);
  assert.equal(result.save.progress.xp, globalXp);
  assert.equal(result.save.progress.level, save.progress.level);
  assert.deepEqual(result.save.world.bookings, save.world.bookings);
  assert.deepEqual(result.save.world.relationships, save.world.relationships);
  assert.deepEqual(result.save.world.phone, save.world.phone);
  // The new career starts fresh, and the old one keeps everything it earned.
  assert.equal(result.save.world.career.careerId, 'producer');
  assert.equal(result.save.world.career.xp, 0);
  assert.equal(result.save.world.career.gigs, 0);
  const banked = readCareerBank(result.save);
  assert.equal(banked.dj.xp, djXp);
  assert.equal(banked.dj.gigs, 1);
  assert.equal(banked.dj.lastWorkDay, 2);
  assert.deepEqual(banked.dj.completedGigs, { 'dj-vault-slot': { day: 2 } });
  assert.equal(banked.producer, undefined, 'the career being played is not also banked');
});

test('a career cannot be left for one already held, and back again resumes it', () => {
  const hour = openHour(venueById('the-vault'));
  const wanted = baseSave('dj', { hour });
  const worked = applyCareerWork({ ...wanted, world: { ...wanted.world, hour } }, { hour, day: 2, night: 2 });
  const djXp = worked.save.world.career.xp;

  assert.equal(switchCareer(worked.save, 'dj', { day: 2 }).ok, false, 'already on that track');
  assert.equal(switchCareer(worked.save, 'astronaut', { day: 2 }).ok, false, 'unknown track');

  const producer = switchCareer(worked.save, 'producer', { day: 2 });
  const back = switchCareer(producer.save, 'dj', { day: 2 });
  assert.ok(back.ok);
  assert.equal(back.save.world.career.xp, djXp, 'the DJ keeps the XP it earned');
  assert.equal(back.save.world.career.gigs, 1);
  assert.equal(back.save.world.career.history.length, 1);
  assert.equal(back.save.world.career.lastWorkDay, 2);
  assert.equal(readCareerBank(back.save).producer.xp, 0, 'the producer track waits where it started');

  // Switching does not refill the day: the DJ already worked it.
  assert.equal(careerWork(back.save, { hour, day: 2 }).available, false);
  assert.equal(careerWork(back.save, { hour, day: 3 }).available, true);
});

test('a switch does not let a second career bank the same day, and a fresh day pays', () => {
  const hour = openHour(venueById('the-vault'));
  const fresh = baseSave('dj', { hour });
  const ready = switchCareer(fresh, 'producer', { day: 4 });
  assert.ok(ready.ok);
  assert.equal(careerWork(ready.save, { hour, day: 4 }).available, true);
  assert.equal(careerWork(ready.save, { hour, day: 4 }).pay, 260);

  const worked = applyCareerWork({ ...fresh, world: { ...fresh.world, hour } }, { hour, day: 4, night: 4 });
  const later = switchCareer(worked.save, 'producer', { day: 4 });
  assert.equal(careerWork(later.save, { hour, day: 4 }).available, false, 'the day is already paid');
  assert.equal(careerWork(later.save, { hour, day: 4 }).reason, 'Done for today');
  assert.equal(careerWork(later.save, { hour, day: 5 }).available, true, 'tomorrow is a new day');
});

test('the phone roster lists every track with its own rank and who is current', () => {
  const hour = openHour(venueById('the-vault'));
  const save = baseSave('dj', { hour });
  const worked = applyCareerWork({ ...save, world: { ...save.world, hour } }, { hour, day: 2, night: 2 });

  const roster = careerRoster(save);
  assert.equal(roster.length, 7);
  const dj = roster.find((entry) => entry.id === 'dj');
  assert.equal(dj.active, true);
  assert.equal(dj.started, true);
  assert.equal(dj.venue.id, 'the-vault');
  const producer = roster.find((entry) => entry.id === 'producer');
  assert.equal(producer.active, false);
  assert.equal(producer.started, false, 'a track never worked reads as new');
  assert.equal(producer.xp, 0);
  assert.equal(producer.rank.name, 'Beat maker');

  const switched = switchCareer(worked.save, 'producer', { day: 2 });
  const after = careerRoster(switched.save);
  const banked = after.find((entry) => entry.id === 'dj');
  assert.equal(banked.active, false);
  assert.equal(banked.started, true);
  assert.equal(banked.xp, worked.save.world.career.xp);
  assert.equal(banked.gigs, 1);
  assert.equal(banked.rank.name, 'Warm-up');
  assert.equal(after.find((entry) => entry.id === 'producer').active, true);
});

test('a banked career survives a save round trip', () => {
  const hour = openHour(venueById('the-vault'));
  const save = baseSave('dj', { hour });
  const worked = applyCareerWork({ ...save, world: { ...save.world, hour } }, { hour, day: 2, night: 2 });
  const switched = switchCareer(worked.save, 'producer', { day: 2 });
  const store = memoryStore();
  assert.ok(writeSave(switched.save, store).ok);
  const loaded = readSaveSlots(store);
  assert.equal(loaded.ok, true);
  const readBack = loaded.saves[0];
  assert.equal(readCareer(readBack).careerId, 'producer');
  assert.equal(readCareerBank(readBack).dj.xp, worked.save.world.career.xp);
  assert.equal(readCareerBank(readBack).dj.gigs, 1);
});

test('the career block survives a save round trip', () => {
  const save = baseSave('producer');
  const hour = openHour(venueById('the-vault'));
  const result = applyCareerWork({ ...save, world: { ...save.world, hour } }, { hour, day: 1 });
  const store = memoryStore();
  const written = writeSave(result.save, store);
  assert.ok(written.ok, JSON.stringify(written));
  const loaded = readSaveSlots(store);
  assert.equal(loaded.ok, true);
  const readBack = readCareer(loaded.saves[0]);
  assert.equal(readBack.careerId, 'producer');
  assert.equal(readBack.gigs, 1);
  assert.equal(readBack.xp, result.save.world.career.xp);
  assert.equal(readBack.track.id, 'producer');
});
