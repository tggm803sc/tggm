/**
 * TGG World — every chapter room beat resolves to something that runs.
 *
 * The failure this pins: a beat whose handler name was renamed at the call site
 * but never defined. The prompt still rendered, the press did nothing, and the
 * mission stood still with the player inside it — and nothing failed loudly.
 * These tests resolve each beat through the registry and check that the session
 * only calls chapter functions it actually defines.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

import {
  CHAPTER_PERFORM_STEPS,
  CHAPTER_ROOM_HANDLERS,
  CHAPTER_STUDIO_BRIEFS,
  CHAPTER_TALK_STEPS,
  chapterRoomHandler,
} from '../src/world/chapter-rooms.js';
import { CHAPTER_EIGHT_MISSIONS } from '../src/world/chapter-eight.js';
import { CHAPTER_NINE_MISSIONS } from '../src/world/chapter-nine.js';
import { MISSIONS, missionById } from '../src/world/data/story.js';
import { MISSION_EVENTS } from '../src/world/mission-state.js';

const CHAPTER_MISSIONS = [...CHAPTER_EIGHT_MISSIONS, ...CHAPTER_NINE_MISSIONS];
const SESSION_SOURCE = readFileSync(new URL('../src/world/game/session.js', import.meta.url), 'utf8');

test('every Chapter 8 and 9 beat resolves to a room handler', () => {
  for (const mission of CHAPTER_MISSIONS) {
    const beats = missionById(mission.id)?.implementation?.beats || [];
    assert.ok(beats.length > 0, `${mission.id} has beats`);
    for (const beat of beats) {
      const handler = chapterRoomHandler(beat);
      assert.ok(handler, `${mission.id}: beat "${beat}" has no handler`);
      assert.ok(handler.prompt.length > 0, `${beat} needs a prompt`);
      // A talk beat is at a person, so its "elsewhere" text is silence; the
      // console and the stage always have a where-to-stand line.
      if (handler.kind !== 'talk') assert.ok(handler.idle, `${beat} needs an idle line`);
    }
  }
});

test('every beat answers a mission event, and every objective has a beat', () => {
  for (const mission of CHAPTER_MISSIONS) {
    const beats = mission.implementation.beats;
    for (const beat of beats) {
      const [kind, objectiveId] = beat.split(':');
      assert.ok(CHAPTER_ROOM_HANDLERS[kind], `${beat} uses a known room (${kind})`);
      assert.ok(MISSION_EVENTS[objectiveId], `${objectiveId} has no mission event`);
    }
    for (const objective of mission.objectives) {
      assert.ok(
        beats.some((beat) => beat.endsWith(`:${objective.id}`)),
        `${mission.id}: objective ${objective.id} has no beat to start it`,
      );
    }
  }
});

test('talk and console handlers return a script with lines; perform handlers do not need one', () => {
  assert.ok(Object.keys(CHAPTER_TALK_STEPS).length >= 8);
  assert.ok(Object.keys(CHAPTER_STUDIO_BRIEFS).length >= 2);
  assert.ok(Object.keys(CHAPTER_PERFORM_STEPS).length >= 2);
  for (const [objectiveId, entry] of Object.entries({ ...CHAPTER_TALK_STEPS, ...CHAPTER_STUDIO_BRIEFS })) {
    assert.equal(typeof entry.script, 'function', `${objectiveId} has a script`);
    const script = entry.script();
    assert.ok(Array.isArray(script.lines) && script.lines.length > 0, `${objectiveId} speaks at least one line`);
    for (const line of script.lines) {
      assert.ok(line.speakerId && line.line, `${objectiveId} lines need a speaker and text`);
    }
  }
  for (const [objectiveId, entry] of Object.entries(CHAPTER_PERFORM_STEPS)) {
    assert.equal(entry.script, undefined, `${objectiveId} is a set, not a conversation`);
  }
});

test('a malformed or unknown beat is refused rather than guessed', () => {
  assert.equal(chapterRoomHandler('m8-read-the-bill'), null, 'no kind, no handler');
  assert.equal(chapterRoomHandler('talk:'), null, 'no objective, no handler');
  assert.equal(chapterRoomHandler('dance:m8-read-the-bill'), null, 'unknown room');
  assert.equal(chapterRoomHandler('talk:m9-99-nowhere'), null, 'unknown objective');
  assert.equal(chapterRoomHandler(null), null);
});

test('the session only calls chapter functions it defines', () => {
  const defined = new Set([...SESSION_SOURCE.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((match) => match[1]));
  const called = new Set([...SESSION_SOURCE.matchAll(/\b((?:start|run)Chapter[A-Za-z]+)\s*\(/g)].map((match) => match[1]));
  assert.ok(called.size > 0, 'the session should call its chapter handlers');
  for (const name of called) {
    assert.ok(defined.has(name), `session.js calls ${name}() but never defines it`);
  }
  // The specific regression: the renamed helper must exist as a definition.
  assert.ok(defined.has('startChapterStudioSide'), 'the studio brief helper is defined');
  assert.equal(defined.has('startChapterEightSide'), false, 'the old name is gone, not half-renamed');
});

test('the registry covers the rooms the story actually uses', () => {
  const kinds = new Set(
    CHAPTER_MISSIONS.flatMap((mission) => mission.implementation.beats.map((beat) => beat.split(':')[0])),
  );
  assert.deepEqual([...kinds].sort(), ['console', 'perform', 'talk']);
  for (const kind of kinds) assert.ok(CHAPTER_ROOM_HANDLERS[kind], `${kind} is registered`);
});

test('a chapter beat is not a mission on its own', () => {
  // The registry is beats, not missions: it must not swallow an unrelated
  // mission's objectives, or a missing entry would look resolved.
  for (const mission of MISSIONS) {
    if (CHAPTER_MISSIONS.some((chapter) => chapter.id === mission.id)) continue;
    for (const beat of mission.implementation?.beats || []) {
      const [kind, objectiveId] = beat.split(':');
      if (!CHAPTER_ROOM_HANDLERS[kind]) continue;
      assert.equal(chapterRoomHandler(beat), null, `${mission.id}: ${objectiveId} belongs to another room system`);
    }
  }
});
