import test from 'node:test';
import assert from 'node:assert/strict';

import { CAREERS } from '../src/world/data/bible.js';
import { applyCareerWork, careerCard, careerTrack, careerWork, readCareer, rankFor } from '../src/world/careers.js';
import { isVenueOpen, venueById } from '../src/world/venues.js';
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

  const again = applyCareerWork({ ...result.save, world: { ...result.save.world, hour } }, { hour, day: 2 });
  assert.equal(again, null, 'the same day does not pay twice');

  const tomorrow = applyCareerWork({ ...result.save, world: { ...result.save.world, hour, day: 3 } }, { hour, day: 3 });
  assert.ok(tomorrow, 'the next day pays again');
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
  const top = rankFor(track, 99999);
  assert.equal(top.index, 3);
  assert.equal(top.next, null);
  assert.equal(top.percent, 100);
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
