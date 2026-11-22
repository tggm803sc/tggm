/**
 * Regression coverage for project persistence and undo/redo.
 *
 * Run with: npm test
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/core/state.js';
import { player, createEmptyClip } from '../src/anim/timeline.js';
import { addShot } from '../src/film/storyboard.js';
import {
  applyWorld,
  loadAutosave,
  loadLocal,
  redo,
  saveLocal,
  setProjectName,
  snapshot,
  undo,
} from '../src/core/project.js';
import { setupStudio } from '../test-support/studio-harness.js';

let studio;

beforeEach(() => {
  studio = setupStudio();
});

test('undo removes a new clip and restores the previous active clip', () => {
  const baselineIds = app.project.clips.map((clip) => clip.id);
  // This object is the snapshot that undo will restore. Before the fix it
  // shared the live clips array, so creating a clip changed history too.
  const baselineSnapshot = app.history.current;

  const clip = createEmptyClip('Regression Clip', 2.2);

  assert.deepEqual(
    app.project.clips.map((item) => item.name),
    ['Base Clip', 'Regression Clip'],
  );
  assert.equal(app.history.current.clips.length, 2);
  assert.equal(
    baselineSnapshot.clips.length,
    1,
    'the history snapshot must not share the live clips array',
  );
  assert.equal(app.project.activeClipId, clip.id);
  assert.equal(player.clip.id, clip.id);

  const undone = undo();
  assert.equal(undone.ok, true);
  assert.deepEqual(
    app.project.clips.map((item) => item.id),
    baselineIds,
    'undo must remove the clip, not just move the active selection',
  );
  assert.equal(app.project.activeClipId, studio.baseClip.id);
  assert.equal(player.clip.id, studio.baseClip.id);

  const redone = redo();
  assert.equal(redone.ok, true);
  assert.equal(app.project.clips.some((item) => item.id === clip.id), true);
  assert.equal(app.project.activeClipId, clip.id);
  assert.equal(player.clip.id, clip.id);
});

test('undo and redo remove and restore a film shot without sharing the film array', () => {
  const baselineShotIds = app.project.film.shots.map((shot) => shot.id);
  const baselineSnapshot = app.history.current;

  const shot = addShot({
    name: 'Regression Shot',
    duration: 2.1,
    subjectId: studio.char.id,
    clipId: studio.baseClip.id,
  });

  assert.equal(
    baselineSnapshot.film.shots.length,
    1,
    'the history snapshot must not share the live film shots array',
  );
  assert.equal(app.project.film.shots.at(-1).id, shot.id);

  const undone = undo();
  assert.equal(undone.ok, true);
  assert.deepEqual(
    app.project.film.shots.map((item) => item.id),
    baselineShotIds,
  );

  const redone = redo();
  assert.equal(redone.ok, true);
  const restored = app.project.film.shots.find((item) => item.id === shot.id);
  assert.ok(restored, 'redo must restore the shot');
  assert.equal(restored.clipId, studio.baseClip.id);
  assert.equal(restored.subjectId, studio.char.id);
});

test('undo and redo restore a character pose and expression', () => {
  const character = studio.char;
  const baselineExpression = { ...character.expression };
  const baselinePose = character.capturePose().quat.ForearmR;

  character.setExpression({ smile: 0.91, jaw: 0.2, browRaise: 0.42 });
  const changedPose = character.capturePose();
  changedPose.quat.ForearmR = [0, 0.38268343, 0, 0.92387953];
  character.applyPose(changedPose);
  snapshot('Pose regression');

  const undone = undo();
  assert.equal(undone.ok, true);
  const restored = app.characters.get('char_nova');
  assert.ok(restored, 'undo must rebuild the same character id');
  assert.deepEqual(restored.expression, baselineExpression);
  assert.deepEqual(restored.capturePose().quat.ForearmR, baselinePose);

  const redone = redo();
  assert.equal(redone.ok, true);
  const changed = app.characters.get('char_nova');
  assert.deepEqual(changed.expression, {
    ...baselineExpression,
    smile: 0.91,
    jaw: 0.2,
    browRaise: 0.42,
  });
  assert.deepEqual(changed.capturePose().quat.ForearmR, [0, 0.38268343, 0, 0.92387953]);
});

test('project documents enforce the shared format and version contract', () => {
  const base = {
    format: 'tgg-creative-universe',
    name: 'Version Contract',
    objects: [],
    clips: [],
    film: { title: 'Version', shots: [], fps: 30, aspect: '16:9' },
    env: { preset: 'studio' },
    cameras: [],
  };

  assert.doesNotThrow(() =>
    applyWorld({ ...base, version: 1 }, { silent: true, preserveCamera: true }),
  );
  assert.doesNotThrow(() => applyWorld(base, { silent: true, preserveCamera: true }));
  assert.throws(
    () => applyWorld({ ...base, version: 2 }, { silent: true }),
    /format version 2; this studio supports version 1/,
  );
  assert.throws(
    () => applyWorld({ ...base, version: 0 }, { silent: true }),
    /Unsupported project format version/,
  );
  assert.throws(
    () => applyWorld({ ...base, format: 'another-project' }, { silent: true }),
    /not a TGG Creative Universe project/,
  );
});

test('save and load round-trip characters, clips and film references, independently', () => {
  const character = studio.char;
  const savedExpression = { smile: 0.77, jaw: 0.18, browRaise: 0.31 };
  const expectedExpression = { ...character.expression, ...savedExpression };
  const savedPose = [0.25881905, 0, 0, 0.96592583];

  character.setExpression(savedExpression);
  const pose = character.capturePose();
  pose.quat.ForearmR = savedPose;
  character.applyPose(pose);

  const clip = createEmptyClip('Saved Clip', 2.4);
  const shot = addShot({
    name: 'Saved Shot',
    duration: 2.4,
    subjectId: character.id,
    clipId: clip.id,
  });
  setProjectName('Save Regression');

  const saved = saveLocal();
  assert.equal(saved.ok, true);

  const disk = loadAutosave();
  assert.equal(disk.name, 'Save Regression');
  assert.equal(disk.clips.find((item) => item.id === clip.id)?.duration, 2.4);
  assert.equal(disk.film.shots.find((item) => item.id === shot.id)?.clipId, clip.id);

  // Break the live project in every domain before loading it back.
  app.project.clips.length = 0;
  app.project.film.shots.length = 0;
  app.project.name = 'Broken Project';
  character.resetPose();
  character.setExpression({ smile: 0, jaw: 0, browRaise: 0 });

  const loaded = loadLocal();
  assert.equal(loaded.ok, true);
  assert.equal(app.project.name, 'Save Regression');

  const restoredCharacter = app.characters.get('char_nova');
  assert.ok(restoredCharacter, 'load must rebuild the character');
  assert.deepEqual(restoredCharacter.expression, expectedExpression);
  assert.deepEqual(restoredCharacter.capturePose().quat.ForearmR, savedPose);

  const restoredClip = app.project.clips.find((item) => item.id === clip.id);
  const restoredShot = app.project.film.shots.find((item) => item.id === shot.id);
  assert.equal(restoredClip?.duration, 2.4);
  assert.equal(restoredShot?.clipId, clip.id);
  assert.equal(restoredShot?.subjectId, 'char_nova');
  assert.equal(app.project.activeClipId, clip.id);
  assert.equal(player.clip?.id, clip.id);
  assert.deepEqual([app.history.past.length, app.history.future.length], [0, 0]);

  // applyWorld must take ownership of the exact snapshot object it receives;
  // aliasing would let later edits corrupt the saved source (or a history entry).
  const sourceClipCount = disk.clips.length;
  const sourceShotCount = disk.film.shots.length;
  applyWorld(disk, { preserveCamera: true, silent: true });
  app.project.clips.push({ id: 'clip_extra', name: 'Extra', duration: 1, tracks: [] });
  app.project.film.shots.push({ id: 'shot_extra', name: 'Extra' });
  assert.equal(
    disk.clips.length,
    sourceClipCount,
    'restored clips must not alias the source snapshot',
  );
  assert.equal(
    disk.film.shots.length,
    sourceShotCount,
    'restored film shots must not alias the source snapshot',
  );
});
