import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PROJECT_TYPES, SPATIAL_ROLES } from '../src/builder/catalog.js';
import { buildPlan } from '../src/builder/planner.js';
import {
  TERRAIN_PRESETS,
  createWorldDocument,
  normalizeWorldDocument,
  validateWorldDocument,
} from '../src/builder/templates/immersive/src/world-document.js';
import { buildTerrainGrid, heightAt, terrainSettings } from '../src/builder/templates/immersive/src/terrain.js';
import { createWorldStore } from '../src/builder/templates/immersive/src/world-store.js';
import {
  CHARACTER_FORMAT,
  CHARACTER_REFERENCE_FORMAT,
  createCharacterReference,
  validateCharacterDocument,
  validateCharacterReference,
} from '../src/builder/contracts/character-document.js';

const fixture = JSON.parse(await readFile(new URL('./fixtures/phase4/project-types.json', import.meta.url), 'utf8'));

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    values,
  };
}

function normalizePlan(entry) {
  const plan = buildPlan({
    brief: entry.brief,
    projectId: `phase4-fixture-${entry.id}`,
    projectTypeId: entry.id,
    dimension: entry.dimensions[0],
    deviceId: 'auto',
    now: 0,
  });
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

test('Phase 4.0 freezes every one of the 13 project-type plans', () => {
  assert.equal(fixture.version, 1);
  assert.equal(fixture.baseline, '1b740b3');
  assert.equal(fixture.projectTypes.length, 13);
  assert.deepEqual(PROJECT_TYPES.map((type) => type.id), fixture.projectTypes.map((entry) => entry.id));
  for (const entry of fixture.projectTypes) {
    assert.deepEqual(normalizePlan(entry), entry, `${entry.id} drifted from the frozen baseline`);
    assert.equal(entry.tasks.length, 17);
    assert.deepEqual(entry.tasks.map((task) => task.order), Array.from({ length: 17 }, (_, index) => index + 1));
  }
  assert.equal(SPATIAL_ROLES.length, 13);
});

test('world documents are versioned, validated and normalized without mutating input', () => {
  const input = { name: 'Fixture world', seed: 42, terrain: { preset: 'valley', size: 80, segments: 32, height: 12 } };
  const document = createWorldDocument(input, { now: 10 });
  assert.equal(document.format, 'tgg-world');
  assert.equal(document.version, 1);
  assert.equal(document.terrain.preset, 'valley');
  assert.equal(validateWorldDocument(document).ok, true);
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
