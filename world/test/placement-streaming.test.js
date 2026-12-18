/**
 * Streaming placed assets by distance.
 *
 * The plan is pure so the awkward cases can be tested without a scene: several
 * assets at different ranges, a district transition that changes the player's
 * chunk, a reload where nothing is mounted yet, hysteresis at the boundary, and
 * a mount left behind by a removed placement.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MOUNT_RETRY_AFTER,
  STREAM_IN,
  STREAM_OUT,
  mountFailureMessage,
  placementDistance,
  shouldRetryMount,
  shouldStream,
  streamPlan,
} from '../src/world/game/placement-streaming.js';

const at = (id, x, z) => ({ id, x, z, assetId: 'a', version: '1.0.0', heading: 0, scale: 1 });
const HERE = { x: 0, z: 0 };

test('the near and far distances are ordered, so the boundary cannot thrash', () => {
  assert.ok(STREAM_IN < STREAM_OUT);
  assert.equal(shouldStream({ distance: 89, mounted: false }), true);
  assert.equal(shouldStream({ distance: 91, mounted: false }), false);
  assert.equal(shouldStream({ distance: 91, mounted: true }), true, 'mounted stays until the far line');
  assert.equal(shouldStream({ distance: 116, mounted: true }), false);
});

test('only distant assets are mounted and near ones are released', () => {
  const placements = [
    at('near', 5, 0),
    at('mid', 100, 0),
    at('far', 400, 0),
  ];
  const plan = streamPlan(placements, HERE, new Set(['mid']));
  assert.deepEqual(plan.toMount.sort(), ['near']);
  // `mid` is mounted and 100 m out: past the near line but inside the far one,
  // so it stays. `far` was never mounted, so there is nothing to release.
  assert.deepEqual(plan.toUnmount, []);
});

test('a fresh load mounts everything inside range and nothing outside it', () => {
  // Reload: nothing is mounted, so every placement inside the near distance
  // comes back and the distant ones do not, even though their records exist.
  const placements = [at('a', 10, 0), at('b', 60, 60), at('c', 300, 0)];
  const plan = streamPlan(placements, HERE, new Set());
  // b is at ~85 m, inside the near line, so it mounts too; c is 300 m out.
  assert.deepEqual(plan.toMount.sort(), ['a', 'b']);
  assert.deepEqual(plan.toUnmount, []);
});

test('walking to another district releases what is behind and mounts what is ahead', () => {
  const placements = [at('studio', 0, 0), at('district', 600, 600)];
  const inStudio = streamPlan(placements, { x: 0, z: 0 }, new Set());
  assert.deepEqual(inStudio.toMount, ['studio']);

  const walked = streamPlan(placements, { x: 600, z: 600 }, new Set(['studio']));
  assert.deepEqual(walked.toMount, ['district']);
  assert.deepEqual(walked.toUnmount, ['studio']);
  // The records themselves are untouched: streaming never edits the layout.
  assert.equal(placements.length, 2);
  assert.equal(placements[0].x, 0);
  assert.equal(placements[0].version, '1.0.0');
});

test('standing on the boundary does not flip an asset in and out', () => {
  const placements = [at('edge', STREAM_OUT - 5, 0)];
  const mounted = new Set(['edge']);
  const stillMounted = streamPlan(placements, HERE, mounted);
  assert.deepEqual(stillMounted.toUnmount, [], 'inside the far line, so it stays');

  const justOutside = streamPlan([at('edge', STREAM_OUT + 1, 0)], HERE, mounted);
  assert.deepEqual(justOutside.toUnmount, ['edge']);

  // And an unmounted asset at that distance is not pulled back in.
  const notYet = streamPlan([at('edge', STREAM_OUT - 5, 0)], HERE, new Set());
  assert.deepEqual(notYet.toMount, [], 'past the near line, so it stays unloaded');
});

test('a mount with no placement record behind it is released', () => {
  // The placement was removed (or its district unloaded) while its mount stayed.
  const plan = streamPlan([], HERE, new Set(['ghost']));
  assert.deepEqual(plan.toUnmount, ['ghost']);
});

test('a placement with no usable position is never mounted', () => {
  const broken = { id: 'broken', assetId: 'a', version: '1.0.0' };
  assert.equal(placementDistance(broken, HERE), Infinity);
  const plan = streamPlan([broken], HERE, new Set(['broken']));
  assert.deepEqual(plan.toMount, []);
  assert.deepEqual(plan.toUnmount, ['broken']);
});

test('a failed mount says which asset failed and why', () => {
  // The reason used to be dropped by an empty `catch`. A mount failure must be
  // legible: the asset, and the delivery layer's own words.
  const message = mountFailureMessage('tgg.qa.cube@1.3.0', [
    { id: 'hash_mismatch', message: 'package bytes do not match the ledger hash' },
  ]);
  assert.match(message, /tgg\.qa\.cube@1\.3\.0/);
  assert.match(message, /package bytes do not match the ledger hash/);
  // A rejection with only a code, or with nothing at all, still reads as a sentence.
  assert.match(mountFailureMessage('a@1', [{ id: 'missing_asset' }]), /missing_asset/);
  assert.match(mountFailureMessage('a@1', []), /no reason reported/);
  assert.match(mountFailureMessage(null, null), /unknown/);
});

test('a failed mount waits before it is retried, instead of spinning', () => {
  assert.equal(shouldRetryMount({}), true, 'never failed: nothing to wait for');
  assert.equal(shouldRetryMount({ failures: 1, sinceAttempt: 0 }), false);
  assert.equal(shouldRetryMount({ failures: 1, sinceAttempt: MOUNT_RETRY_AFTER - 0.1 }), false);
  assert.equal(shouldRetryMount({ failures: 3, sinceAttempt: MOUNT_RETRY_AFTER }), true);
  // An attempt time we do not know is not treated as "long ago".
  assert.equal(shouldRetryMount({ failures: 1 }), false);
  assert.equal(shouldRetryMount({ failures: 1, sinceAttempt: Infinity }), false);
});

test('a failed asset does not stop its neighbours mounting', () => {
  // The plan is unchanged by failure bookkeeping: distance alone decides, and a
  // broken asset is held back by the caller that remembers the failure.
  const placements = [at('broken', 5, 0), at('fine', 6, 0)];
  const plan = streamPlan(placements, HERE, new Set());
  assert.deepEqual(plan.toMount.sort(), ['broken', 'fine']);
});

test('many assets produce one decision each, whatever order they arrive in', () => {
  const placements = [];
  for (let i = 0; i < 40; i += 1) placements.push(at(`p${i}`, i * 10, 0));
  const mounted = new Set(['p0', 'p5', 'p20', 'p39']);
  const plan = streamPlan(placements, { x: 90, z: 0 }, mounted);
  // p0..p8 are within 90 m of x=90 except p0 (90 exactly, inside).
  const from = { x: 90, z: 0 };
  const near = placements.filter((p) => placementDistance(p, from) <= STREAM_IN).map((p) => p.id);
  const already = near.filter((id) => mounted.has(id));
  const released = [...mounted].filter((id) => {
    const placement = placements.find((p) => p.id === id);
    return !placement || placementDistance(placement, from) > STREAM_OUT;
  });
  assert.deepEqual(plan.toMount.sort(), near.filter((id) => !mounted.has(id)).sort());
  assert.deepEqual(plan.toUnmount.sort(), released.sort());
  assert.equal(plan.toMount.length + already.length, near.length);
});

test('new mounts are scheduled nearest first for a bounded loader', () => {
  const placements = [at('far', 60, 0), at('near', 0, 2), at('middle', 12, 0)];
  assert.deepEqual(streamPlan(placements, HERE).toMount, ['near', 'middle', 'far']);
});
