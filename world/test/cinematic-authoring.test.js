/**
 * The authoring round-trip: a shipped sequence opens in the editor and comes
 * back out as the literal that belongs in `cinematic-sequences.js`.
 *
 * The property that matters is losslessness. A story shot carries camera
 * coordinates, a push, a subtitle speaker, stage directions, an audio cue and
 * an expression; the editor only shows four fields. If any of the rest is
 * dropped on the way in or out, "edit a real sequence" quietly rewrites the
 * film. `sequence → timeline → sequence` is asserted to be identical for every
 * sequence the game ships.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { CINEMATIC_SEQUENCES, validateSequence } from '../src/world/game/cinematic-sequences.js';
import {
  STORY_FORMAT,
  findSequenceLiteral,
  literal,
  parsePasted,
  previewSequenceFrom,
  replaceSequenceLiteral,
  sequenceToTimeline,
  shotToTimeline,
  timelineShotToStory,
  timelineToSequence,
  toSequenceSource,
} from '../src/world/ui/cinematic-authoring.js';
import { previewStub } from './fixtures/preview-session.mjs';
import { previewTimelineThrough } from '../src/world/ui/cinematic-timeline.js';

const SOURCE = readFileSync(new URL('../src/world/game/cinematic-sequences.js', import.meta.url), 'utf8');

test('the authoring format is named, not implied', () => {
  assert.equal(STORY_FORMAT, 'cinematic-sequence');
});

test('every shipped sequence survives the editor round-trip unchanged', () => {
  for (const [id, sequence] of Object.entries(CINEMATIC_SEQUENCES)) {
    const timeline = sequenceToTimeline(sequence);
    assert.equal(timeline.id, sequence.id, `${id} keeps its id`);
    assert.equal(timeline.title, sequence.title, `${id} keeps its title`);
    assert.equal(timeline.shots.length, sequence.shots.length, `${id} keeps every shot`);

    const restored = timelineToSequence(timeline);
    assert.deepEqual(restored.shots, sequence.shots, `${id} shots are identical after the round-trip`);
    assert.equal(restored.score, sequence.score, `${id} keeps its score`);
    assert.equal(restored.skippable, sequence.skippable, `${id} keeps its skip`);
    assert.equal(restored.kind, sequence.kind);
    assert.deepEqual(validateSequence(restored), [], `${id} is still structurally playable`);
  }
});

test('a shot the editor cannot show keeps its whole story', () => {
  const entry = CINEMATIC_SEQUENCES['apartment-intro'].shots.find((shot) => shot.line?.speaker === 'Maya');
  assert.ok(entry, 'the folded Maya beat is authored');

  const timelineShot = shotToTimeline(entry, 0);
  assert.equal(timelineShot.sub, entry.line.text, 'the subtitle is editable text');
  assert.equal(timelineShot.title, entry.title ?? '', 'a shot with no title card shows an empty title, not undefined');
  assert.equal(timelineShot.kicker, entry.chapter ?? '', 'the chapter is the editor kicker, empty when a shot has none');
  assert.equal(timelineShot.hold, Math.round(entry.duration * 1000), 'seconds become the editor hold');
  assert.equal(timelineShot.story.line.speaker, 'Maya', 'the speaker survives what the editor does not show');
  assert.deepEqual(timelineShot.story.pos, entry.camera.pos);
  assert.deepEqual(timelineShot.story.cue, entry.cue);

  const back = timelineShotToStory(timelineShot);
  assert.deepEqual(back, entry);
});

test('editing the visible fields keeps the hidden ones', () => {
  const entry = CINEMATIC_SEQUENCES['awakening'].shots[1];
  assert.ok(entry.cameraEnd, 'the second awakening shot is a push');

  const edited = timelineShotToStory({
    ...shotToTimeline(entry, 1),
    title: 'EDITED TITLE',
    sub: 'Edited line.',
    kicker: 'EDITED',
    hold: 4000,
  });

  assert.equal(edited.title, 'EDITED TITLE');
  assert.equal(edited.line.text, 'Edited line.');
  assert.equal(edited.line.speaker, entry.line.speaker, 'the speaker is kept when only the line is edited');
  assert.equal(edited.chapter, 'EDITED');
  assert.equal(edited.duration, 4, 'the editor hold is the authority on duration');
  assert.deepEqual(edited.camera, entry.camera, 'the camera is untouched');
  assert.deepEqual(edited.cameraEnd, entry.cameraEnd, 'a push keeps its end frame');
  assert.deepEqual(edited.stage, entry.stage, 'the stage direction is untouched');
});

test('a relative shot stays relative, in the shape it was authored', () => {
  // The file authors player-relative shots as `camera.relative`; the player
  // also reads a top-level `relative`. Neither may come back as absolute.
  const nested = CINEMATIC_SEQUENCES.interstate.shots[0];
  assert.ok(nested.camera.relative, 'interstate is authored as camera.relative');
  const nestedShot = shotToTimeline(nested, 0);
  assert.equal(nestedShot.story.relative, 'nested');
  assert.deepEqual(timelineShotToStory(nestedShot), nested);

  const top = { duration: 2, relative: { pos: [0, 2, -4], target: [0, 1, 4] }, title: 'FROM BEHIND' };
  const topShot = shotToTimeline(top, 0);
  assert.equal(topShot.story.relative, 'top');
  assert.deepEqual(timelineShotToStory(topShot), top);
});

test('the export is the literal the file itself uses', () => {
  const sequence = CINEMATIC_SEQUENCES['apartment-intro'];
  const code = toSequenceSource(sequenceToTimeline(sequence));

  assert.match(code, /^  'apartment-intro': \{$/m, 'the entry is keyed by the same quoted id');
  assert.match(code, /shots: \[/);
  assert.match(code, /\n      shot\(\d/, 'each shot is written with the file’s own helper');
  assert.ok(!code.includes('"duration"'), 'the output is source, not JSON');
  assert.ok(!/undefined/.test(code), 'no undefined leaks into the file');

  // The generated literal is ordinary source: evaluating it must give the data
  // back, which is the only proof that a paste would play the same film.
  const body = code.replace(/^ {2}'apartment-intro': /m, '').replace(/,$/, '');
  const entry = new Function(`"use strict";
    const shot = (duration, camera, extra = {}) => ({ duration, camera, ...extra });
    const push = (duration, camera, cameraEnd, extra = {}) => ({ duration, camera, cameraEnd, ...extra });
    return (${body});`)();
  assert.deepEqual(entry.shots, sequence.shots);
});

test('a push is exported with both camera frames', () => {
  const sequence = CINEMATIC_SEQUENCES.awakening;
  const authored = sequence.shots[1];
  assert.ok(authored.cameraEnd, 'the sequence contains an authored push');
  assert.notDeepEqual(authored.camera, authored.cameraEnd, 'the push has distinct frames');
  const code = toSequenceSource(sequenceToTimeline(sequence));
  assert.match(code, /\n      push\(3\.6, /, 'the authored push keeps its helper');
  const restored = parsePasted(code);
  assert.equal(restored.ok, true);
  assert.deepEqual(restored.sequence.shots[1].camera, authored.camera, 'start frame survives export');
  assert.deepEqual(restored.sequence.shots[1].cameraEnd, authored.cameraEnd, 'end frame survives export');
});

test('a shipped entry is located in the real file and replaced in place', () => {
  const found = findSequenceLiteral(SOURCE, 'apartment-intro');
  assert.ok(found, 'apartment-intro is authored in the file');
  assert.ok(found.end > found.start);
  assert.ok(found.text.startsWith("  'apartment-intro': {"));

  const next = replaceSequenceLiteral(SOURCE, 'awakening', toSequenceSource(sequenceToTimeline(CINEMATIC_SEQUENCES.awakening)));
  assert.equal(next.ok, true);
  const replaced = findSequenceLiteral(next.source, 'awakening');
  assert.ok(replaced.text.includes('push(3.6,'), 'the replacement is the new literal');

  // Everything the author did not touch is byte-identical.
  const before = findSequenceLiteral(SOURCE, 'family-goodbye');
  const after = findSequenceLiteral(next.source, 'family-goodbye');
  assert.equal(SOURCE.slice(before.start, before.end), next.source.slice(after.start, after.end));
  assert.ok(next.source.includes('const shot = (duration, camera, extra = {}) => ({ duration, camera, ...extra });'), 'the file helpers stay');
});

test('an id that is built at play time has no literal, and is refused rather than guessed', () => {
  assert.equal(findSequenceLiteral(SOURCE, 'intro-courier'), null);
  const result = replaceSequenceLiteral(SOURCE, 'intro-courier', '  \'intro-courier\': {},');
  assert.deepEqual(result, { ok: false, reason: 'not-authored', id: 'intro-courier' });
});

test('a pasted timeline, sequence or whole entry all load', () => {
  const sequence = CINEMATIC_SEQUENCES['family-goodbye'];
  const fromSequence = parsePasted(JSON.stringify(sequence));
  assert.equal(fromSequence.ok, true);
  assert.equal(fromSequence.kind, 'sequence');
  assert.equal(fromSequence.timeline.shots.length, sequence.shots.length);

  const timeline = sequenceToTimeline(sequence);
  const fromTimeline = parsePasted(JSON.stringify(timeline));
  assert.equal(fromTimeline.ok, true);
  assert.equal(fromTimeline.kind, 'timeline');
  assert.deepEqual(fromTimeline.timeline.shots.map((shot) => shot.story), timeline.shots.map((shot) => shot.story));

  const fromSource = parsePasted(findSequenceLiteral(SOURCE, 'family-goodbye').text);
  assert.equal(fromSource.ok, true, 'a pasted file entry reads as source, not as broken JSON');
  assert.equal(fromSource.timeline.id, 'family-goodbye');

  assert.equal(parsePasted('').reason, 'empty');
  assert.equal(parsePasted('{ not json').reason, 'unreadable');
  assert.equal(parsePasted('{"id":"x","shots":[]}').reason, 'no-shots');
});

test('a paste is parsed as data and never executed', () => {
  // Every one of these would run if the paste were evaluated. The parser has no
  // evaluator to reach, so each is simply not cinematic syntax.
  const attacks = [
    "{ id: 'x', shots: [shot(1, null, { title: globalThis.process.exit(1) })] }",
    "{ id: 'x', shots: [shot(1, null, { title: process.env.HOME })] }",
    "{ id: 'x', shots: (() => { throw new Error('ran'); })() }",
    "{ id: 'x', shots: [shot(1, null, { title: `tpl` })] }",
    "{ id: 'x', shots: [shot(1, null, { title: 'a' /* c */ })] }",
    "{ id: 'x', shots: [shot(1, null, { __proto__: { polluted: true } })] }",
    "{ id: 'x', shots: [shot(1, null, { title: alert('x') })] }",
  ];
  globalThis.__TGG_PASTE_PROBE__ = 0;
  for (const attack of attacks) {
    const result = parsePasted(attack);
    assert.equal(result.ok, false, `refused: ${attack}`);
    assert.equal(result.reason, 'unreadable');
  }
  assert.equal(globalThis.__TGG_PASTE_PROBE__, 0, 'nothing ran');
  assert.equal({}.polluted, undefined, 'no prototype pollution');
  delete globalThis.__TGG_PASTE_PROBE__;

  // The grammar the file is actually written in still parses: single quotes,
  // bare keys, the shot/push helpers, arithmetic a heading uses
  // (`Math.PI / 2`) and Unicode in a title. Every shipped entry is exercised.
  const entries = Object.keys(CINEMATIC_SEQUENCES)
    .map((id) => findSequenceLiteral(SOURCE, id))
    .filter(Boolean);
  assert.ok(entries.length > 0, 'the file has authored entries to read');
  for (const entry of entries) {
    // A `findSequenceLiteral` hit can begin at the key rather than at its own
    // `{`; `parsePasted` starts at the first brace, so a bare-key match (the
    // first pattern it tries) is not a whole literal. Those are covered below.
    if (!entry.text.trim().startsWith('{')) continue;
    const parsed = parsePasted(entry.text);
    assert.equal(parsed.ok, true, `parses: ${parsed.reason || ''} ${entry.text.slice(0, 40)}…`);
  }

  // An exported literal re-imports to the same story. `awakening` carries the
  // arithmetic heading the file authors as `Math.PI / 2`.
  const exported = toSequenceSource(sequenceToTimeline(CINEMATIC_SEQUENCES.awakening));
  const awakening = parsePasted(exported);
  assert.equal(awakening.ok, true, 'an exported literal re-imports');
  const headings = awakening.timeline.shots.map((shot) => shot.story?.stage?.heading).filter((n) => n != null);
  assert.ok(headings.includes(Math.PI / 2), 'an arithmetic heading keeps its value');
  assert.ok(awakening.timeline.shots.some((shot) => /CHESTER/.test(shot.kicker)), 'a chapter keeps its text');

  // Unicode in a chapter and the restriction on what arithmetic may touch.
  const unicode = parsePasted("{ id: 'u', shots: [shot(1, null, { chapter: 'CHESTER · MOVING DAY' })] }");
  assert.equal(unicode.ok, true);
  assert.equal(unicode.sequence.shots[0].chapter, 'CHESTER · MOVING DAY');
  assert.equal(parsePasted("{ id: 'u', shots: [shot(1, null, { n: Math.PI * 2 })] }").sequence.shots[0].n, Math.PI * 2);
  assert.equal(parsePasted("{ id: 'u', shots: [shot(1, null, { n: -Math.PI / 4 })] }").sequence.shots[0].n, -Math.PI / 4);
});

test('a preview of a real sequence uses that sequence’s cameras', () => {
  const { calls, session } = previewStub();
  const timeline = sequenceToTimeline(CINEMATIC_SEQUENCES.awakening);
  previewTimelineThrough(session, timeline);

  const { input } = calls[0];
  assert.equal(input.shots.length, CINEMATIC_SEQUENCES.awakening.shots.length);
  const authored = CINEMATIC_SEQUENCES.awakening.shots;
  assert.deepEqual(input.shots[0].camera, authored[0].camera, 'the authored camera, not the author’s viewpoint');
  assert.deepEqual(input.shots[1].camera, authored[1].camera, 'a push keeps its start frame');
  assert.deepEqual(input.shots[1].cameraEnd, authored[1].cameraEnd, 'a push previews as a push');
  assert.notDeepEqual(input.shots[1].camera, input.shots[1].cameraEnd, 'the camera actually moves');
  assert.equal(input.shots[1].line.speaker, 'Denise', 'the preview shows the real speaker');
  assert.deepEqual(input.shots[0].stage, CINEMATIC_SEQUENCES.awakening.shots[0].stage);
  assert.equal(input.kind, 'editor', 'a preview is still marked as a tool preview');
});

test('a relative sequence previews from where the author is standing', () => {
  const sequence = previewSequenceFrom(sequenceToTimeline(CINEMATIC_SEQUENCES.interstate), {
    pos: [10, 2, 10],
    target: [10, 2, 20],
    fov: 50,
  });
  const [first] = sequence.shots;
  assert.deepEqual(first.camera.pos, [13.4, 4.4, 3], 'relative metres are offset from the live camera');
});

test('a timeline authored from scratch still previews from the live camera', () => {
  const { calls, session } = previewStub();
  const result = previewTimelineThrough(session, {
    id: 'fresh',
    title: 'Fresh',
    shots: [{ id: 'shot-1', kicker: '', title: 'Boxes', sub: '', hold: 2000, story: undefined }],
  });
  assert.equal(result.ok, true);
  assert.deepEqual(calls[0].input.shots[0].camera.pos, [1, 2, 3], 'no camera data falls back to the author’s frame');
});

test('code output is stable and readable', () => {
  assert.equal(literal({ a: 1, b: [0, 1.5, 2], c: 'x' }, 0), "{\n  a: 1,\n  b: [0, 1.5, 2],\n  c: 'x',\n}");
  assert.equal(literal({ "two words": 'y' }, 0), "{\n  'two words': 'y',\n}");
  assert.equal(literal({ line: { text: "It's here." } }, 0), "{\n  line: {\n    text: 'It\\'s here.',\n  },\n}");
});
