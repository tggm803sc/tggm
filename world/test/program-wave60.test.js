/** Wave 55 — collectible respawn, interaction prompts and game quality. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectAuthoredPickups, resetCollectibles } from '../src/game/collectible-run.js';
import { pickupPrompt } from '../src/game/interaction-prompt.js';
import { gameQuality, gameQualitySettings } from '../src/game/game-profile.js';

test('W5-14 every Play run makes authored collectibles visible again', () => {
  const pickups = [
    { visible: false, userData: { gameTag: 'pickup', gameRespawnAt: 4 } },
    { visible: true, userData: { gameTag: 'pickup' } },
  ];
  assert.equal(resetCollectibles(pickups), pickups);
  assert.deepEqual(pickups.map((pickup) => pickup.visible), [true, true]);
  assert.equal(pickups[0].userData.gameRespawnAt, 0);
  assert.deepEqual(resetCollectibles(null), []);
});

test('W5-14 pickup discovery includes hidden authored pickups and skips props', () => {
  const hidden = { visible: false, userData: { gameTag: 'pickup' } };
  const prop = { visible: true, userData: {} };
  const root = {
    traverse(visit) {
      visit(hidden);
      visit(prop);
      visit(hidden);
    },
  };
  assert.deepEqual(collectAuthoredPickups(root), [hidden]);
  assert.equal(hidden.visible, true);
});

test('W5-16 interaction prompt reports the nearest visible pickup in range', () => {
  const near = { visible: true, position: { x: 2, y: 0, z: 0 } };
  const nearer = { visible: true, position: [1, 0, 0] };
  const hidden = { visible: false, position: [0.1, 0, 0] };
  const prompt = pickupPrompt([near, hidden, nearer], [0, 0, 0], { range: 6 });
  assert.equal(prompt.object, nearer);
  assert.equal(prompt.distance, 1);
  assert.equal(prompt.text, 'Signal node · 1.0 m');
  assert.equal(pickupPrompt([near], [0, 0, 0], { range: 1.5 }), null);
  assert.equal(pickupPrompt([], [0, 0, 0]), null);
});

test('W5-24 standalone quality picks a mobile profile from touch or width', () => {
  assert.equal(gameQuality({ touch: true, width: 1440 }), 'mobile');
  assert.equal(gameQuality({ touch: false, width: 390 }), 'mobile');
  assert.equal(gameQuality({ touch: false, width: 1280 }), 'desktop');
  assert.deepEqual(gameQualitySettings('mobile'), {
    profile: 'mobile',
    pixelRatio: 1.25,
    antialias: false,
    shadows: false,
  });
  assert.deepEqual(gameQualitySettings('desktop'), {
    profile: 'desktop',
    pixelRatio: 2,
    antialias: true,
    shadows: true,
  });
});
