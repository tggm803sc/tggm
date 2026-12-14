import assert from 'node:assert/strict';
import test from 'node:test';
import { LAYOUT_VERSIONS_KEY, normalizeLayoutState, listLayoutVersions, getLayoutVersion, putLayoutVersion } from '../game-studio/src/beta-layout-versions.js';

const state = {
  building: { x: -90, z: 900, finish: 'brick' },
  road: { x1: 120, z1: 0, x2: 20, z2: 5 },
};

test('layout versions use only the builder key and cap newest-first entries at ten', () => {
  const storage = new Map();
  const adapter = {
    getItem(key) { assert.equal(key, LAYOUT_VERSIONS_KEY); return storage.get(key); },
    setItem(key, value) { assert.equal(key, LAYOUT_VERSIONS_KEY); storage.set(key, value); },
  };
  for (let i = 0; i < 12; i++) assert.ok(putLayoutVersion(adapter, ' Version '+i+' ', state));
  const entries = listLayoutVersions(adapter);
  assert.equal(entries.length, 10);
  assert.equal(entries[0].label, 'Version 11');
  assert.equal(entries.at(-1).label, 'Version 2');
  assert.equal(new Set(entries.map(item => item.id)).size, 10);
  const found = getLayoutVersion(adapter, entries[0].id);
  assert.deepEqual(found.state, state);
  found.state.building.x = 10;
  assert.deepEqual(getLayoutVersion(adapter, entries[0].id).state, state);
});

test('rejects invalid state, malformed storage and failed writes', () => {
  assert.deepEqual(normalizeLayoutState({building:null, road:null}), {building:null, road:null});
  assert.equal(normalizeLayoutState({building:null}), null);
  assert.equal(normalizeLayoutState({...state, building:{...state.building, x:-91}}), null);
  assert.equal(normalizeLayoutState({...state, road:{...state.road, z2:'5'}}), null);
  assert.equal(normalizeLayoutState({...state, building:{...state.building, finish:'other'}}), null);
  assert.equal(normalizeLayoutState({...state, road:{...state.road, z2:Infinity}}), null);
  const broken = { getItem() { return '{'; }, setItem() { throw new Error('quota'); } };
  assert.deepEqual(listLayoutVersions(broken), []);
  assert.equal(getLayoutVersion(broken, 'unknown'), null);
  assert.equal(putLayoutVersion(broken, 'Layout', state), null);
  assert.equal(putLayoutVersion(broken, '    ', state), null);
});
