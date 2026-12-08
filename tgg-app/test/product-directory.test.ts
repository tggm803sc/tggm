import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PRODUCTS, PRODUCT_DIRECTORY_VERSION } from '../src/lib/product-directory.ts';

test('product catalog has stable unique identifiers and supported statuses', () => {
  assert.equal(PRODUCT_DIRECTORY_VERSION, 1);
  assert.equal(PRODUCTS.length, 16);
  assert.equal(new Set(PRODUCTS.map(p => p.id)).size, PRODUCTS.length);
  for (const p of PRODUCTS) {
    assert.match(p.id, /^[a-z0-9-]+$/);
    assert.ok(p.name && p.role && p.note);
    assert.ok(['app-route', 'source-located', 'recovery-required'].includes(p.status));
    assert.equal(p.entry_point, p.studio_url);
    if (p.status === 'app-route') {
      assert.match(p.studio_url ?? '', /^\/[a-z0-9-]+$/);
      assert.ok(existsSync(new URL('../src/app' + p.studio_url + '/page.tsx', import.meta.url)), p.id);
    } else {
      assert.equal(p.studio_url, null, p.id);
    }
    if (p.source) assert.ok(existsSync(new URL('../../' + p.source, import.meta.url)), p.id);
  }
});

test('standalone recording and local executables cannot be mistaken for a released browser route', () => {
  for (const id of ['recording-studio','sound-studio','reel-studio','ai-ultra','mic-drop-reels']) {
    const p = PRODUCTS.find(p => p.id === id);
    assert.equal(p?.status, 'recovery-required');
    assert.equal(p?.source, null);
    assert.equal(p?.studio_url, null);
  }
  assert.equal(PRODUCTS.find(p=>p.id==='studio-808')?.studio_url, '/play');
  assert.equal(PRODUCTS.find(p=>p.id==='world')?.studio_url, null);
  assert.equal(PRODUCTS.find(p=>p.id==='cut-studio')?.studio_url, PRODUCTS.find(p=>p.id==='video-studio')?.studio_url);
  assert.doesNotMatch(JSON.stringify(PRODUCTS), /[A-Z]:\\|file:\/\/|\.exe\b|127\.0\.0\.1/i);
});
