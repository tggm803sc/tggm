import test from 'node:test';
import assert from 'node:assert/strict';

import { measureCast } from '../scripts/measure-cast-calibration.mjs';
import {
  CAST_CALIBRATION,
  CAST_CALIBRATION_TOLERANCE,
} from '../src/world/game/cast-calibration.js';
import { CAST_CLIP_LIBRARY, CAST_OUTFITS } from '../src/world/game/character-catalog.js';

/**
 * The loader no longer measures the clips at load, so this test is the thing
 * that keeps the baked table honest: it re-measures the real GLBs and compares.
 */
test('baked calibration still matches every outfit and clip in the GLBs', async () => {
  const result = await measureCast({ samples: 12 });
  const library = CAST_CLIP_LIBRARY.map((entry) => entry.clip).sort();

  assert.deepEqual(
    [...result.clipNames].sort(),
    library,
    'the catalogue clip list and the shipped library agree',
  );

  for (const outfit of CAST_OUTFITS) {
    const row = result.rows.find((entry) => entry.outfit === outfit);
    const baked = CAST_CALIBRATION[outfit];
    assert.ok(row, `${outfit} was measured`);
    assert.ok(baked, `${outfit} has a baked calibration`);
    assert.equal(baked.root, 'Root');
    assert.ok(
      Math.abs(baked.groundOffset - row.groundOffset) <= 0.0005,
      `${outfit} ground offset drifted from the measured bind pose`,
    );

    for (const clip of library) {
      assert.ok(clip in baked.lifts, `${outfit} carries a lift for ${clip}`);
      const drift = Math.abs(baked.lifts[clip] - row.lifts[clip]);
      assert.ok(
        drift <= CAST_CALIBRATION_TOLERANCE,
        `${outfit}/${clip} drifted ${(drift * 1000).toFixed(1)} mm from the baked value`,
      );
    }

    for (const [clip, residual] of Object.entries(row.residual)) {
      assert.ok(
        residual >= -0.0015,
        `${outfit}/${clip} still leaves a sole ${(residual * 1000).toFixed(1)} mm under the pavement`,
      );
    }
  }
});

test('the female rigs need different corrections per clip, not one constant', async () => {
  const { rows } = await measureCast({ samples: 8 });
  for (const outfit of ['female-suit', 'female-punk']) {
    const row = rows.find((entry) => entry.outfit === outfit);
    assert.ok(
      row.liftSpread > 0.03,
      `${outfit} varies ${(row.liftSpread * 1000).toFixed(1)} mm across clips, so a single outfit constant would float it`,
    );
  }
});

test('every catalogue outfit is calibrated and every calibration is catalogued', () => {
  assert.deepEqual(Object.keys(CAST_CALIBRATION).sort(), [...CAST_OUTFITS].sort());
  for (const [outfit, entry] of Object.entries(CAST_CALIBRATION)) {
    assert.ok(Number.isFinite(entry.groundOffset), `${outfit} has a ground offset`);
    assert.ok(entry.groundOffset >= 0);
    for (const [clip, lift] of Object.entries(entry.lifts)) {
      assert.ok(Number.isFinite(lift), `${outfit}/${clip} is a number`);
      assert.ok(Math.abs(lift) < 0.12, `${outfit}/${clip} is a plausible correction`);
    }
  }
});
