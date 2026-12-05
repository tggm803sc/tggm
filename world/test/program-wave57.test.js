/** Wave 57 — selection history, game settings and run checkpoints. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSelectionHistory } from '../src/core/selection-history.js';
import { GAME_SETTINGS_DEFAULT, normaliseGameSettings } from '../src/game/game-settings.js';
import { createCheckpoint } from '../src/game/checkpoint.js';

test('W1-45 selection history records, steps and truncates forward entries', () => {
  const a = { name: 'A' };
  const b = { name: 'B' };
  const c = { name: 'C' };
  const history = createSelectionHistory(3);
  history.record([a]);
  history.record([b]);
  history.record([b]);
  assert.equal(history.canBack, true);
  assert.deepEqual(history.back(), [a]);
  assert.equal(history.canForward, true);
  assert.deepEqual(history.forward(), [b]);
  assert.deepEqual(history.back(), [a]);
  history.record([c]);
  assert.equal(history.canForward, false);
  assert.deepEqual(history.back(), [a]);
  history.reset();
  assert.equal(history.canBack, false);
});

test('W1-45 selection history keeps the newest bounded entries', () => {
  const history = createSelectionHistory(2);
  [1, 2, 3, 4].forEach((id) => history.record([{ id }]));
  assert.deepEqual(history.back(), [{ id: 3 }]);
  assert.deepEqual(history.back(), [{ id: 2 }]);
  assert.equal(history.back(), null);
});

test('W5-21 game settings clamp sensitivity and default hints to on', () => {
  assert.deepEqual(normaliseGameSettings(), GAME_SETTINGS_DEFAULT);
  assert.equal(normaliseGameSettings({ lookSensitivity: 9 }).lookSensitivity, 2);
  assert.equal(normaliseGameSettings({ lookSensitivity: 0 }).lookSensitivity, 0.4);
  assert.equal(normaliseGameSettings({ lookSensitivity: 'nope' }).lookSensitivity, 1);
  assert.deepEqual(normaliseGameSettings({ showHints: false, sound: false }), { lookSensitivity: 1, showHints: false, sound: false });
});

test('W5-10 checkpoints normalise run state and reject missing positions', () => {
  const checkpoint = createCheckpoint({
    position: [2, 1.25, -3],
    score: 400.4,
    collected: 2.2,
    total: 6,
    time: 12.34,
    won: true,
    visible: [true, false, 1],
  });
  assert.deepEqual(checkpoint, {
    position: [2, 1.25, -3],
    score: 400,
    collected: 2,
    total: 6,
    time: 12.34,
    won: true,
    visible: [true, false, true],
  });
  assert.equal(createCheckpoint({}), null);
});
