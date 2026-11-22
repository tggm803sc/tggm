import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TERRAIN_PRESETS,
  createWorldDocument,
  normalizeWorldDocument,
  validateWorldDocument,
} from '../src/world-document.js';
import { buildTerrainGrid, heightAt, terrainSettings } from '../src/terrain.js';
import { createWorldStore } from '../src/world-store.js';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    values,
  };
}

test('world documents are versioned, valid and clamp malformed values', () => {
  const document = createWorldDocument({ name: 'Fixture world', seed: 42, terrain: { preset: 'valley', size: 80, segments: 32, height: 12 } }, { now: 10 });
  assert.equal(document.format, 'tgg-world');
  assert.equal(document.version, 1);
  assert.equal(validateWorldDocument(document).ok, true);
  assert.equal(document.terrain.size, 80);
  assert.equal(Object.keys(TERRAIN_PRESETS).length, 4);
  assert.equal(validateWorldDocument({ ...document, version: 2 }).ok, false);
  const clamped = normalizeWorldDocument({ ...document, seed: -1, terrain: { ...document.terrain, size: 9999 } }, { now: 10 });
  assert.equal(clamped.seed, 0);
  assert.equal(clamped.terrain.size, 300);
});

test('terrain heightfields are deterministic and seed-sensitive', () => {
  const settings = terrainSettings({ preset: 'rolling-hills', seed: 9, size: 100, segments: 24, height: 8 });
  assert.equal(heightAt(settings, 12, -4), heightAt(settings, 12, -4));
  assert.notEqual(heightAt(settings, 12, -4), heightAt({ ...settings, seed: 10 }, 12, -4));
  const grid = buildTerrainGrid(settings);
  assert.equal(grid.vertices, 625);
  assert.equal(grid.triangles, 24 * 24 * 2);
  assert.equal(grid.positions.length, 625 * 3);
  assert.equal(grid.indices.length, 24 * 24 * 6);
  assert.equal(terrainSettings({ preset: 'flat', height: 20 }).preset, 'flat');
});

test('world saves round-trip through the local fallback and reject corrupt docs', async () => {
  const storage = memoryStorage();
  const store = createWorldStore({ slug: 'fixture-world', indexedDB: null, localStorage: storage, now: () => 100 });
  const document = createWorldDocument({ name: 'Saved world', seed: 77, terrain: { preset: 'city-basin', size: 140, segments: 48, height: 5 } }, { now: 100 });
  const saved = await store.save(document);
  assert.equal(saved.ok, true);
  assert.equal(saved.backend, 'localstorage');
  const loaded = await store.load();
  assert.equal(loaded.ok, true);
  assert.equal(loaded.document.seed, 77);
  assert.equal(loaded.document.terrain.preset, 'city-basin');
  const asset = await store.saveAsset({ id: 'vehicle-1', name: 'Vehicle', kind: 'glb', bytes: new Uint8Array([1, 2, 3]) });
  assert.equal(asset.ok, true);
  const assetLoaded = await store.loadAsset({ id: 'vehicle-1' });
  assert.deepEqual([...assetLoaded.asset.bytes], [1, 2, 3]);
  const corrupt = store.importJson('{broken');
  assert.equal(corrupt.ok, false);
});
