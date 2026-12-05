/**
 * TGG 3D World Builder — shared asset library.
 *
 * The library is the only place a Builder asset exists, so these tests pin the
 * promises the specification makes: edits create versions instead of overwrites,
 * duplicates are independent copies, a broken storage object cannot take the
 * library down, and an asset cannot reach TGG World without explicit approval.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ASSET_KINDS,
  BUILDER_SCHEMA_VERSION,
  LIBRARY_FORMAT,
  STORAGE_KEY,
  addAsset,
  approveForWorld,
  deleteAsset,
  duplicateAsset,
  emptyLibrary,
  getAsset,
  libraryFromJSON,
  libraryToJSON,
  listAssets,
  loadLibrary,
  makeRecord,
  normaliseLibrary,
  persistLibrary,
  renameAsset,
  saveVersion,
  toggleFavorite,
  versionsOf,
  worldHandoff,
} from '../src/world/builder/library.js';

const draft = (overrides = {}) => ({
  name: 'Studio Block',
  kind: 'prop',
  provenance: { source: 'local', creator: 'Buffy', license: 'TGG-owned', tool: 'Builder' },
  payload: { mesh: 'box', scale: [1, 2, 1] },
  ...overrides,
});

const seeded = (overrides = {}, seed = 7) => makeRecord(draft(overrides), { now: 1000, seed });

test('an empty library carries its format and schema version', () => {
  const library = emptyLibrary();
  assert.equal(library.format, LIBRARY_FORMAT);
  assert.equal(library.schemaVersion, BUILDER_SCHEMA_VERSION);
  assert.deepEqual(library.assets, []);
});

test('makeRecord fills the shared contract and validates the kind', () => {
  const record = seeded();
  assert.equal(record.kind, 'prop');
  assert.equal(record.version, 1);
  assert.equal(record.favorite, false);
  assert.equal(record.approvedForWorld, false);
  assert.deepEqual(record.versions, []);
  assert.equal(record.schemaVersion, BUILDER_SCHEMA_VERSION);
  assert.equal(record.provenance.license, 'TGG-owned');
  assert.equal(record.provenance.createdAt, 1000);
  assert.deepEqual(record.payload, { mesh: 'box', scale: [1, 2, 1] });

  // An invented kind falls back to a supported one rather than inventing a kind.
  assert.equal(makeRecord(draft({ kind: 'spaceship' })).kind, 'prop');
  for (const kind of ASSET_KINDS) {
    assert.equal(makeRecord(draft({ kind })).kind, kind);
  }
});

test('ids are deterministic when a seed is supplied, unique when not', () => {
  const a = seeded({ name: 'Block A' }, 11);
  const b = seeded({ name: 'Block A' }, 11);
  const c = seeded({ name: 'Block A' }, 12);
  assert.equal(a.id, b.id);
  assert.notEqual(a.id, c.id);

  const unseeded = Array.from({ length: 25 }, () => makeRecord(draft()));
  assert.equal(new Set(unseeded.map((record) => record.id)).size, 25);
});

test('add, persist and reload survive real storage', () => {
  const store = new Map();
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, value),
  };

  const { library } = addAsset(emptyLibrary(), seeded(), { now: 2000 });
  assert.equal(persistLibrary(storage, library), true);
  assert.ok(store.has(STORAGE_KEY));

  const reloaded = loadLibrary(storage);
  assert.equal(reloaded.assets.length, 1);
  assert.equal(reloaded.assets[0].name, 'Studio Block');
  assert.deepEqual(reloaded.assets[0].payload, { mesh: 'box', scale: [1, 2, 1] });
  assert.equal(loadLibrary(null).assets.length, 0);
});

test('saveVersion increments the version and keeps the old payload', () => {
  const first = addAsset(emptyLibrary(), seeded(), { now: 1000 }).library;
  const id = first.assets[0].id;

  const second = saveVersion(first, id, { mesh: 'sphere', scale: [1, 1, 1] }, 'swapped the mesh', { now: 1100 });
  const asset = getAsset(second, id);
  assert.equal(asset.version, 2);
  assert.deepEqual(asset.payload, { mesh: 'sphere', scale: [1, 1, 1] });
  assert.equal(asset.versions.length, 1);
  assert.equal(asset.versions[0].version, 1);
  assert.deepEqual(asset.versions[0].payload, { mesh: 'box', scale: [1, 2, 1] });
  assert.equal(asset.versions[0].note, 'swapped the mesh');

  const third = saveVersion(second, id, { mesh: 'cone' }, 'cone pass', { now: 1200 });
  const history = versionsOf(third, id);
  assert.deepEqual(history.map((entry) => entry.version), [2, 1]);
  assert.deepEqual(getAsset(third, id).payload, { mesh: 'cone' });
  // The first library is untouched by either save.
  assert.equal(getAsset(first, id).version, 1);

  // An unknown id is a no-op, not a new asset.
  assert.equal(saveVersion(third, 'asset-missing', { mesh: 'torus' }).assets.length, 1);
});

test('duplicate creates an independent copy at version 1', () => {
  const base = addAsset(emptyLibrary(), seeded(), { now: 1000 }).library;
  const id = base.assets[0].id;
  const edited = saveVersion(base, id, { mesh: 'sphere' }, 'v2', { now: 1100 });

  const withCopy = duplicateAsset(edited, id, { now: 1200, seed: 'copy' });
  assert.equal(withCopy.assets.length, 2);
  const copy = withCopy.assets.find((asset) => asset.id !== id);
  assert.ok(copy);
  assert.notEqual(copy.id, id);
  assert.equal(copy.version, 1);
  assert.deepEqual(copy.versions, []);
  assert.equal(copy.name, 'Studio Block copy');
  assert.equal(copy.favorite, false);
  assert.equal(copy.approvedForWorld, false);

  // Editing the copy must not reach the original.
  const editedCopy = saveVersion(withCopy, copy.id, { mesh: 'torus' }, 'copy edit', { now: 1300 });
  assert.deepEqual(getAsset(editedCopy, id).payload, { mesh: 'sphere' });
  assert.deepEqual(getAsset(editedCopy, copy.id).payload, { mesh: 'torus' });
});

test('delete removes only the target and rename/toggle are surgical', () => {
  let library = emptyLibrary();
  ['A', 'B', 'C'].forEach((name, index) => {
    library = addAsset(library, seeded({ name }, index + 1), { now: 1000 + index }).library;
  });
  const [a, b] = library.assets;
  const renamed = renameAsset(library, a.id, 'Renamed block', { now: 2000 });
  assert.equal(getAsset(renamed, a.id).name, 'Renamed block');
  assert.equal(getAsset(renamed, b.id).name, 'B');

  const favorited = toggleFavorite(renamed, a.id, { now: 2100 });
  assert.equal(getAsset(favorited, a.id).favorite, true);
  assert.equal(getAsset(favorited, b.id).favorite, false);
  const unfavorited = toggleFavorite(favorited, a.id, { favorite: false });
  assert.equal(getAsset(unfavorited, a.id).favorite, false);

  const trimmed = deleteAsset(library, b.id);
  assert.equal(trimmed.assets.length, 2);
  assert.deepEqual(trimmed.assets.map((asset) => asset.name).sort(), ['A', 'C']);
  assert.equal(deleteAsset(library, 'asset-missing').assets.length, 3);
});

test('search and filters combine by name, tag, kind and favorite', () => {
  let library = emptyLibrary();
  library = addAsset(library, seeded({ name: 'Studio desk', kind: 'prop', tags: ['room', 'wood'] }, 1), { now: 1000 }).library;
  library = addAsset(library, seeded({ name: 'Skin matte', kind: 'material' }, 2), { now: 2000 }).library;
  library = addAsset(library, seeded({ name: 'Hero avatar', kind: 'avatar' }, 3), { now: 3000 }).library;
  const material = library.assets.find((asset) => asset.kind === 'material');
  // A fixed timestamp: favouriting refreshes `updatedAt`, and the clock would
  // otherwise decide the ordering this test is asserting.
  library = toggleFavorite(library, material.id, { now: 2500 });

  assert.equal(listAssets(library, { query: 'desk' }).length, 1);
  assert.equal(listAssets(library, { query: 'WOOD' }).length, 1);
  assert.equal(listAssets(library, { kind: 'material' }).length, 1);
  assert.equal(listAssets(library, { favorite: true }).length, 1);
  assert.equal(listAssets(library, { query: 'studio', kind: 'avatar' }).length, 0);
  // Newest updated first.
  assert.equal(listAssets(library)[0].name, 'Hero avatar');
  assert.equal(listAssets(null).length, 0);
});

test('library edits never mutate the library passed in', () => {
  const base = addAsset(emptyLibrary(), seeded(), { now: 1000 }).library;
  const snapshot = JSON.stringify(base);
  const id = base.assets[0].id;

  saveVersion(base, id, { mesh: 'sphere' }, 'v2', { now: 1100 });
  duplicateAsset(base, id, { now: 1200, seed: 'x' });
  renameAsset(base, id, 'Other', { now: 1300 });
  toggleFavorite(base, id, { now: 1400 });
  deleteAsset(base, id);
  approveForWorld(base, id, { approved: true });

  assert.equal(JSON.stringify(base), snapshot, 'an operation mutated its input library');
});

test('garbage in, a valid library out', () => {
  const shapes = [
    undefined,
    null,
    42,
    'not json',
    '{broken',
    [],
    {},
    { assets: 'nope' },
    { assets: [null, 7, 'x', { name: 'no id' }] },
    { assets: [{ id: 'same', name: 'one' }, { id: 'same', name: 'two' }] },
  ];
  for (const shape of shapes) {
    const library = normaliseLibrary(shape);
    assert.equal(library.format, LIBRARY_FORMAT);
    assert.equal(library.schemaVersion, BUILDER_SCHEMA_VERSION);
    assert.ok(Array.isArray(library.assets));
    const ids = library.assets.map((asset) => asset.id);
    assert.equal(new Set(ids).size, ids.length, 'duplicate ids survived normalisation');
    library.assets.forEach((asset) => {
      assert.equal(typeof asset.id, 'string');
      assert.ok(ASSET_KINDS.includes(asset.kind));
      assert.ok(asset.version >= 1);
      assert.equal(typeof asset.payload, 'object');
      assert.ok(Array.isArray(asset.versions));
    });
  }

  // A record that lost its id is recovered, not thrown away.
  const recovered = normaliseLibrary({ assets: [{ name: 'Orphan' }] });
  assert.equal(recovered.assets.length, 1);
  assert.equal(recovered.assets[0].name, 'Orphan');
  assert.match(recovered.assets[0].id, /^asset-recovered-/);
});

test('JSON round-trip is stable', () => {
  let library = addAsset(emptyLibrary(), seeded(), { now: 1000 }).library;
  const id = library.assets[0].id;
  library = saveVersion(library, id, { mesh: 'sphere' }, 'v2', { now: 1100 });
  library = approveForWorld(library, id, { approved: true, now: 1200 });

  const text = libraryToJSON(library);
  const reloaded = libraryFromJSON(text);
  assert.deepEqual(reloaded, normaliseLibrary(library));
  assert.equal(libraryToJSON(reloaded), text);
});

test('a broken storage object cannot take the library down', () => {
  const throwing = {
    getItem() {
      throw new Error('quota');
    },
    setItem() {
      throw new Error('quota');
    },
  };
  assert.deepEqual(loadLibrary(throwing), emptyLibrary());
  assert.equal(persistLibrary(throwing, emptyLibrary()), false);

  const halfBroken = { getItem: () => '{not json', setItem: () => {} };
  assert.deepEqual(loadLibrary(halfBroken), emptyLibrary());

  assert.deepEqual(loadLibrary(undefined), emptyLibrary());
  assert.equal(persistLibrary(undefined, emptyLibrary()), false);
  assert.equal(persistLibrary({ getItem: () => null }, emptyLibrary()), false);
});

test('worldHandoff refuses an unapproved asset and carries the exact version', () => {
  let library = addAsset(emptyLibrary(), seeded(), { now: 1000 }).library;
  const id = library.assets[0].id;
  assert.equal(worldHandoff(library, id), null, 'an unapproved asset was handed to TGG World');
  assert.equal(worldHandoff(library, 'asset-missing'), null);

  library = saveVersion(library, id, { mesh: 'sphere' }, 'v2', { now: 1100 });
  const approved = approveForWorld(library, id, { approved: true, now: 1200 });
  const handoff = worldHandoff(approved, id);
  assert.ok(handoff);
  assert.equal(handoff.assetId, id);
  assert.equal(handoff.version, 2);
  assert.equal(handoff.kind, 'prop');
  assert.equal(handoff.name, 'Studio Block');
  assert.deepEqual(handoff.payload, { mesh: 'sphere' });

  // The handoff is a copy: a caller cannot edit the library through it.
  handoff.payload.mesh = 'torus';
  assert.deepEqual(getAsset(approved, id).payload, { mesh: 'sphere' });

  const revoked = approveForWorld(approved, id, { approved: false });
  assert.equal(worldHandoff(revoked, id), null);
});

test('a record holds only the asset contract, never career state', () => {
  // The library is not a save file: a record has no cash, profile, progress or
  // mission keys, so nothing in it can be mistaken for progression.
  const record = seeded();
  assert.deepEqual(Object.keys(record).sort(), [
    'approvedForWorld',
    'createdAt',
    'favorite',
    'id',
    'kind',
    'name',
    'payload',
    'provenance',
    'schemaVersion',
    'tags',
    'updatedAt',
    'version',
    'versions',
  ]);
  const library = addAsset(emptyLibrary(), record, { now: 1000 }).library;
  assert.deepEqual(Object.keys(library).sort(), ['assets', 'format', 'schemaVersion']);
  assert.equal('save' in library, false);
  assert.equal(versionsOf(library, 'asset-missing').length, 0);
  assert.equal(getAsset(library, 'asset-missing'), null);
});
