import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VENUES,
  applyVenueAction,
  applyVenueShift,
  emptyVenueState,
  isVenueOpen,
  markVenueVisit,
  readVenueState,
  venueById,
  venueHoursLabel,
  venueSceneId,
} from '../src/world/venues.js';
import { DISTRICT_BOUNDS } from '../src/world/data/district.js';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';

function memoryStore() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

test('all 25 venues, including the two Uptown clubs and arena, are complete and inside the district', () => {
  assert.equal(VENUES.length, 25);
  const ids = new Set(VENUES.map((venue) => venue.id));
  assert.deepEqual([...ids].sort(), ['afterline', 'crown-records', 'east-lofts', 'east-tower', 'harborline', 'meridian-block', 'meridian-diner', 'meridian-festival', 'meridian-hall', 'nadine-salon', 'neon-room', 'pier-12', 'salt-flats', 'studio-808', 'tgg-boutique', 'the-crown', 'the-current', 'the-vault', 'uptown-arena', 'vega-casting', 'violet-switch', 'voss-office', 'west-annex', 'west-depot', 'west-end-jewels']);
  VENUES.forEach((venue) => {
    assert.ok(venue.name && venue.blurb, `${venue.id} has a name and a blurb`);
    assert.ok(venue.entrance, `${venue.id} has a door on the street`);
    assert.ok(venue.entrance.x >= DISTRICT_BOUNDS.minX && venue.entrance.x <= DISTRICT_BOUNDS.maxX);
    assert.ok(venue.entrance.z >= DISTRICT_BOUNDS.minZ && venue.entrance.z <= DISTRICT_BOUNDS.maxZ);
    assert.ok(venue.activity?.prompt && venue.activity.radius > 0, `${venue.id} has an activity to run`);
    assert.ok(venue.exit && venue.spawn, `${venue.id} has an exit and a spawn`);
  });
  assert.equal(venueById('neon-room').name, 'The Neon Room');
  assert.equal(venueById('uptown-arena').name, 'Uptown Arena');
  assert.equal(venueSceneId('uptown-arena'), 'scene-venue-uptown-arena');
  assert.equal(venueById('nope'), null);
  // Standalone interior scenes override the default scene-venue- id.
  assert.equal(venueById('east-lofts').sceneId, 'scene-east-lofts');
  assert.equal(venueById('east-tower').sceneId, 'scene-east-tower');
  assert.equal(venueById('harborline').sceneId, 'scene-harborline');
  assert.equal(venueById('west-annex').sceneId, 'scene-west-annex');
});

test('each venue action pays once per day, counts the right thing and rejects bad input', () => {
  const cases = [
    ['neon-room', 'set', 'sets'],
    ['the-current', 'interview', 'interviews'],
    ['vega-casting', 'audition', 'auditions'],
    ['the-vault', 'pitch', 'deals'],
    ['meridian-diner', 'serve', 'meals'],
    ['crown-records', 'session', 'sales'],
    ['harborline', 'brief', 'briefings'],
    ['west-depot', 'rehearse', 'rehearsals'],
    ['voss-office', 'offer', 'briefings'],
    ['nadine-salon', 'appointment', 'appointments'],
    ['meridian-festival', 'perform', 'sets'],
    ['studio-808', 'session', 'sessions'],
    ['meridian-hall', 'speak', 'speeches'],
    ['meridian-block', 'walk', 'walks'],
    ['salt-flats', 'run', 'sets'],
    ['pier-12', 'last-call', 'briefings'],
    ['the-crown', 'perform', 'sets'],
  ];
  for (const [venueId, action, counter] of cases) {
    const result = applyVenueAction(venueId, emptyVenueState(), action, { day: 1 });
    assert.ok(result, `${venueId}/${action} resolves`);
    assert.equal(result.state[counter], 1, `${venueId} counted a ${counter.replace(/s$/, '')}`);
    assert.equal(result.state.lastActivityDay, 1);
    assert.ok(result.cash > 0 && result.reputation > 0 && result.xp > 0);
    assert.equal(result.state.lastOutcome.venueId, venueId);
    assert.equal(result.state.lastOutcome.action, action);
    assert.equal(result.line.length > 10, true);

    assert.equal(applyVenueAction(venueId, result.state, action, { day: 1 }), null, 'the same day cannot pay twice');
    const nextDay = applyVenueAction(venueId, result.state, action, { day: 2 });
    assert.equal(nextDay.state[counter], 2, 'the next day stacks');
    assert.equal(nextDay.state.visits, 0, 'actions never touch the visit counter');
  }
  assert.equal(applyVenueAction('neon-room', emptyVenueState(), 'pitch', { day: 1 }), null);
  assert.equal(applyVenueAction('unknown', emptyVenueState(), 'set', { day: 1 }), null);
  const untouched = emptyVenueState();
  applyVenueAction('neon-room', untouched, 'set', { day: 1 });
  assert.equal(untouched.sets, 0, 'input state is not mutated');
  assert.equal(applyVenueAction('neon-room', emptyVenueState(), 'set', { day: 3, hour: 12 }), null, 'closed rooms do not pay');
});

test('venue activity payouts require an in-game day', () => {
  assert.equal(applyVenueAction('the-vault', emptyVenueState(), 'pitch'), null, 'missing day refuses payment');
  assert.equal(applyVenueAction('the-vault', emptyVenueState(), 'pitch', { day: null }), null);
  assert.equal(applyVenueAction('the-vault', emptyVenueState(), 'pitch', { day: '' }), null);
  assert.ok(applyVenueAction('the-vault', emptyVenueState(), 'pitch', { day: 1 }), 'a real day pays');
});

test('visits increment without resetting activity counters', () => {
  const first = markVenueVisit(emptyVenueState());
  assert.equal(first.visits, 1);
  const withSet = applyVenueAction('neon-room', first, 'set', { day: 1 }).state;
  const second = markVenueVisit(withSet);
  assert.equal(second.visits, 2);
  assert.equal(second.sets, 1);
  assert.equal(markVenueVisit(undefined).visits, 1);
});

test('room state reads through saves, including empty and missing slots', () => {
  assert.deepEqual(readVenueState(null, 'neon-room'), emptyVenueState());
  const created = createCareerSave({ profile: { id: 'p1', name: 'Test', careerId: 'artist', careerLabel: 'Artist' } });
  assert.deepEqual(created.save.world.venues, {});

  const store = memoryStore();
  writeSave(created.save, store);
  const loaded = loadSave('slot-1', store);
  assert.deepEqual(loaded.save.world.venues, {});

  const played = applyVenueAction('the-vault', emptyVenueState(), 'pitch', { day: 2 }).state;
  const updated = { ...loaded.save, world: { ...loaded.save.world, venues: { 'the-vault': played } } };
  writeSave(updated, store);
  const reread = loadSave('slot-1', store);
  assert.equal(readVenueState(reread.save, 'the-vault').deals, 1);
  assert.equal(readVenueState(reread.save, 'the-vault').lastActivityDay, 2);
  assert.equal(readVenueState(reread.save, 'the-vault').lastOutcome.action, 'pitch');
  assert.deepEqual(readVenueState(reread.save, 'neon-room'), emptyVenueState());
});

test('venue schedules wrap midnight and gate the paid shift', () => {
  const neon = venueById('neon-room');
  assert.equal(isVenueOpen(neon, 22), true);
  assert.equal(isVenueOpen(neon, 4), true);
  assert.equal(isVenueOpen(neon, 5), false);
  assert.equal(isVenueOpen(neon, 15), false);
  assert.equal(isVenueOpen(venueById('vega-casting'), 9), true);
  assert.equal(isVenueOpen(venueById('vega-casting'), 18), false);
  assert.match(venueHoursLabel(neon), /^\d{2}:00 – \d{2}:00$/);

  const open = applyVenueShift('neon-room', undefined, { day: 3, hour: 23 });
  assert.equal(open.state.shifts, 1);
  assert.equal(open.state.lastShiftDay, 3);
  assert.equal(open.cash, neon.shift.pay);
  assert.equal(applyVenueShift('neon-room', open.state, { day: 3, hour: 23 }), null, 'one shift per day');
  assert.ok(applyVenueShift('neon-room', open.state, { day: 4, hour: 2 }), 'open after midnight');
  assert.equal(applyVenueShift('neon-room', open.state, { day: 9, hour: 12 }), null, 'closed at noon');
});
