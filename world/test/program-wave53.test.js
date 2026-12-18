/**
 * Wave 53 — W1-10/W1-13/W1-24/W1-25, W3-12/W3-25, W4-22/W4-44, W5-42.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeSnapshotDiff, diffSummaryText } from '../src/core/snapshot-diff.js';
import { checkImportFile } from '../src/assets/import-guard.js';
import { IMPORT_QUEUE_LIMIT, drainImportQueue, queueImportFiles } from '../src/assets/import-queue.js';
import { fatalScreenHtml } from '../src/ui/fatal-screen.js';
import { audioCueAt, clipAudioCues, validateAudioCueSource } from '../src/anim/audio-cues.js';
import { applyVfxTrackValue, createVfxTrack } from '../src/anim/vfx-track.js';
import { ANONYMOUS_USER, assertDocumentOwner, normaliseUserId, scopedStorageKey, stampOwner } from '../src/integrations/user-scope.js';
import { buildTelemetryEvent, telemetryStatus } from '../src/integrations/telemetry.js';
import { buildGameExportManifest } from '../src/game/export-manifest.js';
import { waterCollisionRecord } from '../src/game/water-collision.js';

const node = (id, name, position = [0, 0, 0]) => ({ id, name, transform: { p: position } });

test('W1-13 snapshot diff reports objects, clips and environment', () => {
  const previous = {
    objects: [node('a', 'Stage'), node('b', 'Old name', [1, 0, 0])],
    clips: [{ id: 'clip-1' }],
    env: { preset: 'studio' },
  };
  const next = {
    objects: [node('a', 'Stage', [2, 0, 0]), node('b', 'New name'), node('c', 'Crystal')],
    clips: [{ id: 'clip-2' }],
    env: { preset: 'cityNight' },
  };
  const diff = summarizeSnapshotDiff(previous, next);
  assert.deepEqual(diff.added, ['Crystal']);
  assert.deepEqual(diff.removed, []);
  assert.deepEqual(diff.changed, ['Stage', 'New name']);
  assert.deepEqual(diff.renamed, [{ from: 'Old name', to: 'New name' }]);
  assert.deepEqual(diff.clips, { added: 1, removed: 1 });
  assert.equal(diff.environmentChanged, true);
  assert.equal(diff.total, 7);
  assert.match(diffSummaryText(diff), /\+1 object/);
  assert.match(diffSummaryText(diff), /2 transformed/);
  assert.match(diffSummaryText(diff), /environment/);
  assert.equal(diffSummaryText(summarizeSnapshotDiff(previous, previous)), 'No visible changes');
});

test('W1-24 extensions and MIME types are checked together', () => {
  assert.equal(checkImportFile({ name: 'shot.png', size: 10, type: 'image/png' }).ok, true);
  assert.equal(checkImportFile({ name: 'shot.png', size: 10, type: 'text/html' }).ok, false);
  assert.equal(checkImportFile({ name: 'scene.glb', size: 10, type: '' }).ok, true, 'empty MIME is tolerated');
  assert.equal(checkImportFile({ name: 'scene.glb', size: 10, type: 'application/octet-stream' }).ok, true);
  assert.match(checkImportFile({ name: 'setup.exe', size: 10 }).message, /not a supported import type/);
});

test('W1-25 the drop queue validates, caps and drains sequentially', async () => {
  const files = [
    { name: 'a.glb', size: 10, type: '' },
    { name: 'b.png', size: 10, type: 'image/png' },
    { name: 'bad.exe', size: 10 },
  ];
  const queue = queueImportFiles(files);
  assert.equal(queue.accepted.length, 2);
  assert.equal(queue.rejected.length, 1);
  assert.match(queue.rejected[0].message, /not a supported import type/);

  const many = queueImportFiles(Array.from({ length: IMPORT_QUEUE_LIMIT + 2 }, (_, i) => ({ name: `${i}.obj`, size: 1, type: 'text/plain' })));
  assert.equal(many.accepted.length, IMPORT_QUEUE_LIMIT);
  assert.equal(many.rejected.length, 2);

  const order = [];
  const results = await drainImportQueue(queue, async (file) => {
    order.push(file.name);
    return [`${file.name}: ok`];
  });
  assert.deepEqual(order, ['a.glb', 'b.png']);
  assert.deepEqual(results, ['a.glb: ok', 'b.png: ok']);

  const recovered = await drainImportQueue(queue, async (file) => {
    if (file.name === 'a.glb') throw new Error('bad mesh');
    return [`${file.name}: ok`];
  });
  assert.equal(recovered.length, 2);
  assert.match(recovered[0], /a\.glb could not be imported: bad mesh/);
  assert.equal(recovered[1], 'b.png: ok');
});

test('W1-10 fatal markup escapes the error and includes diagnostics', () => {
  const html = fatalScreenHtml(new Error('<img src=x onerror=alert(1)>'), {
    diagnostics: { events: [{ message: '<script>bad()</script>' }] },
  });
  assert.equal(html.includes('<img'), false);
  assert.equal(html.includes('&lt;img'), true);
  assert.equal(html.includes('<script>bad()'), false);
  assert.match(html, /data-fatal-copy/);
  assert.match(html, /data-fatal-reload/);
  assert.equal(fatalScreenHtml('plain').includes('data-fatal-copy'), false);
});

test('W3-12 audio cues accept safe sources and seek', () => {
  assert.equal(validateAudioCueSource('https://cdn.example/cue.mp3').ok, true);
  assert.equal(validateAudioCueSource('/audio/cue.ogg').ok, true);
  assert.equal(validateAudioCueSource('data:audio/wav;base64,AAAA').ok, true);
  assert.equal(validateAudioCueSource('javascript:alert(1)').ok, false);
  assert.equal(validateAudioCueSource('').ok, false);

  const clip = {
    duration: 4,
    markers: [
      { id: 'm1', t: 1, label: 'Beat', kind: 'audio' },
      { id: 'm2', t: 2, label: 'Visual' },
    ],
  };
  assert.equal(clipAudioCues(clip).length, 1);
  assert.equal(audioCueAt(1.02, 0.05, clip).id, 'm1');
  assert.equal(audioCueAt(1.2, 0.05, clip), null);
});

test('W3-25 VFX tracks validate parameters and drive uniforms', () => {
  const made = createVfxTrack({ targetId: 'vfx-1', param: 'opacity', keys: [{ t: 0.5, v: 0.4 }, { t: 0, v: 1 }] });
  assert.equal(made.ok, true);
  assert.equal(made.track.path, 'vfx:opacity');
  assert.deepEqual(made.track.keys.map((key) => key.t), [0, 0.5]);
  assert.equal(createVfxTrack({ targetId: 'vfx-1', param: 'nope', keys: [{ t: 0, v: 1 }] }).ok, false);
  assert.equal(createVfxTrack({ targetId: 'vfx-1', param: 'opacity', keys: [] }).ok, false);

  const points = {
    isPoints: true,
    material: { uniforms: { uOpacity: { value: 1 } } },
    userData: { vfx: { params: {} } },
  };
  assert.equal(applyVfxTrackValue(points, 'vfx:opacity', 0.25), true);
  assert.equal(points.material.uniforms.uOpacity.value, 0.25);
  assert.equal(points.userData.vfx.params.opacity, 0.25);
  assert.equal(applyVfxTrackValue({}, 'vfx:opacity', 0.2), false);
});

test('W4-22 user scopes normalise and guard ownership', () => {
  assert.equal(normaliseUserId(''), ANONYMOUS_USER);
  assert.equal(normaliseUserId('User-ABC'), 'user-abc');
  assert.equal(normaliseUserId('bad user!'), null);
  assert.equal(scopedStorageKey('tggcu:assets', 'User-ABC'), 'tggcu:assets:user:user-abc');
  assert.equal(scopedStorageKey('tggcu:assets', 'bad user!'), null);
  const owned = stampOwner({ name: 'Scene' }, 'User-ABC');
  assert.deepEqual(owned.owner, { version: 1, id: 'user-abc' });
  assert.equal(assertDocumentOwner(owned, 'user-abc').ok, true);
  assert.equal(assertDocumentOwner(owned, 'other').ok, false);
  assert.equal(assertDocumentOwner({}, 'user-abc').adopted, true);
});

test('W4-44 telemetry is opt-in, allowlisted and strips private fields', () => {
  const store = {
    data: new Map(),
    readJSON(key, fallback) { return this.data.has(key) ? JSON.parse(this.data.get(key)) : fallback; },
    writeJSON(key, value) { this.data.set(key, JSON.stringify(value)); return true; },
  };
  assert.equal(buildTelemetryEvent('game.start', { score: 3 }, { store }), null);
  assert.equal(telemetryStatus(store).sends, false);
  store.writeJSON('tggcu:feature-flags:v1', { telemetry: true });
  const event = buildTelemetryEvent('game.start', {
    score: 3,
    email: 'player@example.com',
    token: 'secret',
    label: 'desktop',
    nested: { path: '/home/me' },
  }, { store, now: 123 });
  assert.deepEqual(event.properties, { score: 3, label: 'desktop' });
  assert.equal(event.at, 123);
  assert.equal(buildTelemetryEvent('unknown.event', {}, { store }), null);
});

test('W5-42 water collision metadata is carried in the export manifest', () => {
  assert.deepEqual(waterCollisionRecord({}), { version: 1, enabled: false, height: null, opacity: null });
  assert.deepEqual(waterCollisionRecord({ water: { enabled: true, height: 0.4567, opacity: 2 } }), {
    version: 1, enabled: true, height: 0.457, opacity: 1,
  });
  const manifest = buildGameExportManifest({
    environment: { preset: 'ocean', water: { enabled: true, height: 0.2, opacity: 0.7 } },
  });
  assert.deepEqual(manifest.collision.water, { version: 1, enabled: true, height: 0.2, opacity: 0.7 });
  assert.equal(buildGameExportManifest({}).collision.water.enabled, false);
});
