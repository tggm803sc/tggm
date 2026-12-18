/**
 * TGG World — durable delivery storage.
 *
 * The store is exercised through its backend interface, so the same code path is
 * covered with a memory backend and with a backend that fails: what a player
 * gets after a reload, a corrupt record or a full quota is what is pinned here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_RECORD_BYTES,
  RECORD_KEY,
  STORE_FORMAT,
  createDeliveryStore,
  deserialiseDelivery,
  indexedDbBackend,
  memoryBackend,
  serialiseDelivery,
} from '../src/world/builder/delivery-store.js';
import { emptyDelivery } from '../src/world/builder/world-delivery.js';

function deliveryWithOneAsset() {
  return {
    ...emptyDelivery(),
    ledger: {
      format: 'tgg.world.asset-ledger.v1',
      updatedAt: '2026-12-03T10:00:00.000Z',
      assets: {
        'tgg.store.test': {
          current: {
            version: '1.0.abcdef123456',
            name: 'Stored cube',
            packageSha256: 'a'.repeat(64),
            manifestSha256: 'b'.repeat(64),
            triangles: 12,
            license: { status: 'cleared', distributable: true, label: 'TGG-owned' },
          },
          previous: null,
        },
      },
    },
    files: {
      'tgg.store.test/1.0.abcdef123456/source.glb': { kind: 'glb', base64: 'Z2xURg==' },
      'tgg.store.test/1.0.abcdef123456/scene-ref.pc.json': { kind: 'json', text: '{"format":"tgg.world.scene-ref.v1"}' },
    },
  };
}

test('a delivery survives a save and reload with its ledger, licence and bytes', async () => {
  const backend = memoryBackend();
  const store = createDeliveryStore({ backend });
  assert.equal(store.kind, 'memory');

  const saved = await store.save(deliveryWithOneAsset(), { now: '2026-12-03T10:00:00.000Z' });
  assert.equal(saved.ok, true, saved.message);

  const loaded = await store.load();
  assert.equal(loaded.ok, true, loaded.reason);
  const asset = loaded.delivery.ledger.assets['tgg.store.test'];
  assert.equal(asset.current.version, '1.0.abcdef123456');
  assert.equal(asset.current.license.status, 'cleared');
  assert.equal(loaded.delivery.files['tgg.store.test/1.0.abcdef123456/source.glb'].base64, 'Z2xURg==');
  assert.equal(loaded.savedAt, '2026-12-03T10:00:00.000Z');
});

test('a reload into a fresh store instance still finds the asset', async () => {
  const backend = memoryBackend();
  await createDeliveryStore({ backend }).save(deliveryWithOneAsset());
  // A "new session" is a new store over the same backend.
  const reloaded = await createDeliveryStore({ backend }).load();
  assert.equal(reloaded.ok, true);
  assert.deepEqual(Object.keys(reloaded.delivery.ledger.assets), ['tgg.store.test']);
});

test('corrupt stored data answers a reason and an empty delivery', async () => {
  const store = createDeliveryStore({ backend: memoryBackend('{not json') });
  const loaded = await store.load();
  assert.equal(loaded.ok, false);
  assert.match(loaded.reason, /not valid JSON/);
  assert.deepEqual(loaded.delivery.ledger.assets, {});
});

test('a stored record from another format is refused, not half-read', () => {
  const result = deserialiseDelivery(JSON.stringify({ format: 'tgg.something.else', delivery: deliveryWithOneAsset() }));
  assert.equal(result.ok, false);
  assert.match(result.reason, /unknown format/);
  assert.deepEqual(result.delivery.ledger.assets, {});
});

test('an incomplete asset record is refused rather than listed as delivered', () => {
  const broken = deliveryWithOneAsset();
  broken.ledger.assets['tgg.store.test'].current.packageSha256 = undefined;
  const result = deserialiseDelivery(serialiseDelivery(broken));
  assert.equal(result.ok, false);
  assert.match(result.reason, /incomplete/);
});

test('a full quota and an oversized delivery are reported, not thrown', async () => {
  const store = createDeliveryStore({
    backend: {
      kind: 'failing',
      async get() {
        return null;
      },
      async set() {
        const error = new Error('The quota has been exceeded.');
        error.name = 'QuotaExceededError';
        throw error;
      },
      async remove() {},
    },
  });
  const quota = await store.save(deliveryWithOneAsset());
  assert.equal(quota.ok, false);
  assert.equal(quota.error, 'quota');
  assert.match(quota.message, /out of storage/);

  const huge = deliveryWithOneAsset();
  huge.files['tgg.store.test/1.0.abcdef123456/huge.glb'] = { kind: 'glb', base64: 'A'.repeat(MAX_RECORD_BYTES) };
  const tooBig = await createDeliveryStore({ backend: memoryBackend() }).save(huge);
  assert.equal(tooBig.ok, false);
  assert.equal(tooBig.error, 'too_large');
});

test('clearing removes the record, and a host without IndexedDB falls back to memory', async () => {
  const backend = memoryBackend();
  const store = createDeliveryStore({ backend });
  await store.save(deliveryWithOneAsset());
  assert.equal((await store.clear()).ok, true);
  assert.equal((await store.load()).ok, false);

  assert.equal(indexedDbBackend({ indexedDB: undefined }), null);
  const fallback = createDeliveryStore({ indexedDB: undefined });
  assert.equal(fallback.kind, 'memory');
  assert.equal(RECORD_KEY, 'delivery');
  assert.equal(STORE_FORMAT, 'tgg.world.delivery-store.v1');
});
