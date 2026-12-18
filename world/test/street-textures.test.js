/**
 * Street PBR textures must resolve relative to the page, not the domain root.
 * The absolute form shipped to GitHub Pages for two batches and 404'd there,
 * which is invisible locally because the dev server sits at the root.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { STREET_TEXTURES, streetTextureUrl } from '../src/world/game/street-kit.js';

test('every street texture resolves relative to the deployed page', () => {
  for (const [key, files] of Object.entries(STREET_TEXTURES)) {
    for (const file of Object.values(files)) {
      const url = streetTextureUrl(file);
      assert.ok(!url.startsWith('/'), `${key}/${file} is root-absolute: ${url}`);
      assert.ok(url.endsWith(`/assets/2026/web/${file}`), `${key}/${file} → ${url}`);
    }
  }
});

test('the asphalt set the ground and carriageway use is complete', () => {
  const asphalt = STREET_TEXTURES.asphalt;
  assert.ok(asphalt.map && asphalt.normal && asphalt.rough && asphalt.ao);
  assert.match(streetTextureUrl(asphalt.map), /^\.\/assets\/2026\/web\/asphalt_02_diff_1k\.jpg$/);
});
