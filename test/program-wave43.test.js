/**
 * Wave 43 — W5-36 slope limits.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MAX_SLOPE_DEG,
  SLOPE_LIMIT_SOURCE,
  SLOPE_SAMPLE_DISTANCE,
  normaliseMaxSlope,
} from '../src/game/slope-limits.js';
import { terrainCollisionTag } from '../src/game/terrain-collision.js';
import { buildGameExportManifest } from '../src/game/export-manifest.js';

const evaluateSource = () => new Function(
  `${SLOPE_LIMIT_SOURCE}; return { slopeDegreesAt, withinSlopeLimit };`,
)();

const flat = () => 0;
const rampX = (x) => x * Math.tan((45 * Math.PI) / 180);
const rampZ = (x, z) => z * Math.tan((30 * Math.PI) / 180);

test('the slope limit is clamped to a usable range', () => {
  assert.equal(DEFAULT_MAX_SLOPE_DEG, 45);
  assert.equal(normaliseMaxSlope(30), 30);
  assert.equal(normaliseMaxSlope(30.6), 31);
  assert.equal(normaliseMaxSlope(0), 1);
  assert.equal(normaliseMaxSlope(120), 89);
  assert.equal(normaliseMaxSlope('30'), 30);
  assert.equal(normaliseMaxSlope('steep'), DEFAULT_MAX_SLOPE_DEG);
  assert.equal(normaliseMaxSlope(null, 20), 20);
});

test('the embedded source measures flat ground and slopes', () => {
  const { slopeDegreesAt } = evaluateSource();
  assert.equal(slopeDegreesAt(flat, 1, 2, 0, 0.6), 0);

  const fortyFive = slopeDegreesAt(rampX, 1, 2, rampX(1), 0.6);
  assert.ok(Math.abs(fortyFive - 45) < 1e-6, `expected 45°, measured ${fortyFive}`);

  const thirty = slopeDegreesAt(rampZ, 1, 2, rampZ(1, 2), 0.6);
  assert.ok(Math.abs(thirty - 30) < 1e-6, `expected 30°, measured ${thirty}`);
  assert.equal(SLOPE_SAMPLE_DISTANCE, 0.35);
});

test('the embedded slope check does not turn a scene edge into a wall', () => {
  const { slopeDegreesAt } = evaluateSource();
  const stage = () => 0;
  stage.hasSurface = (x) => x < 0.2;
  assert.equal(slopeDegreesAt(stage, 0, 0, 0, 0.6), 0, 'missing samples beyond the edge are treated as the stage height');
});

test('the embedded source refuses a step over the limit', () => {
  const { slopeDegreesAt, withinSlopeLimit } = evaluateSource();
  const steep = slopeDegreesAt(rampX, 1, 2, rampX(1), 0.6);
  assert.equal(withinSlopeLimit(steep, 45), true);
  assert.equal(withinSlopeLimit(steep, 40), false);
  assert.equal(withinSlopeLimit(steep + 0.5, 45), false);
  assert.equal(withinSlopeLimit(Number.NaN, 45), false, 'an unmeasurable slope is refused');
  assert.equal(withinSlopeLimit(10, DEFAULT_MAX_SLOPE_DEG), true);
});

test('terrain records carry the limit and the manifest exposes it', () => {
  const terrain = terrainCollisionTag({
    name: 'Hills',
    userData: { terrain: { size: 24, segments: 64, preset: 'hills', maxSlopeDeg: 30 } },
  });
  assert.equal(terrain.maxSlopeDeg, 30);

  const manifest = buildGameExportManifest({ terrainCollision: [terrain] });
  assert.equal(manifest.collision.terrain[0].maxSlopeDeg, 30);
  assert.equal(buildGameExportManifest().collision.terrain.length, 0);
});
