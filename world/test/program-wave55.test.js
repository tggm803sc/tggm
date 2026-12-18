/**
 * Wave 55 — library management, project provenance and game spawn/pause.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/core/state.js';
import { setupStudio } from '../test-support/studio-harness.js';
import { applyWorld, serializeWorld } from '../src/core/project.js';
import { sortLibraryAssets } from '../src/assets/catalog.js';
import {
  duplicateAssetDraft,
  normaliseAssetTags,
  parseAssetTags,
  uniqueCopyName,
  validateAssetMetadata,
} from '../src/assets/asset-metadata.js';
import { estimateAssetBytes, formatBytes, libraryQuotaReport } from '../src/assets/library-storage.js';
import { createProjectProvenance, normaliseProjectProvenance } from '../src/core/project-provenance.js';
import { configuredSpawn, normaliseSpawn, spawnLabel } from '../src/game/spawn-config.js';
import { syncSpawnMarker, detachSpawnMarker } from '../src/game/spawn-marker.js';
import { view } from '../src/core/scene.js';
import * as THREE from 'three';
import { tagCollectibleType } from '../src/game/collectible-types.js';

test('W1-29 asset sorting covers newest, oldest, name and kind', () => {
  const items = [
    { name: 'Nova', kind: 'character', createdAt: 30 },
    { name: 'Crystal', kind: 'object', createdAt: 10 },
    { name: 'Stage', kind: 'object', createdAt: 20 },
  ];
  assert.deepEqual(sortLibraryAssets(items, 'newest').map((item) => item.name), ['Nova', 'Stage', 'Crystal']);
  assert.deepEqual(sortLibraryAssets(items, 'oldest').map((item) => item.name), ['Crystal', 'Stage', 'Nova']);
  assert.deepEqual(sortLibraryAssets(items, 'name').map((item) => item.name), ['Crystal', 'Nova', 'Stage']);
  assert.deepEqual(sortLibraryAssets(items, 'kind').map((item) => item.name), ['Nova', 'Crystal', 'Stage']);
  assert.deepEqual(items.map((item) => item.name), ['Nova', 'Crystal', 'Stage'], 'sorting does not mutate the source');
});

test('W1-35 asset names and tags are normalized and validated', () => {
  assert.deepEqual(parseAssetTags(' hero, Hero, glow ,, '), ['hero', 'glow']);
  assert.equal(normaliseAssetTags(Array.from({ length: 20 }, (_, i) => `tag ${i}`)).length, 12);
  assert.deepEqual(validateAssetMetadata({ name: '  Nova   Prime ', tags: ['cast', 'cast', ' hero '] }), {
    ok: true,
    name: 'Nova Prime',
    tags: ['cast', 'hero'],
  });
  assert.equal(validateAssetMetadata({ name: '   ', tags: [] }).ok, false);
  assert.equal(validateAssetMetadata({ name: 'x'.repeat(200) }).name.length, 120);
});

test('W1-36 duplicate drafts get a unique name and an independent payload', () => {
  const source = { name: 'Nova', kind: 'character', payload: { pose: { head: 1 } }, tags: ['cast'], thumb: 'data:x' };
  const items = [{ name: 'Nova' }, { name: 'Nova copy' }];
  assert.equal(uniqueCopyName('Nova', items), 'Nova copy 2');
  const draft = duplicateAssetDraft(source, { items });
  assert.equal(draft.name, 'Nova copy 2');
  assert.equal(draft.kind, 'character');
  assert.equal(draft.payload === source.payload, false);
  draft.payload.pose.head = 2;
  assert.equal(source.payload.pose.head, 1, 'editing the copy cannot mutate the source asset');
});

test('W1-32 library report separates library bytes from the device quota', async () => {
  const items = [
    { id: 'a', name: 'Nova', kind: 'character', tags: ['cast'], payload: { geometry: 'x'.repeat(100) }, thumb: 'data:image/png;base64,x' },
    { id: 'b', name: 'Clip', kind: 'clip', payload: new Blob(['y'.repeat(200)]) },
  ];
  assert.ok(estimateAssetBytes(items[0]) > 100);
  assert.ok(estimateAssetBytes(items[1]) >= 200);
  assert.equal(formatBytes(1024), '1.0 KB');
  const report = await libraryQuotaReport(items, { estimate: async () => ({ usage: 500, quota: 1000 }) });
  assert.equal(report.count, 2);
  assert.equal(report.supported, true);
  assert.equal(report.percent, 50);
  assert.match(report.label, /library · 500 B of 1000 B device quota/);
  const unavailable = await libraryQuotaReport(items, { estimate: async () => { throw new Error('blocked'); } });
  assert.equal(unavailable.supported, false);
  assert.match(unavailable.label, /device quota unavailable/);
});

test('W4-37 project provenance is versioned and survives project round-trip', () => {
  setupStudio();
  app.project.game = { pickupRadius: 2.5, spawn: [1.25, 0.5, -3] };
  const doc = serializeWorld();
  assert.equal(doc.provenance.version, 1);
  assert.equal(doc.provenance.source, 'studio');
  assert.equal(doc.provenance.projectName, app.project.name);
  assert.deepEqual(doc.game.spawn, [1.25, 0.5, -3]);

  const imported = createProjectProvenance({ ...doc.provenance, source: 'pack' });
  assert.equal(normaliseProjectProvenance(imported).source, 'pack');
  assert.equal(normaliseProjectProvenance({ version: 99 }), null);

  applyWorld(doc);
  assert.equal(app.project.provenance.version, 1);
  assert.equal(app.project.provenance.source, 'studio');
  assert.deepEqual(app.project.game.spawn, [1.25, 0.5, -3]);
});

test('W5-15 collectible type survives project serialization', () => {
  setupStudio();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  mesh.name = 'Core Pickup';
  tagCollectibleType(mesh, 'core');
  view.world.add(mesh);

  const doc = serializeWorld();
  const saved = doc.objects.find((object) => object.name === 'Core Pickup');
  assert.equal(saved.meta.collectibleType, 'core');

  applyWorld(doc);
  const restored = view.world.getObjectByName('Core Pickup');
  assert.equal(restored.userData.gameTag, 'pickup');
  assert.equal(restored.userData.collectibleType, 'core');
});

test('W5-08 spawn coordinates are clamped, persisted and readable', () => {
  assert.deepEqual(normaliseSpawn(['1.23456', 0, -2]), [1.235, 0, -2]);
  assert.deepEqual(normaliseSpawn([Infinity, 0, 0], [4, 5, 6]), [4, 5, 6]);
  assert.deepEqual(normaliseSpawn([99999, 0, 0]), [10000, 0, 0]);
  assert.equal(normaliseSpawn(null), null);
  assert.deepEqual(configuredSpawn({ spawn: [2, 3, 4] }), [2, 3, 4]);
  assert.equal(configuredSpawn({}), null);
  assert.equal(spawnLabel([2, 3, 4]), '2.00, 3.00, 4.00');
  assert.match(spawnLabel(null), /Automatic/);
});

test('W5-08 spawn marker follows the configured point and stays out of project data', () => {
  setupStudio();
  const marker = syncSpawnMarker(view.world, [2, 0.5, -1]);
  assert.equal(marker.userData.helper, true);
  assert.deepEqual(marker.position.toArray(), [2, 0.5, -1]);
  assert.equal(view.world.children.includes(marker), true);
  assert.equal(serializeWorld().objects.some((object) => object.name === 'TGG Spawn Marker'), false);
  detachSpawnMarker();
  assert.equal(view.world.children.includes(marker), false);
});
