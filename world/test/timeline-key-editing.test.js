/**
 * W3-08 multi-select timeline keys and W3-09 timeline copy/paste keys.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupStudio } from '../test-support/studio-harness.js';
import {
  clearKeySelection,
  copySelectedKeys,
  deleteSelectedKeys,
  isKeySelected,
  keyClipboard,
  pasteKeys,
  selectTimelineKey,
  selectedKeyCount,
  selectedKeyEntries,
  setTimelineSnap,
} from '../src/anim/timeline.js';

let studio;

beforeEach(() => {
  studio = setupStudio();
  setTimelineSnap('off');
  clearKeySelection();
  keyClipboard.tracks = [];
  keyClipboard.count = 0;
});

function seededClip() {
  const clip = studio.baseClip;
  clip.tracks = [
    {
      targetId: 'char_nova',
      path: 'position',
      group: 'Body',
      keys: [
        { t: 0, v: [0, 0, 0] },
        { t: 1, v: [1, 0, 0] },
      ],
    },
    { targetId: 'char_nova', bone: 'Hips', path: 'quaternion', keys: [{ t: 0.5, v: [0, 0, 0, 1] }] },
  ];
  return clip;
}

test('keys multi-select across tracks with additive and toggle clicks', () => {
  seededClip();
  assert.equal(selectedKeyCount(), 0);

  assert.equal(selectTimelineKey(0, 1).count, 1);
  assert.equal(isKeySelected(0, 1), true);
  assert.equal(isKeySelected(1, 1), false);

  assert.equal(selectTimelineKey(1, 0.5, { additive: true }).count, 2);
  assert.equal(selectTimelineKey(1, 0.5, { additive: true }).count, 1, 'additive click toggles a key off');
  assert.equal(selectTimelineKey(0, 0).count, 1, 'plain click replaces the selection');
  assert.equal(selectedKeyEntries()[0].key.t, 0);

  const clip = seededClip();
  selectTimelineKey(0, 1);
  clip.id = 'clip_other';
  assert.equal(selectedKeyCount(), 0, 'switching clips clears the selection');
});

test('selected keys delete across tracks and drop empty tracks', () => {
  const clip = seededClip();
  selectTimelineKey(0, 0);
  selectTimelineKey(1, 0.5, { additive: true });

  const result = deleteSelectedKeys();
  assert.equal(result.ok, true, result.message);
  assert.equal(result.count, 2);
  assert.deepEqual(clip.tracks.map((track) => track.path), ['position']);
  assert.deepEqual(clip.tracks[0].keys.map((key) => key.t), [1]);
  assert.equal(selectedKeyCount(), 0);
  assert.equal(deleteSelectedKeys().ok, false);
  assert.equal(copySelectedKeys().ok, false);
});

test('copy and paste keeps offsets, values and track groups', () => {
  const clip = seededClip();
  selectTimelineKey(0, 1);
  selectTimelineKey(1, 0.5, { additive: true });

  const copied = copySelectedKeys();
  assert.equal(copied.ok, true, copied.message);
  assert.equal(copied.count, 2);
  assert.equal(copied.tracks, 2);
  assert.equal(copied.base, 0.5);

  clip.tracks = [];
  const pasted = pasteKeys({ at: 2 });
  assert.equal(pasted.ok, true, pasted.message);
  assert.equal(pasted.count, 2);

  const position = clip.tracks.find((track) => track.path === 'position');
  assert.deepEqual(position.keys.map((key) => key.t), [2.5], 'offsets are relative to the earliest copied key');
  assert.deepEqual(position.keys[0].v, [1, 0, 0]);
  assert.equal(position.group, 'Body', 'track groups survive a paste into a new track');

  const hips = clip.tracks.find((track) => track.bone === 'Hips');
  assert.deepEqual(hips.keys.map((key) => key.t), [2]);
  assert.deepEqual(hips.keys[0].v, [0, 0, 0, 1]);
  assert.equal(clip.duration, 2.5);
});

test('pasting onto an existing key replaces its value instead of duplicating it', () => {
  const clip = seededClip();
  selectTimelineKey(0, 1);
  copySelectedKeys();

  const pasted = pasteKeys({ at: 1 });
  assert.equal(pasted.ok, true, pasted.message);
  assert.deepEqual(clip.tracks[0].keys.map((key) => key.t), [0, 1]);
  assert.deepEqual(clip.tracks[0].keys.find((key) => key.t === 1).v, [1, 0, 0]);
  assert.equal(selectedKeyCount(), 0);
});

test('paste honours the timeline snap quantum and refuses an empty clipboard', () => {
  const clip = seededClip();
  clip.tracks = [{ targetId: 'char_nova', path: 'scale', keys: [{ t: 0.1, v: [2, 2, 2] }] }];
  selectTimelineKey(0, 0.1);
  copySelectedKeys();

  setTimelineSnap('0.5');
  const pasted = pasteKeys({ at: 1.13 });
  assert.equal(pasted.at, 1, 'the paste origin snaps like a seek');
  assert.deepEqual(clip.tracks[0].keys.map((key) => key.t), [0.1, 1]);

  keyClipboard.tracks = [];
  const empty = pasteKeys({ at: 0 });
  assert.equal(empty.ok, false);
  assert.match(empty.message, /Copy timeline keys first/);
});
