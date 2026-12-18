/**
 * W3-03 track groups and W3-07 timeline snapping.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupStudio } from '../test-support/studio-harness.js';
import { setSelection } from '../src/core/state.js';
import {
  TIMELINE_SNAP_OPTIONS,
  addTransformKeys,
  clipTrackGroups,
  player,
  renameTrackGroup,
  seek,
  setTimelineSnap,
  setTrackGroup,
  snapTime,
  validateClip,
} from '../src/anim/timeline.js';

let studio;

beforeEach(() => {
  studio = setupStudio();
  setTimelineSnap('off');
});

const bone = (name) => ({
  targetId: 'char_nova',
  bone: name,
  path: 'quaternion',
  keys: [{ t: 0, v: [0, 0, 0, 1] }],
});

function seededClip() {
  const clip = studio.baseClip;
  clip.tracks = [
    bone('Hips'),
    bone('Spine'),
    { targetId: 'char_nova', path: 'expr:smile', keys: [{ t: 0, v: 0.2 }] },
    { targetId: 'prop_crystal', path: 'position', keys: [{ t: 0, v: [0, 0, 0] }] },
  ];
  return clip;
}

test('tracks group by target and can be moved into named groups', () => {
  const clip = seededClip();
  const groups = clipTrackGroups(clip);
  assert.deepEqual(groups.map((group) => group.id), ['char_nova', 'prop_crystal']);
  assert.equal(groups[0].label, 'Nova');
  assert.equal(groups[0].tracks.length, 3);
  assert.deepEqual(groups[0].indexes, [0, 1, 2]);
  assert.equal(groups[1].label, 'prop_crystal', 'an unknown target falls back to its id');

  const moved = setTrackGroup(clip, [2], 'Expressions');
  assert.equal(moved.ok, true, moved.message);
  assert.equal(moved.changed, 1);
  const afterMove = clipTrackGroups(clip);
  assert.deepEqual(afterMove.map((group) => group.label), ['Nova', 'Expressions', 'prop_crystal']);
  assert.equal(afterMove[0].tracks.length, 2);
  assert.equal(afterMove[1].tracks[0].path, 'expr:smile');
  assert.equal(afterMove[1].indexes[0], 2);

  const renamed = renameTrackGroup(clip, 'Expressions', 'Face');
  assert.equal(renamed.ok, true, renamed.message);
  assert.equal(clipTrackGroups(clip)[1].label, 'Face');

  assert.equal(setTrackGroup(clip, [0], '   ').ok, false);
  assert.equal(setTrackGroup(clip, [], 'Face').ok, false);
  assert.equal(renameTrackGroup(clip, 'Missing', 'Face').ok, false);
});

test('clips reject an empty track group name', () => {
  const clip = seededClip();
  assert.equal(validateClip(clip).ok, true);
  clip.tracks[0].group = '  ';
  const check = validateClip(clip);
  assert.equal(check.ok, false);
  assert.match(check.errors[0], /group must be a non-empty string/);
});

test('timeline snapping quantizes seeks and key insertions', () => {
  const clip = seededClip();
  assert.deepEqual(TIMELINE_SNAP_OPTIONS.map((option) => option.id), ['off', 'frame', '0.1', '0.25', '0.5']);
  assert.equal(snapTime(1.234), 1.234, 'off leaves the time untouched');

  setTimelineSnap('frame');
  assert.ok(Math.abs(snapTime(1.26) - 38 / 30) < 1e-9, 'frame snapping follows the clip fps');
  assert.equal(player.snap, 'frame');

  setTimelineSnap('0.25');
  assert.equal(snapTime(1.13), 1.25);
  seek(1.13);
  assert.equal(player.time, 1.25);

  seek(1.13, { snap: false });
  assert.equal(player.time, 1.13);

  setTimelineSnap('off');
  seek(1.13);
  assert.equal(player.time, 1.13);

  setTimelineSnap('unknown');
  assert.equal(player.snap, 'off', 'an unknown mode falls back to off');

  setTimelineSnap('0.5');
  setSelection([studio.char.group]);
  player.time = 1.13;
  const keyed = addTransformKeys();
  assert.equal(keyed.ok, true, keyed.message);
  const position = clip.tracks.find((track) => track.targetId === 'char_nova' && track.path === 'position' && !track.bone);
  assert.equal(position.keys[0].t, 1.0);
});
