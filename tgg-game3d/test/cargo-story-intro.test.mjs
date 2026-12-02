import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRPORT_CARGO_INTRO_BEATS, RETURN_TO_CITY_TAGLINE } from '../src/cargo-story-intro.js';

test('return-to-city opening preserves the approved five-beat order', () => {
  assert.deepEqual(AIRPORT_CARGO_INTRO_BEATS.map((beat) => beat.title), [
    'The bus door opens',
    'Feet on the curb',
    'The familiar street',
    'An old face passes',
    "Tariq's offer",
  ]);
});

test('the return-to-city tagline and protagonist identity remain canon', () => {
  assert.equal(RETURN_TO_CITY_TAGLINE, "Home wasn't waiting on them. They're the one who's been missing.");
  assert.match(AIRPORT_CARGO_INTRO_BEATS[1].description, /Local/);
  assert.match(AIRPORT_CARGO_INTRO_BEATS[4].description, /Tariq approaches Local with a cargo offer/);
});

test('intro does not invent dialogue or lock Local into a career', () => {
  assert.ok(AIRPORT_CARGO_INTRO_BEATS.every((beat) => !/said:|“|”/.test(beat.description)));
  assert.match(AIRPORT_CARGO_INTRO_BEATS[1].description, /No career is chosen/);
});
