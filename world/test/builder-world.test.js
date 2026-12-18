import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PROJECT_TYPES, SPATIAL_ROLES } from '../src/builder/catalog.js';
import { buildPlan } from '../src/builder/planner.js';
import {
  TERRAIN_PRESETS,
  addAssetReference,
  addPlacement,
  addSculptStroke,
  assetUsage,
  clearSculptStrokes,
  createWorldDocument,
  deletePlacement,
  duplicatePlacement,
  movePlacement,
  normalizePlacement,
  normalizeWorldDocument,
  placementBounds,
  rotatePlacement,
  scalePlacement,
  undoSculptStroke,
  validatePlacement,
  validateWorldDocument,
} from '../src/builder/templates/immersive/src/world-document.js';
import { alignPlacement, buildTerrainGrid, clampToTerrain, heightAt, sampleTerrainSurface, spawnPoint, terrainSettings } from '../src/builder/templates/immersive/src/terrain.js';
import { createWorldStore } from '../src/builder/templates/immersive/src/world-store.js';
import {
  CHARACTER_FORMAT,
  CHARACTER_REFERENCE_FORMAT,
  createCharacterReference,
  validateCharacterDocument,
  validateCharacterReference,
} from '../src/builder/contracts/character-document.js';

const fixture = JSON.parse(await readFile(new URL('./fixtures/phase4/project-types.json', import.meta.url), 'utf8'));
const additions = JSON.parse(await readFile(new URL('./fixtures/phase4/phase4-additions.json', import.meta.url), 'utf8'));
const addedPaths = new Set(Object.values(additions.families).flatMap((family) => family.files.map((file) => file.path)));

// Minimal in-memory IndexedDB so the durable path is exercised without a
// browser. It supports exactly the calls the world store makes.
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

function buildFixturePlan(entry) {
  return buildPlan({
    brief: entry.brief,
    projectId: `phase4-fixture-${entry.id}`,
    projectTypeId: entry.id,
    dimension: entry.dimensions[0],
    deviceId: 'auto',
    now: 0,
  });
}

function applyAdditions(entry) {
  const rules = additions.families[entry.family]?.files || [];
  const files = [...entry.files];
  for (const rule of rules) {
    const after = files.indexOf(rule.after);
    if (after < 0) throw new Error(`Addition ${rule.path} is anchored to missing file ${rule.after}.`);
    files.splice(after + 1, 0, rule.path);
  }
  return files;
}

function normalizePlan(entry) {
  const plan = buildFixturePlan(entry);
  return {
    id: plan.projectType.id,
    label: plan.projectType.label,
    family: plan.projectType.family,
    dimensions: [...plan.projectType.dimensions],
    technology: plan.projectType.tech,
    brief: plan.brief,
    dimension: plan.dimension,
    qualityId: plan.qualityId,
    requirements: plan.requirements.map(({ id, required }) => ({ id, required })),
    files: Object.keys(plan.files),
    tasks: plan.tasks.map(({ id, order, phase, ownerId, dependencies }) => ({ id, order, phase, ownerId, dependencies: [...dependencies] })),
    team: plan.assignment.team.map((member) => member.id),
    lead: plan.assignment.lead.id,
    reviewer: plan.assignment.reviewer.id,
  };
}

test('Phase 4.0 preserves the unmodified 1b740b3 plan baseline separately from its additions', () => {
  assert.equal(fixture.version, 1);
  assert.equal(fixture.baseline, '1b740b3');
  assert.equal(additions.version, 1);
  assert.equal(additions.baseline, fixture.baseline);
  assert.equal(fixture.projectTypes.length, 13);
  assert.deepEqual(PROJECT_TYPES.map((type) => type.id), fixture.projectTypes.map((entry) => entry.id));
  assert.deepEqual(Object.keys(additions.families), ['immersive']);
  assert.equal(additions.families.immersive.files.length, 8);
  assert.deepEqual(additions.families.immersive.files.map((file) => file.path), [...addedPaths]);
  for (const entry of fixture.projectTypes) {
    const current = normalizePlan(entry);
    const baselineProjection = { ...current, files: current.files.filter((path) => !addedPaths.has(path)) };
    assert.deepEqual(baselineProjection, entry, `${entry.id} drifted from the frozen 1b740b3 baseline`);
    assert.equal(entry.tasks.length, 17);
    assert.deepEqual(entry.tasks.map((task) => task.order), Array.from({ length: 17 }, (_, index) => index + 1));
    for (const path of addedPaths) assert.ok(!entry.files.includes(path), `${entry.id} baseline leaked Phase 4 addition ${path}`);
  }
  assert.equal(SPATIAL_ROLES.length, 13);
});

test('Phase 4.0 additions reconstruct the current plan without changing the baseline', () => {
  for (const entry of fixture.projectTypes) {
    const plan = buildFixturePlan(entry);
    const expected = applyAdditions(entry);
    assert.deepEqual(Object.keys(plan.files), expected, `${entry.id} plan files differ from baseline plus Phase 4 additions`);
    const rules = additions.families[entry.family]?.files || [];
    for (const rule of rules) assert.equal(plan.files[rule.path], rule.owner, `${rule.path} owner drifted`);
  }
});

test('world documents are versioned, validated and normalized without mutating input', () => {
  const input = { name: 'Fixture world', seed: 42, terrain: { preset: 'valley', size: 80, segments: 32, height: 12 } };
  const document = createWorldDocument(input, { now: 10 });
  assert.equal(document.format, 'tgg-world');
  assert.equal(document.version, 1);
  assert.equal(document.terrain.preset, 'valley');
  assert.equal(document.terrain.seed, 42);
  assert.equal(validateWorldDocument(document).ok, true);
  assert.equal(validateWorldDocument({ ...document, terrain: { ...document.terrain, seed: 7 } }).ok, false);
  assert.equal(validateWorldDocument({ ...document, version: 2 }).ok, false);
  assert.equal(validateWorldDocument({ ...document, terrain: { ...document.terrain, preset: 'moon' } }).ok, false);
  assert.equal(input.terrain.size, 80);
  const clamped = normalizeWorldDocument({ ...document, seed: -2, terrain: { ...document.terrain, size: 5000, segments: 999 } }, { now: 10 });
  assert.equal(clamped.seed, 0);
  assert.equal(clamped.terrain.size, 300);
  assert.equal(clamped.terrain.segments, 128);
  assert.equal(Object.keys(TERRAIN_PRESETS).length, 4);
});

test('terrain generation is deterministic, seeded and bounded', () => {
  const settings = terrainSettings({ preset: 'rolling-hills', seed: 9, size: 100, segments: 24, height: 8 });
  assert.equal(heightAt(settings, 12, -4), heightAt(settings, 12, -4));
  assert.notEqual(heightAt(settings, 12, -4), heightAt({ ...settings, seed: 10 }, 12, -4));
  const grid = buildTerrainGrid(settings);
  assert.equal(grid.vertices, 625);
  assert.equal(grid.triangles, 1152);
  assert.equal(grid.positions.length, 625 * 3);
  assert.equal(grid.indices.length, 1152 * 3);
  assert.equal(grid.settings.size, 100);
  assert.ok(grid.positions.every(Number.isFinite));
});

test('the world seed is carried by terrain settings instead of falling back to the default', () => {
  const world = createWorldDocument({ name: 'Seeded world', seed: 99, terrain: { preset: 'rolling-hills', size: 120, segments: 32, height: 8 } }, { now: 10 });
  assert.equal(world.terrain.seed, 99);
  assert.equal(terrainSettings(world.terrain).seed, 99);
  assert.equal(terrainSettings(world).seed, 99);
  assert.equal(heightAt(world.terrain, 12, -4), heightAt({ ...world.terrain, seed: 99 }, 12, -4));
  assert.notEqual(heightAt(world.terrain, 12, -4), heightAt({ ...world.terrain, seed: 7 }, 12, -4));
  // A legacy v1 document without terrain.seed still loads and is normalized.
  const legacyTerrain = { preset: 'valley', size: 120, segments: 32, height: 8 };
  assert.equal(validateWorldDocument({ ...world, terrain: legacyTerrain }).ok, true);
  assert.equal(normalizeWorldDocument({ ...world, terrain: legacyTerrain }, { now: 10 }).terrain.seed, 99);
});

test('surface sampling follows the rendered triangles, not the analytic field', () => {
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
    assert.equal(sample.slope.degrees, (Math.atan(Math.hypot(sample.slope.dx, sample.slope.dz)) * 180) / Math.PI);
    differences.push(Math.abs(sample.y - heightAt(settings, x, z)));
  }
  assert.ok(differences.some((value) => value > 1e-3), 'the sampler must diverge from the analytic field inside a cell');
  const outside = sampleTerrainSurface(settings, 999, -999);
  assert.equal(outside.x, grid.half);
  assert.equal(outside.z, -grid.half);
  assert.equal(outside.inside, false);
});

test('placement contracts reject missing assets, bad transforms, out-of-bounds points and duplicate ids', () => {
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
  assert.deepEqual(placementBounds(world), { half: 50, size: 100, minY: 0, maxY: 60 });
  const car = { id: 'car-1', kind: 'vehicle', assetId: 'car-glb', name: 'Car', x: 10, y: 2, z: -6, rotationY: 0.4, scale: 1.5, collisionRadius: 1.2 };
  assert.equal(validatePlacement(world, car).ok, true);
  assert.equal(validatePlacement(world, { ...car, assetId: null }).ok, false, 'a vehicle needs an asset');
  assert.equal(validatePlacement(world, { ...car, assetId: 'missing' }).ok, false, 'unknown asset ids are rejected');
  assert.equal(validatePlacement(world, { ...car, assetId: 'city-bed' }).ok, false, 'audio cannot back a vehicle');
  assert.equal(validatePlacement(world, { ...car, kind: 'character', assetId: 'nova-rig' }).ok, true);
  assert.equal(validatePlacement(world, { ...car, kind: 'road', assetId: null }).ok, true, 'procedural roads need no asset');
  assert.equal(validatePlacement(world, { ...car, x: 200 }).ok, false);
  assert.equal(validatePlacement(world, { ...car, z: -51 }).ok, false);
  assert.equal(validatePlacement(world, { ...car, y: 61 }).ok, false, 'placements stay inside the sculptable height band');
  assert.equal(validatePlacement(world, { ...car, y: -1 }).ok, false);
  assert.equal(validatePlacement(world, { ...car, scale: 0 }).ok, false);
  assert.equal(validatePlacement(world, { ...car, scale: Number.POSITIVE_INFINITY }).ok, false);
  assert.equal(validatePlacement(world, { ...car, rotationY: 20 }).ok, false);
  assert.equal(validatePlacement(world, { ...car, collisionRadius: -1 }).ok, false);
  assert.equal(validatePlacement(world, { ...car, id: '' }).ok, false);
  assert.equal(validatePlacement(world, { ...car, kind: 'moon-base' }).ok, false);

  const placement = normalizePlacement(car, { world });
  assert.equal(Object.hasOwn(placement, 'bytes'), false, 'GLB bytes never enter the world document');
  const placed = { ...world, placements: [placement] };
  assert.equal(validateWorldDocument(placed).ok, true);
  assert.equal(validatePlacement(placed, car).ok, false, 'duplicate placement ids are rejected');
  assert.equal(validateWorldDocument({ ...placed, placements: [...placed.placements, normalizePlacement(car, { index: 1, world })] }).ok, false);

  const clamped = normalizePlacement({ ...car, x: 400, z: -400, y: 90, scale: 1000, collisionRadius: 500 }, { world });
  assert.deepEqual([clamped.x, clamped.z, clamped.y, clamped.scale, clamped.collisionRadius], [50, -50, 60, 100, 50]);
  const defaults = normalizePlacement({ id: 'bare-prop', kind: 'prop', assetId: 'car-glb' }, { world });
  assert.deepEqual([defaults.x, defaults.y, defaults.z, defaults.rotationY, defaults.scale, defaults.collisionRadius], [0, 0, 0, 0, 1, 0]);
});

test('spawn and placement alignment use the rendered triangle and reject bad positions', () => {
  const flat = createWorldDocument({ name: 'Flat world', seed: 3, terrain: { preset: 'flat', size: 80, segments: 16, height: 0 } }, { now: 10 });
  const flatSpawn = spawnPoint(flat);
  assert.equal(flatSpawn.ok, true);
  assert.equal(flatSpawn.spawn.y, 0);
  assert.ok(Math.abs(flatSpawn.spawn.normal.x) < 1e-12 && Math.abs(flatSpawn.spawn.normal.y - 1) < 1e-12 && Math.abs(flatSpawn.spawn.normal.z) < 1e-12);
  assert.ok(Math.abs(flatSpawn.spawn.orientation.quaternion.w - 1) < 1e-12, 'flat ground keeps the world upright');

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
  assert.deepEqual([spawn.spawn.x, spawn.spawn.z, spawn.spawn.yaw], [12, -4, 0.8]);
  assert.equal(spawn.spawn.y, surface.y, 'spawn height is the sampled triangle');
  assert.ok(Math.abs(spawn.spawn.normal.y - 1) > 1e-6, 'a slope tilts the spawn normal');

  const q = spawn.spawn.orientation.quaternion;
  const rotate = (vector) => {
    const ix = q.w * vector.x + q.y * vector.z - q.z * vector.y;
    const iy = q.w * vector.y + q.z * vector.x - q.x * vector.z;
    const iz = q.w * vector.z + q.x * vector.y - q.y * vector.x;
    const iw = -q.x * vector.x - q.y * vector.y - q.z * vector.z;
    return {
      x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
      y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
      z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x,
    };
  };
  const up = rotate({ x: 0, y: 1, z: 0 });
  assert.ok(Math.abs(up.x - spawn.spawn.normal.x) < 1e-9 && Math.abs(up.y - spawn.spawn.normal.y) < 1e-9 && Math.abs(up.z - spawn.spawn.normal.z) < 1e-9, 'orientation maps local up onto the surface normal');
  assert.ok(Math.abs(Math.hypot(q.x, q.y, q.z, q.w) - 1) < 1e-9);

  assert.equal(spawnPoint(hills, { x: 0, z: 0, lift: 0.5 }).spawn.y, sampleTerrainSurface(hills, 0, 0).y + 0.5);
  assert.equal(spawnPoint(hills, { x: 51 }).ok, false, 'outside spawns are rejected, not clamped');
  assert.equal(spawnPoint(hills, { x: Number.NaN }).ok, false);
  assert.equal(spawnPoint(hills, { z: '4' }).ok, false, 'non-numeric spawns are rejected');
  const edge = spawnPoint(hills, { x: 50, z: -50 });
  assert.equal(edge.ok, true);
  assert.equal(edge.spawn.y, sampleTerrainSurface(hills, 50, -50).y, 'terrain corners are valid spawns');
  assert.equal(validateWorldDocument({ ...hills, player: { x: 200, z: 0, yaw: 0 } }).ok, false, 'stored spawns outside the terrain are rejected');

  const placement = normalizePlacement({ id: 'prop-1', kind: 'prop', assetId: 'car-glb', x: 12, z: -4 }, { world: hills });
  const aligned = alignPlacement(hills, placement);
  assert.equal(aligned.ok, true);
  assert.equal(aligned.placement.y, spawn.spawn.y, 'a placement and the spawn share the same surface');
  assert.equal(validatePlacement(hills, aligned.placement).ok, true);
  assert.equal(alignPlacement(hills, { ...placement, x: 400 }).ok, false);

  const grid = buildTerrainGrid(hills);
  const bx = -grid.half + grid.cell * 4 + grid.cell * 0.5;
  const bz = -grid.half + grid.cell * 6 + grid.cell * 0.5;
  const boundary = sampleTerrainSurface(hills, bx, bz);
  assert.equal(boundary.triangle, 'a-c-b');
  assert.ok(Math.abs(sampleTerrainSurface(hills, bx - 1e-4, bz - 1e-4).y - boundary.y) < 1e-3, 'the diagonal has no height gap');
  assert.ok(Math.abs(sampleTerrainSurface(hills, bx + 1e-4, bz + 1e-4).y - boundary.y) < 1e-3);
  assert.equal(spawnPoint(hills, { x: bx, z: bz }).spawn.y, boundary.y);
  const edgeX = -grid.half + grid.cell * 8;
  assert.ok(Math.abs(sampleTerrainSurface(hills, edgeX, bz).y - sampleTerrainSurface(hills, edgeX - 1e-9, bz).y) < 1e-6, 'cell edges are continuous');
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
  assert.equal(source.ok, true);
  const origin = { x: 10, z: -6, y: source.placement.y };

  let higher = null;
  let lower = null;
  for (let x = -45; x <= 45; x += 5) {
    for (let z = -45; z <= 45; z += 5) {
      if (!higher && ground(x, z) > origin.y + 0.4) higher = { x, z };
      if (!lower && ground(x, z) < origin.y - 0.4) lower = { x, z };
    }
  }
  assert.ok(higher && lower, 'the fixture terrain must vary enough for this test');

  const up = duplicatePlacement(source.world, source.placement.id, { offset: { x: higher.x - origin.x, z: higher.z - origin.z } });
  assert.equal(up.ok, true);
  assert.equal(up.placement.y, ground(higher.x, higher.z), 'a copy follows a higher slope');
  assert.ok(up.placement.y > source.placement.y);

  const down = duplicatePlacement(source.world, source.placement.id, { offset: { x: lower.x - origin.x, z: lower.z - origin.z } });
  assert.equal(down.ok, true);
  assert.equal(down.placement.y, ground(lower.x, lower.z), 'a copy follows a lower slope');
  assert.ok(down.placement.y < source.placement.y);

  const inPlace = duplicatePlacement(source.world, source.placement.id);
  assert.equal(inPlace.ok, true);
  assert.equal(inPlace.placement.y, source.placement.y, 'a zero-offset copy keeps the source height');
  assert.notEqual(inPlace.placement.id, source.placement.id);

  const buried = duplicatePlacement(source.world, source.placement.id, { offset: { x: higher.x - origin.x, z: higher.z - origin.z }, snap: false });
  assert.equal(buried.ok, false, 'keeping the source height on higher ground is rejected');
  const kept = duplicatePlacement(source.world, source.placement.id, { offset: { x: higher.x - origin.x, z: higher.z - origin.z, y: ground(higher.x, higher.z) + 0.5 - origin.y }, snap: false });
  assert.equal(kept.ok, true);
  assert.equal(kept.placement.y, ground(higher.x, higher.z) + 0.5, 'snap: false keeps an explicit copy height');

  assert.equal(duplicatePlacement(source.world, source.placement.id, { offset: { x: 200 } }).ok, false, 'copies outside the terrain are rejected');
  assert.equal(source.world.placements.length, 1);
});

test('placement operations respect the 500-placement world cap', () => {
  const world = createWorldDocument({ name: 'Cap world', seed: 1, terrain: { preset: 'flat', size: 40, segments: 16, height: 0 } }, { now: 10 });
  const road = { kind: 'road', name: 'Road', x: 0, y: 0, z: 0, rotationY: 0, scale: 1, collisionRadius: 0 };
  const full = { ...world, placements: Array.from({ length: 500 }, (_, index) => normalizePlacement({ ...road, id: `road-${index}` }, { world })) };
  assert.equal(validateWorldDocument(full).ok, true);
  assert.equal(addPlacement(full, road).ok, false, 'a 501st placement is rejected');
  assert.equal(duplicatePlacement(full, 'road-0').ok, false, 'duplication cannot exceed the cap');
  assert.equal(full.placements.length, 500);
  const nearly = { ...world, placements: full.placements.slice(0, 499) };
  assert.equal(addPlacement(nearly, road).ok, true, 'the 500th placement is allowed');
  assert.equal(duplicatePlacement(nearly, 'road-0').ok, true);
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
  assert.equal(added.world.placements.length, 1);
  assert.equal(world.placements.length, 0, 'add must not mutate the input world');
  assert.equal(JSON.stringify(world), frozen);
  assert.equal(added.placement.y, sampleTerrainSurface(world, 10, -6).y, 'add snaps y to the rendered surface');
  assert.equal(car.y, 2, 'add must not mutate its input');
  const id = added.placement.id;
  assert.ok(id);

  const moved = movePlacement(added.world, id, { x: 12, z: 4 });
  assert.equal(moved.ok, true);
  assert.deepEqual([moved.placement.id, moved.placement.x, moved.placement.z], [id, 12, 4]);
  assert.equal(moved.placement.y, sampleTerrainSurface(moved.world, 12, 4).y, 'move re-snaps y to the rendered surface');
  assert.equal(added.world.placements[0].x, 10, 'move must not mutate the source world');
  const raisedY = sampleTerrainSurface(world, 10, -6).y + 0.5;
  const raised = addPlacement(world, { ...car, y: raisedY }, { snap: false });
  assert.equal(raised.ok, true, 'an explicit height can be kept');
  assert.equal(raised.placement.y, raisedY);
  assert.equal(addPlacement(world, { ...car, y: sampleTerrainSurface(world, 10, -6).y - 1 }, { snap: false }).ok, false, 'an explicit height under the terrain is rejected');
  assert.equal(movePlacement(added.world, id, { y: sampleTerrainSurface(world, 10, -6).y - 1 }, { snap: false }).ok, false, 'a move under the terrain is rejected');
  assert.equal(movePlacement(added.world, 'missing', { x: 1 }).ok, false);
  assert.equal(movePlacement(added.world, id, {}).ok, false, 'a move needs a coordinate');

  const rotated = rotatePlacement(moved.world, id, Math.PI / 2);
  assert.equal(rotated.ok, true);
  assert.equal(rotated.placement.rotationY, Math.PI / 2);
  assert.equal(rotated.placement.id, id);
  assert.equal(rotatePlacement(moved.world, id, 20).ok, false);

  const scaled = scalePlacement(rotated.world, id, 2.5);
  assert.equal(scaled.ok, true);
  assert.equal(scaled.placement.scale, 2.5);
  assert.equal(scaled.placement.id, id);
  assert.equal(scalePlacement(rotated.world, id, 0).ok, false);
  assert.equal(scalePlacement(rotated.world, id, '2').ok, false, 'string scales are rejected, not coerced');

  const duplicate = duplicatePlacement(scaled.world, id, { offset: { x: 4 } });
  assert.equal(duplicate.ok, true);
  assert.notEqual(duplicate.placement.id, id, 'duplicates get a genuinely new id');
  assert.equal(duplicate.placement.x, 16);
  assert.equal(duplicate.world.placements.length, 2);
  assert.equal(duplicate.world.placements[0].id, id, 'existing ids stay stable');
  const duplicateAgain = duplicatePlacement(duplicate.world, id);
  assert.equal(duplicateAgain.ok, true);
  assert.notEqual(duplicateAgain.placement.id, duplicate.placement.id);
  assert.equal(duplicateAgain.world.placements.length, 3);
  assert.equal(duplicatePlacement(duplicate.world, id, { id }).ok, false, 'duplicates cannot reuse an id');
  assert.equal(duplicatePlacement(duplicate.world, id, { offset: { x: 100 } }).ok, false, 'out-of-bounds duplicates are rejected');

  const deleted = deletePlacement(duplicateAgain.world, id);
  assert.equal(deleted.ok, true);
  assert.equal(deleted.world.placements.some((placement) => placement.id === id), false);
  assert.equal(deleted.world.placements.length, 2);
  assert.equal(duplicateAgain.world.placements.length, 3, 'delete must not mutate the source world');
  assert.equal(deletePlacement(world, 'missing').ok, false);

  assert.equal(addPlacement(world, { ...car, assetId: 'missing' }).ok, false);
  assert.equal(addPlacement(world, { kind: 'prop', x: 0, y: 0, z: 0, rotationY: 0, scale: 1, collisionRadius: 0 }).ok, false);
  assert.equal(addPlacement(world, { ...car, x: 400 }).ok, false, 'out-of-bounds submissions are rejected, not clamped');
  assert.equal(addPlacement(added.world, { ...car, id }).ok, false, 'duplicate ids are rejected');
  assert.equal(added.world.placements.length, 1);
  assert.equal(world.placements.length, 0);
  const auto = addPlacement(world, { ...car, id: undefined });
  assert.equal(auto.ok, true);
  assert.notEqual(auto.placement.id, undefined);
});

test('IndexedDB failures do not poison later saves and data round-trips', async () => {
  const factory = fakeIndexedDB({ failures: 1 });
  const store = createWorldStore({ slug: 'idb-world', indexedDB: factory, localStorage: null, now: () => 100 });
  const document = createWorldDocument({ name: 'IDB world', seed: 55, terrain: { preset: 'valley', size: 90, segments: 24, height: 9 } }, { now: 100 });

  const failed = await store.save(document);
  assert.equal(failed.ok, false, 'the first open fails with no fallback available');
  assert.equal(factory.stats.opens, 1);

  const retried = await store.save(document);
  assert.equal(retried.ok, true, 'a later save retries instead of reusing the rejection');
  assert.equal(retried.backend, 'indexeddb');
  assert.equal(factory.stats.opens, 2);

  const again = await store.save(document);
  assert.equal(again.backend, 'indexeddb');
  assert.equal(factory.stats.opens, 2, 'a successful connection is reused');

  const loaded = await store.load();
  assert.equal(loaded.ok, true);
  assert.equal(loaded.backend, 'indexeddb');
  assert.equal(loaded.document.seed, 55);
  assert.equal(loaded.document.terrain.preset, 'valley');

  const asset = await store.saveAsset({ id: 'idb-asset', name: 'Asset', kind: 'glb', bytes: new Uint8Array([4, 5, 6]) });
  assert.equal(asset.backend, 'indexeddb');
  assert.deepEqual([...(await store.loadAsset({ id: 'idb-asset' })).asset.bytes], [4, 5, 6]);
});

test('IndexedDB cleanup deletes only unreferenced asset records', async () => {
  const factory = fakeIndexedDB();
  const store = createWorldStore({ slug: 'idb-clean', indexedDB: factory, localStorage: null, now: () => 100 });
  await store.save(createWorldDocument({ name: 'Clean world', seed: 1, assets: [{ id: 'kept-glb', kind: 'glb', name: 'Kept' }] }, { now: 100 }));
  await store.saveAsset({ id: 'kept-glb', name: 'Kept', kind: 'glb', bytes: new Uint8Array([1]) });
  await store.saveAsset({ id: 'orphan-glb', name: 'Orphan', kind: 'glb', bytes: new Uint8Array([2]) });
  const scan = await store.findOrphanAssets();
  assert.deepEqual(scan.orphans.map((asset) => asset.assetId), ['orphan-glb']);
  assert.deepEqual((await store.pruneAssets()).removed, ['orphan-glb']);
  assert.equal((await store.loadAsset({ id: 'orphan-glb' })).ok, false);
  assert.equal((await store.loadAsset({ id: 'kept-glb' })).ok, true);
});

test('a failed IndexedDB open falls back to localStorage and later recovers', async () => {
  const storage = memoryStorage();
  const factory = fakeIndexedDB({ failures: 1 });
  const store = createWorldStore({ slug: 'fallback-world', indexedDB: factory, localStorage: storage, now: () => 100 });
  const document = createWorldDocument({ name: 'Fallback world', seed: 8 }, { now: 100 });
  const first = await store.save(document);
  assert.equal(first.ok, true);
  assert.equal(first.backend, 'localstorage', 'the save still succeeds through the fallback');
  const second = await store.save(document);
  assert.equal(second.ok, true);
  assert.equal(second.backend, 'indexeddb', 'the next attempt recovers the durable store');
});

test('asset cleanup keeps assets referenced by any world and removes only orphans', async () => {
  const storage = memoryStorage();
  const first = createWorldStore({ slug: 'world-a', indexedDB: null, localStorage: storage, now: () => 100 });
  const second = createWorldStore({ slug: 'world-b', indexedDB: null, localStorage: storage, now: () => 100 });
  const base = createWorldDocument({
    name: 'World A',
    seed: 1,
    terrain: { preset: 'flat', size: 60, segments: 16, height: 0 },
    assets: [{ id: 'shared-glb', kind: 'glb', name: 'Shared' }, { id: 'only-a', kind: 'glb', name: 'A' }],
  }, { now: 100 });
  const placed = addPlacement(base, { kind: 'prop', assetId: 'shared-glb', x: 0, z: 0 });
  assert.equal(placed.ok, true);
  assert.equal((await first.save(placed.world)).ok, true);
  assert.equal((await second.save(createWorldDocument({
    name: 'World B',
    seed: 2,
    assets: [{ id: 'shared-glb', kind: 'glb', name: 'Shared' }, { id: 'only-b', kind: 'glb', name: 'B' }],
  }, { now: 100 }))).ok, true);
  for (const [store, id] of [[first, 'shared-glb'], [second, 'shared-glb'], [first, 'only-a'], [second, 'only-b'], [first, 'orphan-glb']]) {
    assert.equal((await store.saveAsset({ id, name: id, kind: 'glb', bytes: new Uint8Array([1, 2, 3]) })).ok, true);
  }

  const scan = await first.findOrphanAssets();
  assert.equal(scan.ok, true);
  assert.deepEqual(scan.orphans.map((asset) => asset.assetId), ['orphan-glb'], 'only unreferenced assets become candidates');
  assert.deepEqual(scan.referenced, ['only-a', 'only-b', 'shared-glb']);
  assert.equal((await first.loadAsset({ id: 'orphan-glb' })).ok, true, 'scanning marks candidates without deleting them');

  const withoutPlacement = deletePlacement(placed.world, placed.placement.id);
  assert.equal((await first.save(withoutPlacement.world, { prune: false })).ok, true);
  assert.equal((await first.loadAsset({ id: 'shared-glb' })).ok, true, 'deleting a placement keeps manifest-referenced assets');

  const pruned = await first.pruneAssets();
  assert.equal(pruned.ok, true);
  assert.deepEqual(pruned.removed, ['orphan-glb']);
  assert.equal((await first.loadAsset({ id: 'orphan-glb' })).ok, false);
  assert.equal((await first.loadAsset({ id: 'shared-glb' })).ok, true);

  const removedWorld = await first.remove();
  assert.equal(removedWorld.ok, true);
  assert.deepEqual(removedWorld.removedAssets, ['only-a'], 'deleting a world releases only its exclusive assets');
  assert.equal((await first.loadAsset({ id: 'shared-glb' })).ok, true, 'a shared asset survives one world deletion');
  assert.equal((await second.loadAsset({ id: 'shared-glb' })).ok, true);
  assert.equal((await second.loadAsset({ id: 'only-b' })).ok, true);
});

test('asset cleanup runs after a successful save and refuses when records are unreadable', async () => {
  const storage = memoryStorage();
  const store = createWorldStore({ slug: 'auto-world', indexedDB: null, localStorage: storage, now: () => 100 });
  await store.saveAsset({ id: 'stale-glb', name: 'Stale', kind: 'glb', bytes: new Uint8Array([1]) });
  const saved = await store.save(createWorldDocument({ name: 'Auto world', seed: 4 }, { now: 100 }));
  assert.equal(saved.ok, true);
  assert.deepEqual(saved.removedAssets, ['stale-glb'], 'a successful save cleans orphaned assets');

  await store.saveAsset({ id: 'fresh-glb', name: 'Fresh', kind: 'glb', bytes: new Uint8Array([2]) });
  const kept = await store.save(createWorldDocument({ name: 'Auto world', seed: 4 }, { now: 100 }), { prune: false });
  assert.equal(kept.removedAssets, undefined);
  assert.equal((await store.loadAsset({ id: 'fresh-glb' })).ok, true);

  storage.setItem('tgg-world:broken-world', '{not json');
  const blocked = await store.pruneAssets();
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /could not be read/);
  assert.equal((await store.loadAsset({ id: 'fresh-glb' })).ok, true, 'unreadable records stop deletion');
});

test('a placed asset survives save, reload and export with its asset reference', async () => {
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
  assert.equal((await store.saveAsset({ id: 'box-glb', name: 'Box', kind: 'glb', bytes: new Uint8Array([1, 2, 3]) })).ok, true);
  const saved = await store.save(placed.world);
  assert.equal(saved.ok, true);
  assert.deepEqual(saved.removedAssets, [], 'the placement asset is referenced, not orphaned');
  const loaded = await store.load();
  assert.equal(loaded.ok, true);
  assert.equal(loaded.document.placements.length, 1);
  const [placement] = loaded.document.placements;
  assert.deepEqual([placement.assetId, placement.x, placement.z, placement.scale], ['box-glb', 4, -2, 1.5]);
  assert.equal(placement.rotationY, Math.PI / 4);
  assert.equal(placement.y, placed.placement.y);
  assert.equal((await store.loadAsset({ id: 'box-glb' })).ok, true);
  const exported = JSON.parse(store.exportJson(loaded.document));
  assert.equal(exported.placements[0].assetId, 'box-glb');
  assert.equal(Object.hasOwn(exported.placements[0], 'bytes'), false, 'export keeps the reference, never the GLB bytes');
});

test('World Lab 4.1 tracks content-hash assets and sculpts through the world contract', () => {
  const world = createWorldDocument({ name: 'Phase 4.1', seed: 8, terrain: { preset: 'rolling-hills', size: 100, segments: 24, height: 8 } }, { now: 100 });
  const entry = { id: `sha256-${'c'.repeat(64)}`, kind: 'glb', name: 'Rock', byteLength: 3, hash: 'c'.repeat(64) };
  const withAsset = addAssetReference(world, entry);
  assert.equal(withAsset.ok, true);
  assert.equal(withAsset.added, true);
  assert.equal(addAssetReference(withAsset.world, { ...entry, name: 'Rock copy' }).added, false, 'the same content hash never adds a second reference');
  const placed = addPlacement(withAsset.world, { kind: 'prop', assetId: entry.id, name: 'Rock', x: 4, z: -2 });
  assert.equal(placed.ok, true);
  assert.deepEqual(assetUsage(placed.world), [{ assetId: entry.id, manifest: true, placements: 1 }]);
  const before = sampleTerrainSurface(placed.world, 4, -2).y;
  const raised = addSculptStroke(placed.world, { brush: 'raise', radius: 8, strength: 0.5, dabs: [{ x: 4, z: -2 }] });
  assert.equal(raised.ok, true);
  assert.ok(sampleTerrainSurface(raised.world, 4, -2).y > before);
  const undone = undoSculptStroke(raised.world);
  assert.equal(undone.ok, true);
  assert.equal(sampleTerrainSurface(undone.world, 4, -2).y, before);
  assert.equal(clearSculptStrokes(raised.world).world.terrain.sculpt.strokes.length, 0);
  assert.equal(validateWorldDocument(raised.world).ok, true, 'a sculpted world is still a valid document');
});

test('the World Lab ships placement controls wired to the validated operations', async () => {
  const html = await readFile(new URL('../src/builder/templates/immersive/world-lab.html', import.meta.url), 'utf8');
  const source = await readFile(new URL('../src/builder/templates/immersive/src/world-lab.js', import.meta.url), 'utf8');
  for (const id of ['asset-list', 'import-asset', 'asset-lab-import', 'placement-list', 'placement-count', 'placement-inspector', 'placement-x', 'placement-z', 'placement-y', 'placement-rotation', 'placement-scale', 'duplicate-placement', 'delete-placement', 'storage-status', 'sculpt-brush', 'sculpt-radius', 'sculpt-strength', 'sculpt-mode', 'undo-sculpt', 'clear-sculpt', 'sculpt-count']) {
    assert.ok(html.includes(`id="${id}"`), `world-lab.html is missing #${id}`);
  }
  for (const brush of ['raise', 'lower', 'smooth']) {
    assert.ok(html.includes(`value="${brush}"`), `world-lab.html is missing the ${brush} brush`);
  }
  for (const operation of ['addPlacement', 'movePlacement', 'rotatePlacement', 'scalePlacement', 'duplicatePlacement', 'deletePlacement', 'addAssetReference', 'assetUsage', 'addSculptStroke', 'undoSculptStroke', 'clearSculptStrokes']) {
    const uses = source.match(new RegExp(`\\b${operation}\\b`, 'g')) || [];
    assert.ok(uses.length >= 2, `world-lab.js imports ${operation} but never calls it`);
  }
  assert.match(source, /assetEntryForBytes/, 'asset imports derive their id from the bytes');
  assert.match(source, /bundleMainBytes/, 'the Asset Lab handoff reads the saved bundle model');
  assert.match(source, /readBundle\(localStorage, ASSET_LAB_KEY\)/, 'the handoff reads the project bundle key');
  assert.match(source, /intersectObject\(terrain\.mesh/, 'sculpt dabs come from a terrain raycast');
  assert.match(source, /addSculptStroke\(world, \{ \.\.\.settings, dabs: \[point\] \}\)/, 'a sculpt drag starts one stroke');
  assert.match(source, /addSculptStroke\(world, \{ \.\.\.sculptDraft\.settings, dabs, id: sculptDraft\.stroke\.id \}\)/, 'a drag extends its single stroke');
  assert.match(source, /parseAsync/, 'the lab must load the real GLB through GLTFLoader');
  assert.match(source, /renderPlacements\(\{ notify: true \}\)/, 'placement edits report the asset result');
  assert.match(source, /requestPersistentStorage/, 'the lab asks for persistent storage');
  assert.match(source, /requestPersistenceAfterSave\(\)/, 'the storage request is wired into the save path');
  for (const label of ['Persistent storage granted', 'Best-effort storage', 'Storage status unavailable']) {
    assert.ok(source.includes(label), `world-lab.js is missing the storage label "${label}"`);
  }
});

test('world saves and asset references round-trip through the local fallback', async () => {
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
  assert.equal(store.importJson('{broken').ok, false);
  assert.equal((await store.loadAsset({ id: 'missing' })).ok, false);
});

test('the portable character boundary accepts the existing character format', () => {
  const document = {
    format: CHARACTER_FORMAT,
    version: 1,
    name: 'Nova',
    params: { name: 'Nova', height: 1.78, face: {} },
    pose: { quat: { Hips: [0, 0, 0, 1] }, pos: {} },
    rig: { version: 1, bones: [{ name: 'Hips' }], boneCount: 19 },
  };
  assert.equal(validateCharacterDocument(document).ok, true);
  assert.equal(validateCharacterDocument({ ...document, format: 'wrong' }).ok, false);
  const reference = createCharacterReference({ id: 'npc-1', name: 'Nova', assetId: 'nova-glb', clips: ['Idle'], rig: document.rig });
  assert.equal(reference.format, CHARACTER_REFERENCE_FORMAT);
  assert.equal(validateCharacterReference(reference).ok, true);
  assert.equal(validateCharacterReference({ ...reference, version: 99 }).ok, false);
});
