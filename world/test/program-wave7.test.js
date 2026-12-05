/**
 * Wave 7 — cross-workstream platform batch.
 *
 * W1-26 export filename hygiene, W4-24 remote asset allowlist, W3-06 key
 * easing, W3-10 loop region and W3-11 clip markers.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeFilename } from '../src/core/files.js';
import {
  isRemoteAssetAllowed,
  remoteAssetUrlError,
  setRemoteAssetAllowlist,
} from '../src/integrations/remote.js';
import {
  addMarker,
  clipMarkers,
  copySelectedKeys,
  loopRegion,
  pasteKeys,
  player,
  removeMarker,
  sampleTrack,
  selectTimelineKey,
  setLoopRegion,
  setSelectedKeyEasing,
  tick,
  validateClip,
} from '../src/anim/timeline.js';
import { setupStudio } from '../test-support/studio-harness.js';

test('export filenames are reduced to safe leaf names', () => {
  assert.equal(sanitizeFilename('Scene 01.glb'), 'Scene 01.glb');
  assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd', 'path segments cannot escape');
  assert.equal(sanitizeFilename('C:\\Users\\nova\\shot.png'), 'shot.png');
  assert.equal(sanitizeFilename('a<b>c:d"e|f?g*h.json'), 'a-b-c-d-e-f-g-h.json');
  assert.equal(sanitizeFilename('  .hidden.  '), 'hidden');
  assert.equal(sanitizeFilename(''), 'tgg-export');
  assert.equal(sanitizeFilename('   '), 'tgg-export');
  assert.equal(sanitizeFilename('con'), '_con', 'reserved device names are escaped');
  assert.equal(sanitizeFilename('NUL.json'), '_NUL.json');
  assert.equal(sanitizeFilename('project.tggcu.json', { maxLength: 12 }), 'project.json', 'the extension survives truncation');
  assert.equal(sanitizeFilename('x'.repeat(200), { fallback: 'clip.glb' }).length, 120);
  assert.equal(sanitizeFilename('shot', { fallback: 'fallback' }), 'shot');
  assert.equal(sanitizeFilename('切り抜き.png'), '切り抜き.png', 'unicode names are kept');
});

test('remote assets are limited to https hosts on the allowlist', () => {
  setRemoteAssetAllowlist(['assets.example.com']);
  assert.equal(isRemoteAssetAllowed('https://cdn.jsdelivr.net/npm/model.glb'), true);
  assert.equal(isRemoteAssetAllowed('https://assets.example.com/rigs/nova.glb'), true);
  assert.equal(isRemoteAssetAllowed('http://localhost:3000/model.glb'), true, 'loopback http is a development affordance');
  assert.match(remoteAssetUrlError('http://assets.example.com/model.glb'), /https/);
  assert.match(remoteAssetUrlError('https://evil.example.net/model.glb'), /allowlist/);
  assert.match(remoteAssetUrlError('https://user:secret@cdn.jsdelivr.net/model.glb'), /credentials/);
  assert.match(remoteAssetUrlError('not a url'), /not valid/);
  assert.match(remoteAssetUrlError('file:///etc/passwd'), /https/);
  assert.deepEqual(setRemoteAssetAllowlist([]), [
    'raw.githubusercontent.com',
    'cdn.jsdelivr.net',
    'unpkg.com',
    'threejs.org',
    'localhost',
    '127.0.0.1',
    '[::1]',
  ]);
});

test('key easing shapes the sample without changing the default smooth curve', () => {
  setupStudio();
  const smooth = { targetId: 'char_nova', path: 'position', keys: [{ t: 0, v: 0 }, { t: 1, v: 1 }] };
  assert.equal(sampleTrack(smooth, 0.25), 0.15625, 'keys keep the original smoothstep curve');

  const linear = { targetId: 'char_nova', path: 'position', keys: [{ t: 0, v: 0, ease: 'linear' }, { t: 1, v: 1 }] };
  assert.equal(sampleTrack(linear, 0.25), 0.25);
  assert.equal(sampleTrack(linear, 0.5), 0.5);

  const easeIn = { targetId: 'char_nova', path: 'position', keys: [{ t: 0, v: 0, ease: 'easeIn' }, { t: 1, v: 1 }] };
  assert.equal(sampleTrack(easeIn, 0.5), 0.25);
  const easeOut = { targetId: 'char_nova', path: 'position', keys: [{ t: 0, v: 0, ease: 'easeOut' }, { t: 1, v: 1 }] };
  assert.equal(sampleTrack(easeOut, 0.5), 0.75);
  const inOut = { targetId: 'char_nova', path: 'position', keys: [{ t: 0, v: 0, ease: 'easeInOut' }, { t: 1, v: 1 }] };
  assert.equal(sampleTrack(inOut, 0.25), 0.125);
  const step = { targetId: 'char_nova', path: 'position', keys: [{ t: 0, v: 0, ease: 'step' }, { t: 1, v: 1 }] };
  assert.equal(sampleTrack(step, 0.99), 0);

  const vector = { targetId: 'char_nova', path: 'position', keys: [{ t: 0, v: [0, 0, 0], ease: 'linear' }, { t: 1, v: [10, 10, 10] }] };
  assert.deepEqual(sampleTrack(vector, 0.5), [5, 5, 5]);

  player.clip.tracks.push(linear);
  selectTimelineKey(0, 0);
  const applied = setSelectedKeyEasing('easeIn');
  assert.equal(applied.ok, true);
  assert.equal(player.clip.tracks[0].keys[0].ease, 'easeIn');
  assert.equal(setSelectedKeyEasing('smooth').ok, true);
  assert.equal('ease' in player.clip.tracks[0].keys[0], false, 'smooth is the implicit default');

  selectTimelineKey(0, 0);
  copySelectedKeys();
  const pasted = pasteKeys({ at: 1.2 });
  assert.equal(pasted.ok, true);
  const plainKey = player.clip.tracks[0].keys.find((key) => Math.abs(key.t - 1.2) < 0.01);
  assert.equal(plainKey.ease, undefined, 'a smooth key copies without an explicit easing');
  selectTimelineKey(0, 1.2);
  setSelectedKeyEasing('linear');
  copySelectedKeys();
  pasteKeys({ at: 1.6 });
  assert.equal(
    player.clip.tracks[0].keys.find((key) => Math.abs(key.t - 1.6) < 0.01)?.ease,
    'linear',
    'copy/paste keeps the easing',
  );
});

test('the loop region wraps playback inside its bounds', () => {
  setupStudio();
  assert.deepEqual(loopRegion(), { start: 0, end: 2, active: false });
  const set = setLoopRegion(0.5, 1.5);
  assert.equal(set.ok, true);
  assert.deepEqual(loopRegion(), { start: 0.5, end: 1.5, active: true });

  player.time = 1.4;
  player.playing = true;
  player.clip.loop = true;
  tick(0.2);
  assert.equal(Number(player.time.toFixed(2)), 0.6, 'playback wraps to the region start');

  player.time = 1.9;
  tick(0.1);
  assert.equal(Number(player.time.toFixed(2)), 0.6, 'a playhead outside the region re-enters at its start');

  player.time = 1.4;
  player.clip.loop = false;
  tick(0.2);
  assert.equal(player.time, 1.5, 'without loop the playhead stops at the region end');
  assert.equal(player.playing, false);
  player.clip.loop = true;

  assert.match(setLoopRegion(1.5, 0.5).message, /end must be after/);
  assert.equal(validateClip(player.clip).ok, true);
  player.clip.loopStart = 1.8;
  player.clip.loopEnd = 0.4;
  assert.match(validateClip(player.clip).errors.join(' '), /loop region/);
});

test('clip markers add, sort, validate and remove', () => {
  setupStudio();
  const clip = player.clip;
  assert.deepEqual(clipMarkers(), []);

  const late = addMarker(1.25, 'Drop');
  assert.equal(late.ok, true);
  assert.equal(late.marker.label, 'Drop');
  const early = addMarker(0.4);
  assert.equal(early.marker.label, 'Marker 2', 'unlabelled markers are numbered');
  assert.deepEqual(clipMarkers().map((marker) => marker.t), [0.4, 1.25], 'markers stay sorted by time');
  assert.equal(new Set(clipMarkers().map((marker) => marker.id)).size, 2, 'ids are unique');
  assert.equal(validateClip(clip).ok, true);

  const clamped = addMarker(9, 'End');
  assert.equal(clamped.marker.t, 2, 'markers clamp to the clip');
  removeMarker(clamped.marker.id);

  assert.equal(removeMarker('missing').ok, false);
  assert.equal(removeMarker(late.marker.id).ok, true);
  assert.deepEqual(clipMarkers().map((marker) => marker.label), ['Marker 2']);

  clip.markers.push({ id: early.marker.id, t: 0.2, label: 'Duplicate' });
  assert.match(validateClip(clip).errors.join(' '), /repeated/);
  clip.markers = [{ id: 'm1', t: 0.2, label: '  ' }];
  assert.match(validateClip(clip).errors.join(' '), /needs a label/);
  clip.markers = [{ id: 'm1', t: 99, label: 'Outside' }];
  assert.match(validateClip(clip).errors.join(' '), /outside the clip/);
});
