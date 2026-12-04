import test from 'node:test';
import assert from 'node:assert/strict';
import { studioAssetUrl } from '../src/world/game/studio-showcase.js';

test('studio showcase asset URLs resolve against the active page', () => {
  assert.equal(
    studioAssetUrl('studio-monolith-pc.glb', 'https://game.example/world/'),
    'https://game.example/world/assets/studio/studio-monolith-pc.glb',
  );
});

test('studio showcase asset URLs use a safe base when a test document has no base URI', () => {
  assert.equal(
    studioAssetUrl('studio-monolith-mobile.glb', ''),
    'http://localhost/assets/studio/studio-monolith-mobile.glb',
  );
});
