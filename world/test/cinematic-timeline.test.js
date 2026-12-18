import test from 'node:test';
import assert from 'node:assert/strict';

import { previewStub } from './fixtures/preview-session.mjs';
import {
  MAX_HOLD,
  MIN_HOLD,
  TIMELINE_VERSION,
  addShot,
  createTimeline,
  fromJSON,
  moveShot,
  normalizeShot,
  removeShot,
  starterTimeline,
  timelineDuration,
  toJSON,
  updateShot,
  validateTimeline,
  openTimelineEditor,
  previewTimelineThrough,
} from '../src/world/ui/cinematic-timeline.js';

test('the editor model owns no cinematic player', async () => {
  const module = await import('../src/world/ui/cinematic-timeline.js');
  assert.equal(module.playCinematic, undefined, 'playback stays in the session engine');
  assert.equal(module.cinematicSeen, undefined, 'story seen-state stays in the save');
});

test('a shot is normalised rather than trusted', () => {
  const shot = normalizeShot({ title: 'TGG World', hold: 10, transition: 'hologram', camera: { move: 'orbit' } }, 0);
  assert.equal(shot.hold, MIN_HOLD, 'a hold below the floor is lifted to it');
  assert.equal(shot.transition, 'dissolve', 'an unknown transition falls back');
  assert.equal(shot.camera.move, 'push', 'an unknown camera move falls back');
  assert.equal(shot.id, 'shot-1');

  assert.equal(normalizeShot({ hold: 999999 }).hold, MAX_HOLD, 'a hold above the ceiling is clamped');
});

test('a timeline reports its own structural problems', () => {
  const empty = createTimeline({ id: '', shots: [] });
  const problems = validateTimeline(empty);
  assert.ok(problems.some((line) => /id/.test(line)));
  assert.ok(problems.some((line) => /at least one shot/.test(line)));
  assert.deepEqual(validateTimeline(null), ['Not a timeline.']);

  const good = createTimeline({ id: 'ok', title: 'Ok', shots: [{ title: 'A', hold: 1400 }] });
  assert.deepEqual(validateTimeline(good), []);
  assert.equal(good.version, TIMELINE_VERSION);
});

test('the editor adds, edits, reorders and removes the same data it exports', () => {
  let timeline = createTimeline({
    id: 'edit',
    shots: [
      { title: 'One', hold: 1000 },
      { title: 'Two', hold: 1000 },
    ],
  });
  timeline = addShot(timeline, { title: 'Three', hold: 1200 });
  assert.deepEqual(timeline.shots.map((shot) => shot.title), ['One', 'Two', 'Three']);

  timeline = updateShot(timeline, 2, { title: 'Three (edited)', hold: 1500 });
  assert.equal(timeline.shots[2].title, 'Three (edited)');
  assert.equal(timeline.shots[2].hold, 1500);

  timeline = moveShot(timeline, 2, 0);
  assert.deepEqual(timeline.shots.map((shot) => shot.title), ['Three (edited)', 'One', 'Two']);

  timeline = removeShot(timeline, 1);
  assert.deepEqual(timeline.shots.map((shot) => shot.title), ['Three (edited)', 'Two']);
  assert.equal(timelineDuration(timeline), 2500);

  const round = fromJSON(toJSON(timeline));
  assert.deepEqual(round, timeline, 'export and import are lossless');
  assert.equal(fromJSON('{ not json'), null);
});

test('a new authoring session starts from a neutral, valid timeline', () => {
  const starter = starterTimeline();
  assert.equal(starter.id, 'new-cinematic');
  assert.equal(starter.shots.length, 1);
  assert.deepEqual(validateTimeline(starter), []);
  assert.ok(!/tgg|chester|charlotte/i.test(JSON.stringify(starter)), 'no story content is duplicated into the tool');
});

test('a preview is played by the session player, anchored to its live camera', () => {
  const { calls, session } = previewStub();
  const timeline = createTimeline({
    id: 'preview',
    title: 'Preview',
    shots: [
      { kicker: 'ONE', title: 'First', sub: 'Line one', hold: 1200 },
      { kicker: 'TWO', title: 'Second', hold: 2400 },
    ],
  });
  const onEnd = () => {};
  const result = previewTimelineThrough(session, timeline, { onEnd });

  assert.equal(result.ok, true);
  assert.equal(calls.length, 1, 'exactly one player is asked to play');
  const { input, opts } = calls[0];
  assert.equal(opts.onEnd, onEnd, 'the editor restores itself when the player ends');
  assert.equal(input.shots.length, 2);
  assert.equal(input.shots[0].duration, 1.2, 'holds become wall-clock seconds');
  assert.equal(input.shots[1].duration, 2.4);
  assert.deepEqual(input.shots[0].camera.pos, [1, 2, 3], 'the shot starts at the live camera');
  assert.equal(input.shots[1].chapter, 'TWO');
  assert.equal(input.shots[0].line.text, 'Line one');
  assert.equal(input.skippable, true);
});

test('a preview refuses an empty timeline or a session without a player', () => {
  const { calls, session } = previewStub();
  assert.deepEqual(previewTimelineThrough(session, createTimeline({ id: 'empty' })), { ok: false, reason: 'empty-timeline' });
  assert.deepEqual(previewTimelineThrough(null, starterTimeline()), { ok: false, reason: 'no-session' });
  assert.equal(calls.length, 0);
});

test('the editor is inert without a document', () => {
  assert.equal(openTimelineEditor({ timeline: starterTimeline() }), null);
});
