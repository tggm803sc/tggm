import test from 'node:test';
import assert from 'node:assert/strict';
import { addAsset, emptyLibrary, loadLibrary, makeRecord, persistLibrary } from '../src/world/builder/library.js';
import { readWorkshopSnapshot } from '../src/world/builder/workshop-snapshot.js';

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
