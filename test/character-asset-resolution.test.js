import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { CHARACTER_ASSET_URLS, CHARACTER_CLIP_URLS } from '../src/world/game/characters.js';
import { PLAYER_IDENTITY_OPTIONS, resolvePlayerIdentity } from '../src/world/game/identity-library.js';

test('all four selectable premade outfits resolve to real bundled GLB files', () => {
  const expected = ['male-suit', 'female-suit', 'male-hoodie', 'female-punk'];
  for (const id of expected) {
    const url = CHARACTER_ASSET_URLS[id];
    assert.ok(url, `missing static Vite asset URL for ${id}`);
    const path = fileURLToPath(url);
    assert.ok(existsSync(path), `premade avatar file is missing: ${id}`);
    const bytes = readFileSync(path);
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF', `${id} is not a GLB file`);
    assert.ok(bytes.length > 100_000, `${id} is unexpectedly small`);
  }
});

test('shared premade-character animation library is present and is a GLB', () => {
  const path = fileURLToPath(CHARACTER_CLIP_URLS.cast);
  assert.ok(existsSync(path));
  assert.equal(readFileSync(path).toString('ascii', 0, 4), 'glTF');
});

test('the creator does not offer the not-yet-shipped TGG Humanoid placeholder', () => {
  assert.ok(!PLAYER_IDENTITY_OPTIONS.some((entry) => entry.id === 'tgg-humanoid-base'));
  assert.equal(resolvePlayerIdentity({ identityId: 'tgg-humanoid-base' }).id, 'casual-man-cc0');
});
