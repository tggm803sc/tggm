/**
 * TGG World — placement state for delivered assets.
 *
 * Placements are world/build state with their own document and key. These tests
 * pin the operations a player has, the duplicate and limit refusals, and that a
 * corrupt layout starts clean instead of throwing away the game.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BOUNDS,
  MAX_PLACEMENTS,
  PLACEMENT_FORMAT,
  PLACEMENT_KEY,
  SCALE_RANGE,
  addPlacement,
  emptyPlacementState,
  normalisePlacementState,
  persistPlacementState,
  placementById,
  readPlacementState,
  removePlacement,
  replacePlacementAsset,
  updatePlacement,
} from '../src/world/game/asset-placement.js';

const ASSET = { assetId: 'tgg-builder-cube', version: '1.0.abcdef123456' };

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
}

test('a placed asset is stored with its position, rotation and scale', () => {
  const added = addPlacement(emptyPlacementState(), { ...ASSET, x: 12.5, z: -4, heading: 0.5, scale: 2 }, { id: 'place-1', now: '2026-12-03T10:00:00.000Z' });
  assert.equal(added.ok, true, added.message);
  assert.equal(added.state.format, PLACEMENT_FORMAT);
  assert.deepEqual(added.state.placements[0], {
    id: 'place-1',
    assetId: 'tgg-builder-cube',
    version: '1.0.abcdef123456',
    x: 12.5,
    z: -4,
    heading: 0.5,
    scale: 2,
    placedAt: '2026-12-03T10:00:00.000Z',
  });
});

test('move, rotate, scale and replace each keep one placement', () => {
  let state = addPlacement(emptyPlacementState(), { ...ASSET, x: 0, z: 0 }, { id: 'place-1' }).state;

  state = updatePlacement(state, 'place-1', { x: 3, z: 9 }).state;
  assert.equal(placementById(state, 'place-1').x, 3);

  state = updatePlacement(state, 'place-1', { heading: Math.PI / 2 }).state;
  assert.equal(placementById(state, 'place-1').heading, Math.PI / 2);

  state = updatePlacement(state, 'place-1', { scale: 3.5 }).state;
  assert.equal(placementById(state, 'place-1').scale, 3.5);

  const replaced = replacePlacementAsset(state, 'place-1', { assetId: 'tgg-builder-sign', version: '2.0.abcdef123456' });
  assert.equal(replaced.ok, true);
  assert.equal(placementById(replaced.state, 'place-1').assetId, 'tgg-builder-sign');
  // Replacing keeps where it stands.
  assert.equal(placementById(replaced.state, 'place-1').x, 3);
  assert.equal(replaced.state.placements.length, 1);
});

test('scale is clamped and a bad id is refused', () => {
  let state = addPlacement(emptyPlacementState(), { ...ASSET, scale: 100 }, { id: 'place-1' }).state;
  assert.equal(placementById(state, 'place-1').scale, SCALE_RANGE[1]);
  state = updatePlacement(state, 'place-1', { scale: 0.001 }).state;
  assert.equal(placementById(state, 'place-1').scale, SCALE_RANGE[0]);

  const missing = updatePlacement(state, 'nope', { x: 1 });
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'missing');
});

test('a duplicate id and a duplicate asset at the same spot are both refused', () => {
  const first = addPlacement(emptyPlacementState(), { ...ASSET, x: 5, z: 5 }, { id: 'place-1' });
  const sameId = addPlacement(first.state, { ...ASSET, x: 9, z: 9 }, { id: 'place-1' });
  assert.equal(sameId.ok, false);
  assert.equal(sameId.error, 'duplicate_id');

  const sameSpot = addPlacement(first.state, { ...ASSET, x: 5, z: 5 }, { id: 'place-2' });
  assert.equal(sameSpot.ok, false);
  assert.equal(sameSpot.error, 'duplicate_placement');

  const elsewhere = addPlacement(first.state, { ...ASSET, x: 5.5, z: 5 }, { id: 'place-2' });
  assert.equal(elsewhere.ok, true);
});

test('the layout has a limit and removal only takes one entry', () => {
  let state = emptyPlacementState();
  for (let index = 0; index < MAX_PLACEMENTS; index += 1) {
    state = addPlacement(state, { ...ASSET, x: index * 2, z: 0 }, { id: `place-${index}` }).state;
  }
  const over = addPlacement(state, { ...ASSET, x: 999, z: 0 }, { id: 'one-too-many' });
  assert.equal(over.ok, false);
  assert.equal(over.error, 'limit');

  const removed = removePlacement(state, 'place-3');
  assert.equal(removed.ok, true);
  assert.equal(removed.state.placements.length, MAX_PLACEMENTS - 1);
  assert.equal(removePlacement(removed.state, 'place-3').error, 'missing');
});

test('corrupt or foreign stored layouts start clean with a reason', () => {
  assert.equal(readPlacementState('not json').ok, false);
  assert.match(readPlacementState('not json').reason, /not valid JSON/);
  assert.deepEqual(readPlacementState('not json').state.placements, []);
  assert.equal(readPlacementState('{"format":"other"}').ok, false);
  assert.equal(readPlacementState(null).ok, false);

  const partiallyBroken = JSON.stringify({
    format: PLACEMENT_FORMAT,
    placements: [{ id: 'ok', assetId: 'tgg-builder-cube', x: 1, z: 1 }, { assetId: '' }],
  });
  const recovered = readPlacementState(partiallyBroken);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.state.placements.length, 1);
  assert.match(recovered.reason, /1 unreadable placement/);
});

test('layouts persist under their own key, never inside a career save', () => {
  const storage = fakeStorage();
  const state = addPlacement(emptyPlacementState(), { ...ASSET, x: 1, z: 2 }, { id: 'place-1' }).state;
  const saved = persistPlacementState(storage, state, { now: '2026-12-03T10:00:00.000Z' });
  assert.equal(saved.ok, true);
  assert.equal(storage.map.has(PLACEMENT_KEY), true);
  assert.notEqual(PLACEMENT_KEY, 'tgg-world:saves:v1');
  assert.deepEqual(Object.keys(JSON.parse(storage.getItem(PLACEMENT_KEY))).sort(), ['format', 'placements', 'updatedAt']);

  const back = readPlacementState(storage.getItem(PLACEMENT_KEY));
  assert.equal(back.ok, true);
  assert.equal(back.state.placements[0].assetId, 'tgg-builder-cube');
  assert.deepEqual(normalisePlacementState(back.state).placements, state.placements);
});

test('a placement is kept inside the site bounds and says when it was moved', () => {
  const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  const inside = addPlacement(emptyPlacementState(), { ...ASSET, x: 4, z: -6 }, { id: 'place-1', bounds });
  assert.equal(inside.ok, true, inside.message);
  assert.equal(inside.clamped, false);
  assert.deepEqual([inside.placement.x, inside.placement.z], [4, -6]);

  const outside = addPlacement(emptyPlacementState(), { ...ASSET, x: 400, z: -90 }, { id: 'place-2', bounds });
  assert.equal(outside.ok, true, outside.message);
  assert.equal(outside.clamped, true);
  assert.deepEqual([outside.placement.x, outside.placement.z], [10, -10]);

  // Dragging it past the edge clamps too, and a rotation does not report a move.
  const state = outside.state;
  const pushed = updatePlacement(state, 'place-2', { x: 500 }, { bounds });
  assert.equal(pushed.clamped, true);
  assert.equal(pushed.placement.x, 10);
  assert.equal(pushed.placement.z, -10);
  assert.equal(updatePlacement(state, 'place-2', { heading: 1 }, { bounds }).clamped, false);
});

test('without scene bounds a placement still lands inside the fallback box', () => {
  const wild = addPlacement(emptyPlacementState(), { ...ASSET, x: 9000, z: -9000 }, { id: 'place-1' });
  assert.equal(wild.ok, true, wild.message);
  assert.equal(wild.clamped, true);
  assert.deepEqual([wild.placement.x, wild.placement.z], [DEFAULT_BOUNDS.maxX, DEFAULT_BOUNDS.minZ]);
});
