/**
 * Wave 40 — W5-29 export metadata manifest.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME_EXPORT_FORMAT, GAME_EXPORT_VERSION, PROJECT_FORMAT } from '../src/core/contracts.js';
import {
  GAME_MANIFEST_ELEMENT_ID,
  GAME_MANIFEST_FORMAT,
  GAME_MANIFEST_VERSION,
  buildGameExportManifest,
  manifestScriptTag,
} from '../src/game/export-manifest.js';

test('a manifest describes versions, scene counts and the export size', () => {
  const manifest = buildGameExportManifest({
    title: 'Salt Flats Run',
    createdAt: 500,
    studioVersion: '0.1.0',
    glbBytes: 1234.6,
    pickups: [[1, 2, 3], [4, 5, 6]],
    spawn: [1, 0, -2],
    fallbackY: -3,
    environment: { bottom: '#000000', horizon: '#111111', sun: '#ffffff', ground: '#222222', fog: '#333333', rim: '#444444', sky: '#999999' },
    character: 'Nova',
    playerTag: 'tgg-player',
    avatarBound: true,
    validation: { ok: true },
    warnings: ['one', 'two'],
  });

  assert.equal(manifest.format, GAME_MANIFEST_FORMAT);
  assert.equal(manifest.version, GAME_MANIFEST_VERSION);
  assert.equal(manifest.createdAt, 500);
  assert.equal(manifest.studio.version, '0.1.0');
  assert.equal(manifest.project.format, PROJECT_FORMAT);
  assert.deepEqual(manifest.game, { format: GAME_EXPORT_FORMAT, version: GAME_EXPORT_VERSION });
  assert.deepEqual(manifest.scene, {
    pickups: 2,
    spawn: [1, 0, -2],
    fallbackY: -3,
    pickupRadius: 1,
    character: 'Nova',
    playerTag: 'tgg-player',
    avatarBound: true,
  });
  assert.equal(manifest.environment.palette.bottom, '#000000');
  assert.equal(manifest.environment.palette.horizon, '#111111');
  assert.equal(manifest.environment.palette.rim, '#444444');
  assert.equal(manifest.environment.format, 'tgg-environment-manifest');
  assert.deepEqual(manifest.glb, { bytes: 1235, validationOk: true, warnings: 2 });
});

test('missing or malformed inputs fall back instead of producing NaN', () => {
  const manifest = buildGameExportManifest({ spawn: [1, 'x'], fallbackY: null, glbBytes: -4 });
  assert.equal(manifest.title, 'TGG Game');
  assert.equal(manifest.scene.pickups, 0);
  assert.deepEqual(manifest.scene.spawn, [1, 0, 0], 'only three finite coordinates survive');
  assert.equal(manifest.scene.fallbackY, 0);
  assert.equal(manifest.scene.character, 'Explorer');
  assert.equal(manifest.scene.avatarBound, false);
  assert.equal(Object.values(manifest.environment.palette).every((entry) => entry === null), true);
  assert.equal(manifest.environment.source.preset, null);
  assert.deepEqual(manifest.glb, { bytes: 0, validationOk: null, warnings: 0 });
});

test('the embedded script is valid JSON and cannot close its own tag', () => {
  const manifest = buildGameExportManifest({ title: '</script><b>break</b>', warnings: [] });
  const tag = manifestScriptTag(manifest);
  assert.match(tag, new RegExp(`^<script type="application/json" id="${GAME_MANIFEST_ELEMENT_ID}">`));
  assert.match(tag, /<\/script>$/);
  assert.ok(!tag.includes('</script><b>'), 'the title cannot close the script element');

  const inner = tag.slice(tag.indexOf('>') + 1, tag.lastIndexOf('</script>'));
  assert.equal(JSON.parse(inner).title, '</script><b>break</b>');
});

test('the manifest is a copy of the metadata, not a reference to scene lists', () => {
  const pickups = [[1, 1, 1]];
  const manifest = buildGameExportManifest({ pickups });
  pickups.push([2, 2, 2]);
  assert.equal(manifest.scene.pickups, 1, 'the count is taken at build time');
});
