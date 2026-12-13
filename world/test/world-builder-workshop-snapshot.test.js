import test from 'node:test';
import assert from 'node:assert/strict';
import { addAsset, emptyLibrary, loadLibrary, makeRecord, persistLibrary } from '../src/world/builder/library.js';
import { createWorkshopReviewLibrary, readWorkshopSnapshot } from '../src/world/builder/workshop-snapshot.js';

const payload = { mode: 'primitive', primitive: 'sphere',
  transform: { scale: 1.6, lift: 0.5, rotateY: 1.2 },
  material: { id: 'custom', baseColor: '#316bc8', roughness: 0.3, metalness: 0.2, opacity: 1 },
};

test('the Workshop reads the established library format and reconstructs primitive, transform and PBR data after reload', () => {
  const saved = addAsset(emptyLibrary(), makeRecord({ name: 'Sphere', payload })).library;
  const map = new Map();
  const storage = { setItem: (key, value) => map.set(key, value), getItem: key => map.get(key) ?? null };
  assert.equal(persistLibrary(storage, saved), true);
  const [asset] = loadLibrary(storage).assets;
  const scene = readWorkshopSnapshot(asset.payload);
  assert.equal(scene.primitive, payload.primitive);
  assert.deepEqual(scene.transform, payload.transform);
  assert.equal(scene.material.baseColor, '#316bc8');
  assert.equal(scene.material.roughness, 0.3);
  scene.transform.lift = 2;
  assert.equal(asset.payload.transform.lift, 0.5);
});

test('unsupported, out-of-range and malformed snapshots are not reopened as substitute models', () => {
  for (const data of [null, {}, { ...payload, mode: 'imported' }, { ...payload, mode: 'rig' },
    { ...payload, primitive: 'unknown' }, { ...payload, transform: { ...payload.transform, scale: 12 } },
    { ...payload, transform: { ...payload.transform, lift: '1' } }, { ...payload, material: [] }]) {
    assert.equal(readWorkshopSnapshot(data), null);
  }
});


test('review export shares just the saved primitive revision, without private notes/history or approval', () => {
  const asset = { id: 'asset-prop-review', version: 4, name: 'Sphere', kind: 'prop',
    approvedForWorld: true, versions: [{version: 3, note: 'private'}],
    provenance: {creator: 'private'}, payload: {...payload, sourcePath: 'private'} };
  const raw = createWorkshopReviewLibrary(asset);
  const result = JSON.parse(raw);
  assert.equal(result.format, 'tgg.world.builder.library.v1');
  assert.equal(result.schemaVersion, 1);
  assert.equal(result.assets.length, 1);
  assert.equal(result.assets[0].id, asset.id);
  assert.equal(result.assets[0].version, 4);
  assert.equal(result.assets[0].approvedForWorld, false);
  assert.deepEqual(result.assets[0].versions, []);
  assert.deepEqual(result.assets[0].payload.transform, payload.transform);
  assert.equal(result.assets[0].payload.material.baseColor, payload.material.baseColor);
  assert.doesNotMatch(raw, /private/);
  assert.equal(createWorkshopReviewLibrary({...asset, version: 0}), null);
  assert.equal(createWorkshopReviewLibrary({...asset, id: '../path'}), null);
});
