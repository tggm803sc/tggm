import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TERRAIN_PRESETS,
  addPlacement,
  createWorldDocument,
  deletePlacement,
  duplicatePlacement,
  movePlacement,
  normalizePlacement,
  normalizeWorldDocument,
  placementBounds,
  rotatePlacement,
  scalePlacement,
  validatePlacement,
  validateWorldDocument,
} from '../src/world-document.js';
import { alignPlacement, buildTerrainGrid, clampToTerrain, heightAt, sampleTerrainSurface, spawnPoint, terrainSettings } from '../src/terrain.js';
import { createWorldStore, requestPersistentStorage } from '../src/world-store.js';

// Minimal in-memory IndexedDB for the durable path: only the calls the world
// store makes are implemented, and `failures` forces the first N opens to fail.
function fakeIndexedDB({ failures = 0 } = {}) {
  const databases = new Map();
  const stats = { opens: 0, failures };
  function database(name, version) {
    const stores = new Map();
    return {
      name,
      version,
      objectStoreNames: { contains: (store) => stores.has(store) },
      createObjectStore: (store) => {
        stores.set(store, new Map());
        return { name: store };
      },
      transaction: (storeName) => {
        if (!stores.has(storeName)) throw new Error(`Missing object store ${storeName}`);
        const data = stores.get(storeName);
        const work = [];
        const transaction = { error: null, oncomplete: null, onerror: null, onabort: null };
        const request = (operation) => {
          const handle = { result: undefined, error: null, onsuccess: null, onerror: null };
          work.push(() => {
            try {
              handle.result = operation();
              handle.onsuccess?.({ target: handle });
            } catch (error) {
              handle.error = error;
              handle.onerror?.({ target: handle });
            }
          });
          return handle;
        };
        const objectStore = {
          put: (value) => request(() => {
            data.set(value.id, structuredClone(value));
            return value.id;
          }),
          get: (key) => request(() => (data.has(key) ? structuredClone(data.get(key)) : undefined)),
          getAll: () => request(() => [...data.values()].map((value) => structuredClone(value))),
          delete: (key) => request(() => data.delete(key)),
        };
        transaction.objectStore = () => objectStore;
        queueMicrotask(() => {
          for (const step of work) step();
          transaction.oncomplete?.();
        });
        return transaction;
      },
    };
  }
  return {
    stats,
    open(name, version) {
      stats.opens += 1;
      const handle = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
      queueMicrotask(() => {
        if (stats.opens <= stats.failures) {
          handle.error = new Error('IndexedDB open failed.');
          handle.onerror?.({ target: handle });
          return;
        }
        let db = databases.get(name);
        if (!db) {
          db = database(name, version);
          databases.set(name, db);
          handle.result = db;
          handle.onupgradeneeded?.({ target: handle });
        }
        handle.result = db;
        handle.onsuccess?.({ target: handle });
      });
      return handle;
    },
  };
}

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    key: (index) => [...values.keys()][index] ?? null,
    get length() {
      return values.size;
    },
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

test('the world seed is carried by terrain settings instead of the default', () => {
  const world = createWorldDocument({ name: 'Seeded world', seed: 99, terrain: { preset: 'rolling-hills', size: 120, segments: 32, height: 8 } }, { now: 10 });
  assert.equal(world.terrain.seed, 99);
  assert.equal(terrainSettings(world.terrain).seed, 99);
  assert.equal(heightAt(world.terrain, 12, -4), heightAt({ ...world.terrain, seed: 99 }, 12, -4));
  assert.notEqual(heightAt(world.terrain, 12, -4), heightAt({ ...world.terrain, seed: 7 }, 12, -4));
  assert.equal(validateWorldDocument({ ...world, terrain: { ...world.terrain, seed: 7 } }).ok, false);
  const legacyTerrain = { preset: 'valley', size: 120, segments: 32, height: 8 };
  assert.equal(validateWorldDocument({ ...world, terrain: legacyTerrain }).ok, true);
  assert.equal(normalizeWorldDocument({ ...world, terrain: legacyTerrain }, { now: 10 }).terrain.seed, 99);
});

test('surface sampling follows the triangles the mesh draws', () => {
  const settings = terrainSettings({ preset: 'rolling-hills', seed: 21, size: 100, segments: 24, height: 10 });
  const grid = buildTerrainGrid(settings);
  for (const [ix, iz] of [[0, 0], [3, 5], [24, 24], [9, 2]]) {
    const index = iz * grid.row + ix;
    const sample = sampleTerrainSurface(settings, grid.positions[index * 3], grid.positions[index * 3 + 2]);
    // Buffer heights are Float32; sampling is Float64, so agreement is bounded
    // by the buffer's own precision rather than bit equality.
    const bufferY = grid.positions[index * 3 + 1];
    assert.ok(Math.abs(sample.y - bufferY) <= 1e-5, `vertex ${ix},${iz} must sit on the mesh (${sample.y} vs ${bufferY})`);
  }
  const differences = [];
  for (const [u, v] of [[0.3, 0.2], [0.15, 0.15], [0.6, 0.3], [0.45, 0.45]]) {
    const x = -grid.half + grid.cell * 4 + grid.cell * u;
    const z = -grid.half + grid.cell * 6 + grid.cell * v;
    const sample = sampleTerrainSurface(settings, x, z);
    assert.equal(sample.triangle, u + v <= 1 ? 'a-c-b' : 'b-c-d');
    assert.equal(clampToTerrain(settings, x, z).y, sample.y);
    assert.ok(Math.abs(Math.hypot(sample.normal.x, sample.normal.y, sample.normal.z) - 1) < 1e-9);
    differences.push(Math.abs(sample.y - heightAt(settings, x, z)));
  }
  assert.ok(differences.some((value) => value > 1e-3), 'the sampler must diverge from the analytic field inside a cell');
  const outside = sampleTerrainSurface(settings, 999, -999);
  assert.equal(outside.x, grid.half);
  assert.equal(outside.z, -grid.half);
  assert.equal(outside.inside, false);
});

test('placements require compatible assets, valid transforms, in-bounds points and unique ids', () => {
  const world = createWorldDocument({
    name: 'Placement world',
    seed: 5,
    terrain: { preset: 'rolling-hills', size: 100, segments: 32, height: 8 },
    assets: [
      { id: 'car-glb', kind: 'glb', name: 'Car' },
      { id: 'nova-rig', kind: 'character', name: 'Nova' },
      { id: 'city-bed', kind: 'audio', name: 'City bed' },
    ],
  }, { now: 10 });
  assert.deepEqual(placementBounds(world), { half: 50, size: 100, minY: 0, maxY: 8 });
  const car = { id: 'car-1', kind: 'vehicle', assetId: 'car-glb', name: 'Car', x: 10, y: 2, z: -6, rotationY: 0.4, scale: 1.5, collisionRadius: 1.2 };
  assert.equal(validatePlacement(world, car).ok, true);
  assert.equal(validatePlacement(world, { ...car, assetId: null }).ok, false);
  assert.equal(validatePlacement(world, { ...car, assetId: 'missing' }).ok, false);
  assert.equal(validatePlacement(world, { ...car, assetId: 'city-bed' }).ok, false);
  assert.equal(validatePlacement(world, { ...car, kind: 'character', assetId: 'nova-rig' }).ok, true);
  assert.equal(validatePlacement(world, { ...car, kind: 'road', assetId: null }).ok, true);
  assert.equal(validatePlacement(world, { ...car, x: 200 }).ok, false);
  assert.equal(validatePlacement(world, { ...car, y: 9 }).ok, false);
  assert.equal(validatePlacement(world, { ...car, scale: 0 }).ok, false);
  assert.equal(validatePlacement(world, { ...car, rotationY: 20 }).ok, false);

  const placement = normalizePlacement(car, { world });
  assert.equal(Object.hasOwn(placement, 'bytes'), false);
  const placed = { ...world, placements: [placement] };
  assert.equal(validateWorldDocument(placed).ok, true);
  assert.equal(validatePlacement(placed, car).ok, false);
  const clamped = normalizePlacement({ ...car, x: 400, z: -400, y: 90, scale: 1000, collisionRadius: 500 }, { world });
  assert.deepEqual([clamped.x, clamped.z, clamped.y, clamped.scale, clamped.collisionRadius], [50, -50, 8, 100, 50]);
});

test('spawn and placement alignment sit on the rendered triangle', () => {
  const flat = createWorldDocument({ name: 'Flat world', seed: 3, terrain: { preset: 'flat', size: 80, segments: 16, height: 0 } }, { now: 10 });
  const flatSpawn = spawnPoint(flat);
  assert.equal(flatSpawn.ok, true);
  assert.equal(flatSpawn.spawn.y, 0);
  assert.ok(Math.abs(flatSpawn.spawn.orientation.quaternion.w - 1) < 1e-12);

  const hills = createWorldDocument({
    name: 'Hills world',
    seed: 5,
    terrain: { preset: 'rolling-hills', size: 100, segments: 32, height: 8 },
    player: { x: 12, z: -4, yaw: 0.8 },
    assets: [{ id: 'car-glb', kind: 'glb', name: 'Car' }],
  }, { now: 10 });
  const surface = sampleTerrainSurface(hills, 12, -4);
  const spawn = spawnPoint(hills);
  assert.equal(spawn.ok, true);
  assert.equal(spawn.spawn.y, surface.y);
  assert.ok(Math.abs(spawn.spawn.normal.y - 1) > 1e-6);
  assert.equal(spawnPoint(hills, { x: 0, z: 0, lift: 0.5 }).spawn.y, sampleTerrainSurface(hills, 0, 0).y + 0.5);
  assert.equal(spawnPoint(hills, { x: 51 }).ok, false);
  assert.equal(spawnPoint(hills, { z: '4' }).ok, false);
  assert.equal(validateWorldDocument({ ...hills, player: { x: 200, z: 0, yaw: 0 } }).ok, false);

  const placement = normalizePlacement({ id: 'prop-1', kind: 'prop', assetId: 'car-glb', x: 12, z: -4 }, { world: hills });
  const aligned = alignPlacement(hills, placement);
  assert.equal(aligned.ok, true);
  assert.equal(aligned.placement.y, spawn.spawn.y);
  assert.equal(validatePlacement(hills, aligned.placement).ok, true);
  assert.equal(alignPlacement(hills, { ...placement, x: 400 }).ok, false);

  const grid = buildTerrainGrid(hills);
  const bx = -grid.half + grid.cell * 4 + grid.cell * 0.5;
  const bz = -grid.half + grid.cell * 6 + grid.cell * 0.5;
  const boundary = sampleTerrainSurface(hills, bx, bz);
  assert.ok(Math.abs(sampleTerrainSurface(hills, bx + 1e-4, bz + 1e-4).y - boundary.y) < 1e-3);
  const edgeX = -grid.half + grid.cell * 8;
  assert.ok(Math.abs(sampleTerrainSurface(hills, edgeX, bz).y - sampleTerrainSurface(hills, edgeX - 1e-9, bz).y) < 1e-6);
});

test('duplicating a placement snaps the copy onto its new terrain', () => {
  const world = createWorldDocument({
    name: 'Duplicate world',
    seed: 5,
    terrain: { preset: 'rolling-hills', size: 100, segments: 32, height: 8 },
    assets: [{ id: 'car-glb', kind: 'glb', name: 'Car' }],
  }, { now: 10 });
  const ground = (x, z) => sampleTerrainSurface(world, x, z).y;
  const source = addPlacement(world, { kind: 'vehicle', assetId: 'car-glb', x: 10, z: -6 });
  const origin = { x: 10, z: -6, y: source.placement.y };
  let higher = null;
  let lower = null;
  for (let x = -45; x <= 45; x += 5) {
    for (let z = -45; z <= 45; z += 5) {
      if (!higher && ground(x, z) > origin.y + 0.4) higher = { x, z };
      if (!lower && ground(x, z) < origin.y - 0.4) lower = { x, z };
    }
  }
  assert.ok(higher && lower);
  const up = duplicatePlacement(source.world, source.placement.id, { offset: { x: higher.x - origin.x, z: higher.z - origin.z } });
  assert.equal(up.ok, true);
  assert.equal(up.placement.y, ground(higher.x, higher.z));
  const down = duplicatePlacement(source.world, source.placement.id, { offset: { x: lower.x - origin.x, z: lower.z - origin.z } });
  assert.equal(down.ok, true);
  assert.equal(down.placement.y, ground(lower.x, lower.z));
  const inPlace = duplicatePlacement(source.world, source.placement.id);
  assert.equal(inPlace.placement.y, source.placement.y);
  const buried = duplicatePlacement(source.world, source.placement.id, { offset: { x: higher.x - origin.x, z: higher.z - origin.z }, snap: false });
  assert.equal(buried.ok, false);
  const kept = duplicatePlacement(source.world, source.placement.id, { offset: { x: higher.x - origin.x, z: higher.z - origin.z, y: ground(higher.x, higher.z) + 0.5 - origin.y }, snap: false });
  assert.equal(kept.ok, true);
  assert.equal(kept.placement.y, ground(higher.x, higher.z) + 0.5);
  assert.equal(duplicatePlacement(source.world, source.placement.id, { offset: { x: 200 } }).ok, false);
});

test('placement operations respect the 500-placement world cap', () => {
  const world = createWorldDocument({ name: 'Cap world', seed: 1, terrain: { preset: 'flat', size: 40, segments: 16, height: 0 } }, { now: 10 });
  const road = { kind: 'road', name: 'Road', x: 0, y: 0, z: 0, rotationY: 0, scale: 1, collisionRadius: 0 };
  const full = { ...world, placements: Array.from({ length: 500 }, (_, index) => normalizePlacement({ ...road, id: `road-${index}` }, { world })) };
  assert.equal(addPlacement(full, road).ok, false);
  assert.equal(duplicatePlacement(full, 'road-0').ok, false);
  const nearly = { ...world, placements: full.placements.slice(0, 499) };
  assert.equal(addPlacement(nearly, road).ok, true);
});

test('placement operations are immutable, validated and keep stable ids', () => {
  const world = createWorldDocument({
    name: 'Operations world',
    seed: 5,
    terrain: { preset: 'rolling-hills', size: 100, segments: 32, height: 8 },
    assets: [{ id: 'car-glb', kind: 'glb', name: 'Car' }],
  }, { now: 10 });
  const frozen = JSON.stringify(world);
  const car = { kind: 'vehicle', assetId: 'car-glb', name: 'Car', x: 10, y: 2, z: -6, rotationY: 0, scale: 1, collisionRadius: 1 };
  const added = addPlacement(world, car);
  assert.equal(added.ok, true);
  assert.equal(JSON.stringify(world), frozen);
  assert.equal(added.placement.y, sampleTerrainSurface(world, 10, -6).y);
  const id = added.placement.id;

  const moved = movePlacement(added.world, id, { x: 12 });
  assert.equal(moved.ok, true);
  assert.deepEqual([moved.placement.id, moved.placement.x], [id, 12]);
  assert.equal(moved.placement.y, sampleTerrainSurface(moved.world, 12, -6).y);
  assert.equal(added.world.placements[0].x, 10, 'move must not mutate the source world');
  assert.equal(addPlacement(world, { ...car, y: sampleTerrainSurface(world, 10, -6).y - 1 }, { snap: false }).ok, false, 'an explicit height under the terrain is rejected');
  assert.equal(movePlacement(added.world, id, { x: 400 }).ok, false, 'out-of-bounds moves are rejected, not clamped');
  assert.equal(movePlacement(added.world, id, {}).ok, false);

  const rotated = rotatePlacement(moved.world, id, Math.PI / 2);
  assert.equal(rotated.ok, true);
  assert.equal(rotated.placement.rotationY, Math.PI / 2);
  assert.equal(rotatePlacement(moved.world, id, 20).ok, false);

  const scaled = scalePlacement(rotated.world, id, 2.5);
  assert.equal(scaled.ok, true);
  assert.equal(scaled.placement.scale, 2.5);
  assert.equal(scalePlacement(rotated.world, id, 0).ok, false);

  const duplicate = duplicatePlacement(scaled.world, id);
  assert.equal(duplicate.ok, true);
  assert.notEqual(duplicate.placement.id, id);
  assert.equal(duplicate.world.placements.length, 2);
  assert.equal(duplicate.world.placements[0].id, id);
  assert.equal(duplicatePlacement(duplicate.world, id, { id }).ok, false);
  assert.equal(duplicatePlacement(duplicate.world, id, { offset: { x: 100 } }).ok, false);

  const deleted = deletePlacement(duplicate.world, id);
  assert.equal(deleted.ok, true);
  assert.equal(deleted.world.placements.length, 1);
  assert.equal(deletePlacement(world, 'missing').ok, false);

  assert.equal(addPlacement(world, { ...car, assetId: 'missing' }).ok, false);
  assert.equal(addPlacement(world, { ...car, x: 400 }).ok, false);
  assert.equal(addPlacement(added.world, { ...car, id }).ok, false);
  assert.equal(world.placements.length, 0);
});

test('a failed IndexedDB open retries and the durable store saves and reloads', async () => {
  const factory = fakeIndexedDB({ failures: 1 });
  const store = createWorldStore({ slug: 'idb-world', indexedDB: factory, localStorage: null, now: () => 100 });
  const document = createWorldDocument({ name: 'IDB world', seed: 55 }, { now: 100 });
  assert.equal((await store.save(document)).ok, false);
  const retried = await store.save(document);
  assert.equal(retried.ok, true);
  assert.equal(retried.backend, 'indexeddb');
  assert.equal(factory.stats.opens, 2);
  assert.equal((await store.save(document)).backend, 'indexeddb');
  assert.equal(factory.stats.opens, 2, 'a working connection is reused');
  const loaded = await store.load();
  assert.equal(loaded.ok, true);
  assert.equal(loaded.document.seed, 55);
  await store.saveAsset({ id: 'idb-asset', name: 'Asset', kind: 'glb', bytes: new Uint8Array([4, 5, 6]) });
  assert.deepEqual([...(await store.loadAsset({ id: 'idb-asset' })).asset.bytes], [4, 5, 6]);
});

test('a placed asset saves and reloads with its placement intact', async () => {
  const storage = memoryStorage();
  const store = createWorldStore({ slug: 'placed-world', indexedDB: null, localStorage: storage, now: () => 100 });
  const world = createWorldDocument({
    name: 'Placed world',
    seed: 5,
    terrain: { preset: 'flat', size: 60, segments: 16, height: 0 },
    assets: [{ id: 'box-glb', kind: 'glb', name: 'Box' }],
  }, { now: 100 });
  const placed = addPlacement(world, { kind: 'prop', assetId: 'box-glb', name: 'Box', x: 4, z: -2, rotationY: Math.PI / 4, scale: 1.5 });
  assert.equal(placed.ok, true);
  await store.saveAsset({ id: 'box-glb', name: 'Box', kind: 'glb', bytes: new Uint8Array([1, 2, 3]) });
  assert.equal((await store.save(placed.world)).ok, true);
  const loaded = await store.load();
  assert.equal(loaded.document.placements.length, 1);
  assert.deepEqual([loaded.document.placements[0].assetId, loaded.document.placements[0].scale], ['box-glb', 1.5]);
  assert.equal((await store.loadAsset({ id: 'box-glb' })).ok, true);
  assert.equal(Object.hasOwn(JSON.parse(store.exportJson(loaded.document)).placements[0], 'bytes'), false);
});

test('asset cleanup keeps shared assets and deletes only orphans', async () => {
  const storage = memoryStorage();
  const first = createWorldStore({ slug: 'world-a', indexedDB: null, localStorage: storage, now: () => 100 });
  const second = createWorldStore({ slug: 'world-b', indexedDB: null, localStorage: storage, now: () => 100 });
  await first.save(createWorldDocument({ name: 'World A', seed: 1, assets: [{ id: 'shared-glb', kind: 'glb', name: 'Shared' }, { id: 'only-a', kind: 'glb', name: 'A' }] }, { now: 100 }));
  await second.save(createWorldDocument({ name: 'World B', seed: 2, assets: [{ id: 'shared-glb', kind: 'glb', name: 'Shared' }, { id: 'only-b', kind: 'glb', name: 'B' }] }, { now: 100 }));
  for (const [store, id] of [[first, 'shared-glb'], [first, 'only-a'], [second, 'only-b'], [first, 'orphan-glb']]) {
    await store.saveAsset({ id, name: id, kind: 'glb', bytes: new Uint8Array([1, 2, 3]) });
  }
  const scan = await first.findOrphanAssets();
  assert.deepEqual(scan.orphans.map((asset) => asset.assetId), ['orphan-glb']);
  assert.equal((await first.loadAsset({ id: 'orphan-glb' })).ok, true);
  const pruned = await first.pruneAssets();
  assert.deepEqual(pruned.removed, ['orphan-glb']);
  assert.equal((await first.loadAsset({ id: 'orphan-glb' })).ok, false);
  assert.equal((await first.loadAsset({ id: 'shared-glb' })).ok, true);
  const removed = await first.remove();
  assert.deepEqual(removed.removedAssets, ['only-a']);
  assert.equal((await first.loadAsset({ id: 'shared-glb' })).ok, true);
  assert.equal((await second.loadAsset({ id: 'only-b' })).ok, true);
  storage.setItem('tgg-world:broken-world', '{not json');
  assert.equal((await second.pruneAssets()).ok, false);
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
  assert.equal(loaded.document.terrain.seed, 77);
  assert.equal(loaded.document.terrain.preset, 'city-basin');
  const asset = await store.saveAsset({ id: 'vehicle-1', name: 'Vehicle', kind: 'glb', bytes: new Uint8Array([1, 2, 3]) });
  assert.equal(asset.ok, true);
  const assetLoaded = await store.loadAsset({ id: 'vehicle-1' });
  assert.deepEqual([...assetLoaded.asset.bytes], [1, 2, 3]);
  const corrupt = store.importJson('{broken');
  assert.equal(corrupt.ok, false);
});

test('persistent storage reports granted, best-effort and unavailable outcomes', async () => {
  assert.deepEqual(await requestPersistentStorage({ storage: { persist: async () => true } }), { status: 'granted' });
  assert.deepEqual(await requestPersistentStorage({ storage: { persist: async () => false } }), { status: 'best-effort' });
  assert.deepEqual(await requestPersistentStorage({ storage: { persist: async () => { throw new Error('blocked'); } } }), { status: 'unavailable' });
  assert.deepEqual(await requestPersistentStorage({ storage: {} }), { status: 'unavailable' });
  assert.deepEqual(await requestPersistentStorage({ storage: null }), { status: 'unavailable' });
});

test('a declined persistence request leaves the save intact', async () => {
  const storage = memoryStorage();
  const store = createWorldStore({ slug: 'declined-world', indexedDB: null, localStorage: storage, now: () => 100 });
  const permission = await requestPersistentStorage({ storage: { persist: async () => false } });
  assert.equal(permission.status, 'best-effort');
  const saved = await store.save(createWorldDocument({ name: 'Declined world', seed: 9 }, { now: 100 }));
  assert.equal(saved.ok, true);
  assert.equal(saved.backend, 'localstorage');
  assert.equal((await store.load()).document.seed, 9);
});
