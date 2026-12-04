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
  CAST_OUTFITS,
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
    assert.ok(entry.credit.length > 8, 'every asset names its author');
    assert.match(entry.source, /^https:\/\//);
    assert.ok(entry.gaps.length > 0, 'the catalogue states what the asset still lacks');
    // tgg-humanoid-base has 0 clips (asset pending); others must have at least 1
    if (id !== 'tgg-humanoid-base') {
      assert.ok(entry.clips >= 1);
    }
  });
});

test('the district cast wears real clothed outfits, not a derived garment shell', async () => {
  const { CAST_OUTFITS } = await import('../src/world/game/character-catalog.js');
  assert.equal(new Set(CAST_OUTFITS).size, CAST_OUTFITS.length, 'no figure repeats an outfit before the set cycles');
  assert.ok(CAST_OUTFITS.length >= 4, 'a frontage shows two different people');
  CAST_OUTFITS.forEach((id) => {
    const entry = AUTHORED_CHARACTERS[id];
    assert.ok(entry, `${id} is catalogued`);
    assert.equal(entry.license, 'CC0-1.0');
    // One library for every outfit; the loader calibrates the root track per rig.
    assert.equal(entry.clipSource, 'cast', 'outfits borrow one shared clip library');
    assert.ok(entry.wear.length > 5, 'the catalogue says what the figure is wearing');
    assert.match(entry.rig, /62 joints/);
    assert.ok(entry.nativeScale, 'the modular outfits are authored at human scale');
    ['idle', 'walk', 'perform', 'talk'].forEach((role) => {
      assert.ok(entry.clipRoles[role], `the cast needs a ${role} clip`);
    });
    assert.equal(entry.clipRoles.perform, 'Dance_Loop');
    assert.ok(entry.gaps.length >= 3, 'the catalogue keeps the honest gaps list');
  });
  // Nothing in the pipeline derives clothing at runtime any more.
  const characters = await import('../src/world/game/characters.js');
  assert.equal(characters.dressBody, undefined);
  assert.equal(characters.garmentShell, undefined);
  // The PBR hero stays catalogued: it is the source of the dance clip and the
  // material reference. Cesium stays as the loader proof.
  assert.ok(AUTHORED_CHARACTERS['quaternius-hero']);
  assert.ok(AUTHORED_CHARACTERS['cesium-man']);
});

test('shared clips are calibrated on the skeleton root, which actually carries the feet', async () => {
  const THREE = await import('three');
  const { liftClipRoot } = await import('../src/world/game/characters.js');
  // The clips animate the pelvis (`Body`), but the feet hang off `Root`; lifting the
  // pelvis leaves them anchored. The calibration therefore shifts `Root.position`.
  const clip = new THREE.AnimationClip('Idle', 1, [
    new THREE.VectorKeyframeTrack('Root.position', [0, 1], [0, 0.2, 0.07, 0, 0.3, 0.07]),
    new THREE.VectorKeyframeTrack('Body.position', [0], [0, 0.83, 0]),
  ]);
  liftClipRoot(clip, 'Root', 0.05);
  const root = clip.tracks.find((track) => track.name === 'Root.position');
  assert.deepEqual(
    Array.from(root.values).map((v) => Math.round(v * 1000) / 1000),
    [0, 0.25, 0.07, 0, 0.35, 0.07],
    'only the root Y moves, and every key moves with it',
  );
  const body = clip.tracks.find((track) => track.name === 'Body.position');
  assert.equal(Math.round(body.values[1] * 1000) / 1000, 0.83, 'the pelvis track is left alone');

  // A rotation-only clip (the retargeted dance) gets a constant root track instead.
  const dance = new THREE.AnimationClip('Dance_Loop', 2, [
    new THREE.VectorKeyframeTrack('Hips.quaternion', [0, 2], [0, 0, 0, 1, 0, 0, 0, 1]),
  ]);
  liftClipRoot(dance, 'Root', 0.03, { x: 0.1, y: 0, z: 0.07 });
  const added = dance.tracks.find((track) => track.name === 'Root.position');
  assert.ok(added, 'a clip with no root translation still gets one');
  assert.deepEqual(Array.from(added.times), [0, 2]);
  assert.deepEqual(
    Array.from(added.values).map((v) => Math.round(v * 1000) / 1000),
    [0.1, 0.03, 0.07, 0.1, 0.03, 0.07],
    'constant rest pose plus the measured lift',
  );
});
