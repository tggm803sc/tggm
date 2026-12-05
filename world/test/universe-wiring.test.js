/**
 * Lightweight Phase 1 regression coverage for the Universe wiring: default hub
 * mode, all studio launch plans and every catalog action shape.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/core/state.js';
import { ui } from '../src/ui/state.js';
import {
  HUB_MODE,
  STUDIO_LAUNCH_PLANS,
  assetActionPlan,
  studioLaunchPlan,
} from '../src/ui/wiring.js';

test('Universe is the default hub mode in both mode state owners', () => {
  assert.equal(HUB_MODE, 'universe');
  assert.equal(ui.activeMode, HUB_MODE);
  assert.equal(app.mode, HUB_MODE);
});

test('all nine studio cards resolve to a concrete launch plan', () => {
  assert.deepEqual(
    Object.keys(STUDIO_LAUNCH_PLANS).sort(),
    ['animate', 'character', 'create', 'film', 'game', 'library', 'motion', 'scan', 'vfx'],
  );
  assert.deepEqual(studioLaunchPlan('scan'), { mode: 'scan', overlay: 'scan', tab: 'object' });
  assert.deepEqual(studioLaunchPlan('motion'), { mode: 'animate', overlay: 'mocap' });
  assert.deepEqual(studioLaunchPlan('film'), { mode: 'film' });
  assert.equal(studioLaunchPlan('missing'), null);
  Object.values(STUDIO_LAUNCH_PLANS).forEach((plan) => {
    assert.ok(['universe', 'create', 'character', 'scan', 'animate', 'vfx', 'film', 'game', 'library', 'ai'].includes(plan.mode));
  });
});

test('catalog entries map to the correct studio, clip, film or library action', () => {
  const object = { isObject3D: true };
  assert.deepEqual(
    assetActionPlan({ source: 'scene', kind: 'object', object }),
    { type: 'studio-jump', mode: 'create', select: object },
  );
  assert.deepEqual(
    assetActionPlan({ source: 'scene', kind: 'character', object }),
    { type: 'studio-jump', mode: 'character', select: object },
  );
  assert.deepEqual(
    assetActionPlan({ source: 'project', kind: 'clip', refId: 'clip_1' }),
    { type: 'clip', clipId: 'clip_1', mode: 'animate' },
  );
  assert.deepEqual(
    assetActionPlan({ source: 'project', kind: 'film', refId: 'current' }),
    { type: 'film', mode: 'film' },
  );
  assert.deepEqual(
    assetActionPlan({ source: 'library', kind: 'object', asset: { id: 'asset_1' } }),
    { type: 'library-insert' },
  );
  assert.equal(assetActionPlan({ source: 'scene', kind: 'object' }).type, 'unavailable');
  assert.equal(assetActionPlan({ source: 'library', kind: 'object' }).type, 'unavailable');
  assert.equal(assetActionPlan(null).type, 'unavailable');
});
