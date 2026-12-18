/**
 * Wave 56 — catalog search, autosave interval, FreeBuff detection,
 * multiple spawn points and 3D pickup checks.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterLibraryAssets } from '../src/assets/catalog.js';
import { autosaveDelayMs, autosaveIntervalSeconds } from '../src/core/autosave-settings.js';
import { detectFreeBuffHost, freeBuffHostLabel } from '../src/integrations/freebuff-host.js';
import {
  activeSpawnIndex,
  activeSpawnPoint,
  configuredSpawn,
  normaliseSpawnPoints,
} from '../src/game/spawn-config.js';
import { pickupDistance } from '../src/game/pickup-distance.js';

test('W1-39 cross-project search includes provenance and kind', () => {
  const items = [
    { name: 'Nova', kind: 'character', tags: ['cast'], provenance: { source: 'pack', projectName: 'Pilot' } },
    { name: 'Crystal', kind: 'object', tags: [], provenance: { source: 'studio', projectName: 'Night Stage' } },
  ];
  assert.deepEqual(filterLibraryAssets(items, { query: 'pilot' }).map((a) => a.name), ['Nova']);
  assert.deepEqual(filterLibraryAssets(items, { query: 'night stage' }).map((a) => a.name), ['Crystal']);
  assert.deepEqual(filterLibraryAssets(items, { query: 'character' }).map((a) => a.name), ['Nova']);
  assert.deepEqual(filterLibraryAssets(items, { query: 'pack' }).map((a) => a.name), ['Nova']);
});

test('W1-42 autosave interval is bounded and converted to milliseconds', () => {
  assert.equal(autosaveIntervalSeconds(2), 2);
  assert.equal(autosaveIntervalSeconds(0.1), 0.5);
  assert.equal(autosaveIntervalSeconds(999), 60);
  assert.equal(autosaveIntervalSeconds('nope'), 1);
  assert.equal(autosaveDelayMs(2), 2000);
  assert.equal(autosaveDelayMs(0.5), 500);
});

test('W4-45 FreeBuff host detection reads bridge identity and globals', () => {
  const byGlobal = detectFreeBuffHost({ globals: ['TGG', 'FreeBuff'] });
  assert.equal(byGlobal.detected, true);
  assert.equal(byGlobal.source, 'global');
  assert.deepEqual(byGlobal.globals, ['FreeBuff']);
  const byBridge = detectFreeBuffHost({ host: { id: 'freebuff-host', name: 'FreeBuff Desktop', version: '2.1', capabilities: ['save'] } });
  assert.equal(byBridge.detected, true);
  assert.equal(byBridge.source, 'bridge');
  assert.equal(byBridge.capabilities, 1);
  assert.match(freeBuffHostLabel(byBridge), /FreeBuff Desktop v2\.1 \(bridge\)/);
  assert.equal(detectFreeBuffHost({ globals: ['TGG'] }).detected, false);
  assert.equal(freeBuffHostLabel({ detected: false }), 'FreeBuff host: not detected');
});

test('W5-09 spawn point lists stay bounded and select an active point', () => {
  const points = normaliseSpawnPoints([
    { name: ' Entrance ', spawn: [1, 2, 3] },
    { name: '', position: [4, 5, 6] },
    { name: 'Broken', spawn: ['x', 0, 0] },
  ]);
  assert.deepEqual(points, [
    { name: 'Entrance', spawn: [1, 2, 3] },
    { name: 'Spawn 2', spawn: [4, 5, 6] },
  ]);
  assert.equal(activeSpawnIndex({ spawns: points, spawnIndex: 1 }), 1);
  assert.equal(activeSpawnIndex({ spawns: points, spawnIndex: 99 }), 1);
  assert.deepEqual(activeSpawnPoint({ spawns: points, spawnIndex: 1 }), { name: 'Spawn 2', spawn: [4, 5, 6], index: 1 });
  assert.deepEqual(configuredSpawn({ spawns: points, spawnIndex: 0 }), [1, 2, 3]);
  assert.deepEqual(configuredSpawn({ spawn: [7, 8, 9] }), [7, 8, 9], 'legacy single spawns still work');
  assert.equal(normaliseSpawnPoints(Array.from({ length: 20 }, () => ({ spawn: [0, 0, 0] }))).length, 8);
});

test('W5-13 pickup checks use all three axes', () => {
  assert.equal(pickupDistance({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }), 5);
  assert.equal(pickupDistance({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 2 }), 2);
  assert.equal(pickupDistance({ x: 0, y: 0, z: 0 }, { x: 1, y: 2, z: 2 }), 3);
});
