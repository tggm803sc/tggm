/**
 * Wave 54 — timeline VFX key control and the next batch.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upsertVfxTrackKey, VFX_TRACK_RANGES } from '../src/anim/vfx-track.js';
import { keyVfxTrack, player } from '../src/anim/timeline.js';
import { assetTagOptions, filterLibraryAssets, thumbnailGlyph } from '../src/assets/catalog.js';
import { networkState } from '../src/integrations/network-status.js';
import { capabilitySummary, rendererCapabilityReport } from '../src/core/renderer-capabilities.js';
import { createProvenance, normaliseProvenance } from '../src/assets/provenance.js';
import { motionBlurConfig, needsComposer } from '../src/core/post-fx-settings.js';
import { pickupRadius } from '../src/game/pickup-config.js';
import { buildGameExportManifest } from '../src/game/export-manifest.js';

test('the VFX key control creates, edits and removes a track', () => {
  const tracks = [];
  const created = upsertVfxTrackKey(tracks, { targetId: 'fx-1', param: 'opacity', value: 1.4, time: 1 });
  assert.equal(created.ok, true);
  assert.equal(created.created, true);
  assert.equal(created.clamped, VFX_TRACK_RANGES.opacity.max);
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].path, 'vfx:opacity');
  assert.deepEqual(tracks[0].keys, [{ t: 1, v: 1 }]);

  const updated = upsertVfxTrackKey(tracks, { targetId: 'fx-1', param: 'opacity', value: 0.4, time: 1.01 });
  assert.equal(updated.replaced, true);
  assert.equal(tracks[0].keys.length, 1, 'a nearby key is replaced, not duplicated');
  assert.equal(tracks[0].keys[0].v, 0.4);

  upsertVfxTrackKey(tracks, { targetId: 'fx-1', param: 'opacity', value: 0.9, time: 2 });
  assert.equal(tracks[0].keys.length, 2);
  assert.equal(upsertVfxTrackKey(tracks, { targetId: 'fx-1', param: 'nope', value: 1, time: 1 }).ok, false);

  const removed = upsertVfxTrackKey(tracks, { targetId: 'fx-1', param: 'opacity', time: 2, remove: true });
  assert.equal(removed.removed, 1);
  assert.equal(tracks[0].keys.length, 1);
  upsertVfxTrackKey(tracks, { targetId: 'fx-1', param: 'opacity', time: 1, remove: true });
  assert.equal(tracks.length, 0, 'the empty track is removed');
});

test('W1-28 tag filters narrow the catalog without losing options', () => {
  const items = [
    { name: 'Nova', kind: 'character', tags: ['cast', 'hero', 'cast'] },
    { name: 'Crystal', kind: 'object', tags: ['prop', 'glow'] },
    { name: 'Stage', kind: 'object', tags: [] },
  ];
  assert.deepEqual(assetTagOptions(items), ['cast', 'glow', 'hero', 'prop']);
  assert.deepEqual(filterLibraryAssets(items, { tag: 'glow' }).map((a) => a.name), ['Crystal']);
  assert.deepEqual(filterLibraryAssets(items, { kind: 'object', query: 'cry' }).map((a) => a.name), ['Crystal']);
  assert.deepEqual(filterLibraryAssets(items, { tag: 'cast', query: 'nova' }).map((a) => a.name), ['Nova']);
  assert.equal(filterLibraryAssets(items, { tag: 'missing' }).length, 0);
});

test('W1-38 thumbnail fallback always resolves to a readable glyph', () => {
  assert.equal(thumbnailGlyph({ kind: 'game', name: 'Level' }), '⬢');
  assert.equal(thumbnailGlyph({ kind: 'unknown', name: 'ember' }), 'E');
  assert.equal(thumbnailGlyph({ kind: 'unknown', name: '' }), '◇');
});

test('W1-40 network status distinguishes local-only editing', () => {
  assert.deepEqual(networkState(true), {
    online: true,
    label: 'Online',
    detail: 'Cloud exchanges available',
    className: 'net-status online',
  });
  const offline = networkState(false);
  assert.equal(offline.online, false);
  assert.match(offline.detail, /Local editing only/);
  assert.match(offline.className, /offline/);
});

test('W1-22 renderer capability report reads limits and degrades safely', () => {
  const unavailable = rendererCapabilityReport(null);
  assert.equal(unavailable.available, false);
  assert.equal(capabilitySummary(unavailable), 'Renderer not ready.');
  const report = rendererCapabilityReport({
    capabilities: {
      isWebGL2: true,
      maxTextureSize: 8192,
      maxCubemapSize: 4096,
      getMaxAnisotropy: () => 8,
      floatVertexTextures: true,
      maxVertexUniforms: 4096,
      maxFragmentUniforms: 1024,
    },
    getPixelRatio: () => 2,
    getContext: () => ({ getExtension: () => null }),
  });
  assert.equal(report.available, true);
  assert.equal(report.maxTextureSize, 8192);
  assert.equal(report.maxAnisotropy, 8);
  assert.match(capabilitySummary(report), /WebGL 2 · 8192px textures/);
});

test('W4-36 provenance records source, studio and project', () => {
  const record = createProvenance({ source: 'pack', studioVersion: '0.5.0', projectName: 'Pilot', createdAt: 5 });
  assert.equal(record.version, 1);
  assert.equal(record.createdAt, 5);
  assert.equal(normaliseProvenance(record).projectName, 'Pilot');
  assert.equal(normaliseProvenance(record).source, 'pack');
  assert.equal(normaliseProvenance({ source: 'pack' }), null);
  assert.equal(normaliseProvenance(null), null);
});

test('W3-40 motion blur decides the composer and clamps damping', () => {
  assert.deepEqual(motionBlurConfig(true, 0.5), { enabled: true, damp: 0.5 });
  assert.deepEqual(motionBlurConfig(false, 9), { enabled: false, damp: 0.98 });
  assert.deepEqual(motionBlurConfig(true, 'bad'), { enabled: true, damp: 0.82 });
  assert.equal(needsComposer({ bloom: false, motionBlur: true }), true);
  assert.equal(needsComposer({ bloom: false, motionBlur: false }), false);
});

test('W5-12 pickup radius is clamped and carried in the manifest', () => {
  assert.equal(pickupRadius(undefined), 1);
  assert.equal(pickupRadius(9), 4);
  assert.equal(pickupRadius(0), 0.3);
  assert.equal(pickupRadius(1.234), 1.23);
  const manifest = buildGameExportManifest({ pickupRadius: 2.5 });
  assert.equal(manifest.scene.pickupRadius, 2.5);
  assert.equal(manifest.hud.diagnosticsKey, 'KeyH');
  assert.equal(buildGameExportManifest().scene.pickupRadius, 1);
});

test('keyVfxTrack keys the selected particle system on the active clip', () => {
  const previous = player.clip;
  player.clip = { id: 'clip-test', duration: 3, tracks: [] };
  const points = {
    isPoints: true,
    userData: { id: 'fx-test', vfx: { params: {} } },
    material: { uniforms: { uOpacity: { value: 0.6 } } },
  };
  const result = keyVfxTrack({ target: points, param: 'opacity', value: 0.25 });
  assert.equal(result.ok, true);
  assert.deepEqual(player.clip.tracks[0].keys, [{ t: 0, v: 0.25 }]);
  assert.equal(keyVfxTrack({ target: { isPoints: false }, param: 'opacity', value: 1 }).ok, false);
  player.clip = previous;
});
