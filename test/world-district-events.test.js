import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CAST_VENUES,
  SELF_DRESSED_VENUES,
  castSpots,
  eventSignature,
  planEventDressing,
  QUEUE_LENGTH,
} from '../src/world/game/district-events.js';
import {
  AUTHORED_CHARACTERS,
  CHARACTER_LOD,
  characterLodFor,
} from '../src/world/game/character-catalog.js';
import { VENUES } from '../src/world/venues.js';

const event = (venueId, label = 'SUPPORT · NIGHT 1 · 400 INSIDE') => ({
  venueId,
  venueName: venueId,
  label,
  entrance: VENUES.find((venue) => venue.id === venueId)?.entrance || null,
});

test('the Crown keeps its own queue and marquee', () => {
  assert.ok(SELF_DRESSED_VENUES.includes('the-crown'));
  const plan = planEventDressing([event('the-crown'), event('neon-room')]);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].venueId, 'neon-room', 'no second queue is stacked on The Crown');
});

test('a booking dresses the pavement outside the door it belongs to', () => {
  const plan = planEventDressing([event('neon-room')])[0];
  assert.equal(plan.queue.length, QUEUE_LENGTH);
  const entrance = VENUES.find((venue) => venue.id === 'neon-room').entrance;
  plan.queue.forEach((person) => {
    assert.ok(person.x < entrance.x, 'the queue stands off the door, not inside it');
    assert.ok(Math.abs(person.z - entrance.z) <= QUEUE_LENGTH * 0.95, 'and along the facade');
    assert.ok(Number.isFinite(person.heading));
  });
  assert.ok(plan.sign.y > 4, 'the marquee sits above the door');
  assert.equal(Math.abs(plan.sign.rotationY), Math.PI / 2, 'the marquee faces the pavement on an x-facing door');
});

test('the street only rebuilds when the night actually changes', () => {
  const first = eventSignature([event('neon-room')]);
  assert.equal(first, eventSignature([event('neon-room')]));
  assert.notEqual(first, eventSignature([event('neon-room', 'HEADLINER · NIGHT 2 · 900 INSIDE')]));
  assert.notEqual(first, eventSignature([event('neon-room'), event('the-vault')]));
  assert.equal(eventSignature([]), '');
});

test('the authored cast walks every bookable frontage', () => {
  const spots = castSpots(VENUES);
  assert.equal(spots.length, CAST_VENUES.length);
  spots.forEach((spot) => {
    const venue = VENUES.find((entry) => entry.id === spot.venueId);
    assert.ok(venue, 'every cast spot belongs to a real venue');
    assert.equal(typeof spot.dirX, 'number');
    const distance = Math.hypot(spot.x - venue.entrance.x, spot.z - venue.entrance.z);
    assert.ok(distance > 2 && distance < 5, 'the cast walks on the outer pavement, clear of the queue');
  });
});

test('LOD hands off from authored to procedural to nothing', () => {
  assert.deepEqual(
    CHARACTER_LOD.map((step) => step.level),
    ['authored', 'proxy', 'hidden'],
  );
  assert.equal(characterLodFor(0), 'authored');
  assert.equal(characterLodFor(15.9), 'authored');
  assert.equal(characterLodFor(16), 'proxy');
  assert.equal(characterLodFor(41), 'proxy');
  assert.equal(characterLodFor(42), 'hidden');
});

test('every authored character carries its license, credit and gaps', () => {
  const ids = Object.keys(AUTHORED_CHARACTERS);
  assert.ok(ids.length > 0);
  ids.forEach((id) => {
    const entry = AUTHORED_CHARACTERS[id];
    assert.match(entry.license, /CC-BY|CC0|MIT/);
    assert.match(entry.credit, /Cesium|Khronos/i);
    assert.match(entry.source, /^https:\/\//);
    assert.ok(entry.gaps.length > 0, 'the catalogue states what the asset still lacks');
    assert.ok(entry.clips >= 1);
  });
});
