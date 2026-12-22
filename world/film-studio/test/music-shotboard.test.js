import assert from 'node:assert/strict';
import test from 'node:test';
import { CAMERA_REFERENCES, compileApprovedCut, footageFits, makeShot, makeTrack } from '../src/music-shotboard.js';

const track = makeTrack({title: 'TGG Original', bpm: 120});
const shot = (label, beat, clipLength = 2) => makeShot({ label, beat, cameraId: 'apartment-intro:2', clipStart: 0.25, clipLength }, track);
const clip = { filename: 'take.webm', playable: true, duration: 3 };
test('beat cues and trim point use a real authored game camera without making it a capture', () => {
  const s = shot('Recording corner', 5);
  assert.equal(s.timelineStartMs, 2000);
  assert.equal(s.clipStartMs, 250);
  assert.deepEqual(s.camera.camera.position, [13.4, 1.6, 0.9]);
  assert.ok(CAMERA_REFERENCES.includes(s.camera));
  assert.equal(footageFits(s, clip), true);
  assert.equal(footageFits(s, {...clip, duration: 2}), false);
  assert.equal(footageFits(s, {...clip, duration: Infinity}), false);
});
test('only approved playable sources are emitted and sorted into editorial positions', () => {
  const edit = compileApprovedCut({track, shots:[
    {shot:shot('Third planned shot',9), approved:true, media:clip},
    {shot:shot('First planned shot',1), approved:true, media:clip},
    {shot:shot('Missing file',13), approved:true, media:null},
    {shot:shot('Unreviewed file',5), approved:false, media:clip},
  ]});
  assert.equal(edit.excludedCount,2);
  assert.deepEqual(edit.cuts.map((s)=>s.label), ['First planned shot','Third planned shot']);
  assert.equal(edit.cuts[0].sourceFile, clip.filename);
});
test('bad camera presets, empty numbers, overlapping cuts and beyond-track cuts are blocked', () => {
  assert.throws(() => makeTrack({title: 'Song', bpm:''}), /BPM/);
  assert.throws(() => makeShot({ label:'Fake', cameraId:'not-a-camera', beat:1, clipStart:0, clipLength:1 }, track), /camera reference/);
  const row1 = {shot:shot('First',1), approved:true, media:clip};
  const row2 = {shot:shot('Overlap',2), approved:true, media:clip};
  assert.throws(() => compileApprovedCut({track, shots:[row1,row2]}), /overlap/);
  assert.throws(() => compileApprovedCut({track, shots:[row1], soundtrack:{filename:'track.wav',duration:1}}), /extends past/);
  assert.throws(() => compileApprovedCut({track, shots:[]}), /Approve a playable take/);
});
