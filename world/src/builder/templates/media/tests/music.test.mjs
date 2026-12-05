import test from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, activeTracks, createPattern, density, loadPattern, mixReport, noteFrequency, savePattern, toggleStep, transportStep } from '../src/music.js';

test('pattern has four tracks and sixteen steps', () => {
  const pattern = createPattern();
  assert.equal(Object.keys(pattern).length, 4);
  Object.values(pattern).forEach((steps) => assert.equal(steps.length, STEPS));
});

test('toggling a step flips only that cell', () => {
  const pattern = createPattern();
  const next = toggleStep(pattern, 'kick', 1);
  assert.equal(next.kick[1], 1);
  assert.equal(pattern.kick[1], 0);
  assert.equal(next.bass[1], pattern.bass[1]);
});

test('density and mix report stay bounded', () => {
  const pattern = createPattern();
  const value = density(pattern);
  assert.ok(value > 0 && value < 100);
  const report = mixReport(pattern, 999);
  assert.equal(report.bpm, 220);
});

test('transport advances and wraps at sixteen steps', () => {
  assert.equal(transportStep(15, 0, 120).step, 15);
  assert.equal(transportStep(15, 125, 120).step, 0);
  assert.ok(transportStep(15, 2000, 120).step < STEPS);
});

test('notes are tuned from A4', () => {
  assert.equal(Math.round(noteFrequency(69)), 440);
  assert.ok(noteFrequency(72) > 440);
  assert.ok(activeTracks(createPattern(), 0).length > 0);
});

test('saved patterns survive a reload and reject malformed data', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const pattern = createPattern();
  assert.equal(savePattern(storage, pattern, 132), true);
  const loaded = loadPattern(storage);
  assert.equal(loaded.bpm, 132);
  assert.deepEqual(loaded.pattern, pattern);
  storage.setItem('tgg-media-__PROJECT_SLUG__', '{broken');
  assert.equal(loadPattern(storage), null);
});
