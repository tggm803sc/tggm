import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MAYA_CHAPTER,
  MAYA_CHAPTER_ID,
  MAYA_INTRO_MISSION_ID,
  MAYA_TAKE_MISSION_ID,
  MAYA_STORY_MISSIONS,
  MAYA_TERMS,
  mayaCompletion,
  mayaInvitation,
  mayaTerms,
  mayaTermsRecord,
  mayaUnlocked,
  recordMayaTerms,
} from '../src/world/maya-story.js';
import { FREIGHT_MISSION_ID } from '../src/world/cargo-freight.js';
import { chapterEightPath } from '../src/world/chapter-eight.js';
import { CHAPTERS, MISSIONS, missionById } from '../src/world/data/story.js';
import { missionAvailable, missionPrerequisites } from '../src/world/progression.js';
import { MISSION_EVENTS, createMissionRun, dispatchMissionEvent } from '../src/world/mission-state.js';

/** A career save whose only meaningful content is the completion list. */
function saveWith(completed = [], { flags = {}, world = true } = {}) {
  return {
    format: 'tgg-world-save',
    version: 1,
    profile: { id: 'maya-qa', name: 'Maya QA', careerId: 'artist', districtId: 'runway' },
    progress: { missionsCompleted: [...completed], missionsUnlocked: [], chapterId: 'ch7-studio' },
    ...(world ? { world: { story: { flags: { ...flags } } } } : {}),
  };
}

test('the chapter is registered with Maya and her two missions, in order', () => {
  assert.ok(CHAPTERS.some((chapter) => chapter.id === MAYA_CHAPTER_ID), 'Chapter 7 is in the story');
  assert.equal(MAYA_CHAPTER.number, 7);
  assert.deepEqual(MAYA_CHAPTER.missionIds, [MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID]);
  assert.deepEqual(
    MAYA_STORY_MISSIONS.map((mission) => mission.id),
    [MAYA_INTRO_MISSION_ID, MAYA_TAKE_MISSION_ID],
  );
  assert.equal(missionById(MAYA_INTRO_MISSION_ID).giverId, 'maya-osei');
  assert.equal(missionById(MAYA_INTRO_MISSION_ID).playableSceneId, 'scene-studio');
  assert.equal(missionById(MAYA_TAKE_MISSION_ID).playableSceneId, 'scene-studio');
});

test('Maya stays locked until the freight run is in the saved completion list', () => {
  const mission = missionById(MAYA_INTRO_MISSION_ID);
  const before = missionAvailable(saveWith([]), mission, MISSIONS);
  assert.equal(before.available, false, 'a new career cannot open the room');
  assert.match(before.reason, /Freight Run/i);

  const after = missionAvailable(saveWith([FREIGHT_MISSION_ID]), mission, MISSIONS);
  assert.equal(after.available, true, 'the completed freight run opens the room');
  assert.equal(mayaUnlocked(saveWith([FREIGHT_MISSION_ID])), true);
  assert.equal(mayaUnlocked(saveWith([])), false);
});

test('a forged story flag cannot open the chapter', () => {
  const forged = saveWith([], { flags: { 'maya-terms-artist': true, 'maya-invited': true } });
  assert.equal(mayaUnlocked(forged), false);
  assert.equal(missionAvailable(forged, missionById(MAYA_INTRO_MISSION_ID), MISSIONS).available, false);
  // The terms are readable, but they unlock nothing.
  assert.equal(mayaTerms(forged), 'artist');
});

test('a save without a world or story block still loads and stays locked', () => {
  const bare = saveWith([], { world: false });
  assert.equal(mayaUnlocked(bare), false);
  assert.equal(mayaTerms(bare), null);
  assert.equal(missionAvailable(bare, missionById(MAYA_INTRO_MISSION_ID), MISSIONS).available, false);
});

test('the two missions chain: the intro needs freight, the take needs the intro', () => {
  assert.deepEqual(missionPrerequisites(missionById(MAYA_INTRO_MISSION_ID), MISSIONS), [FREIGHT_MISSION_ID]);
  assert.deepEqual(missionPrerequisites(missionById(MAYA_TAKE_MISSION_ID), MISSIONS), [MAYA_INTRO_MISSION_ID]);

  const onlyFreight = saveWith([FREIGHT_MISSION_ID]);
  assert.equal(missionAvailable(onlyFreight, missionById(MAYA_INTRO_MISSION_ID), MISSIONS).available, true);
  assert.equal(missionAvailable(onlyFreight, missionById(MAYA_TAKE_MISSION_ID), MISSIONS).available, false);

  const both = saveWith([FREIGHT_MISSION_ID, MAYA_INTRO_MISSION_ID]);
  assert.equal(missionAvailable(both, missionById(MAYA_TAKE_MISSION_ID), MISSIONS).available, true);
});

test("Maya's invitation is in the shape the dialogue overlay plays", () => {
  // The overlay reads `line` off each line and `options` off the branch. A
  // script in another shape opens the box with no words in it, which is not a
  // conversation the player can get through.
  const invitation = mayaInvitation();
  assert.ok(invitation.lines.length >= 2);
  invitation.lines.forEach((line) => {
    assert.equal(typeof line.speakerId, 'string');
    assert.ok(line.speakerId.length > 0, 'every line names its speaker');
    assert.ok(typeof line.line === 'string' && line.line.length > 20, 'every line carries words to render');
    assert.equal(line.text, undefined, 'the overlay reads `line`, not `text`');
  });
  assert.ok(Array.isArray(invitation.branch?.options), 'the branch carries `options`');
  assert.deepEqual(
    invitation.branch.options.map((option) => option.id),
    MAYA_TERMS.map((terms) => terms.choiceId),
  );
  invitation.branch.options.forEach((option) => {
    assert.ok(option.label, 'a choice has a label');
    assert.ok(typeof option.response === 'string' && option.response.length > 10, 'a choice has a response');
  });
  // The challenge the overlay sends has to be one the mission accepts.
  const branches = MAYA_STORY_MISSIONS[0].branches;
  invitation.branch.options.forEach((option) => assert.ok(branches.includes(option.id)));
});

test('the terms are recorded once, survive a reload, and never touch the completion list', () => {
  const start = saveWith([FREIGHT_MISSION_ID]);
  const chosen = recordMayaTerms(start, 'terms-artist');
  assert.equal(chosen.world.story.flags[MAYA_TERMS[0].id], true);
  assert.equal(mayaTerms(chosen), 'artist');
  assert.deepEqual(chosen.progress.missionsCompleted, start.progress.missionsCompleted, 'terms are not a completion');

  // A replay that answers the same way is a no-op.
  assert.equal(recordMayaTerms(chosen, 'terms-artist'), chosen);
  // The reload path is JSON, so the flag has to survive it.
  assert.equal(mayaTerms(JSON.parse(JSON.stringify(chosen))), 'artist');
  // An unknown choice is refused rather than inventing a third agreement.
  assert.equal(recordMayaTerms(chosen, 'terms-nobody'), chosen);
  assert.equal(mayaTerms(recordMayaTerms(start, 'terms-producer')), 'producer');
});

const termsFlags = (save) =>
  Object.keys(save.world.story.flags).filter((flag) => /^maya-terms-/.test(flag)).length;

test('replaying the terms replaces the earlier agreement, never holds two', () => {
  const artist = recordMayaTerms(saveWith([FREIGHT_MISSION_ID]), 'terms-artist');

  // 7.1 replayed as the other role: the door just chosen is the one the save
  // walks through, so Chapter 8 cannot read the stale agreement.
  const producer = recordMayaTerms(artist, 'terms-producer');
  assert.equal(mayaTerms(producer), 'producer');
  assert.equal(producer.world.story.flags[MAYA_TERMS[1].id], true);
  assert.equal(producer.world.story.flags[MAYA_TERMS[0].id], undefined, 'the old agreement is cleared');
  assert.equal(termsFlags(producer), 1, 'one door at a time');
  assert.equal(chapterEightPath(producer), 'producer', 'Chapter 8 follows the latest answer');

  const back = recordMayaTerms(producer, 'terms-artist');
  assert.equal(mayaTerms(back), 'artist');
  assert.equal(mayaTermsRecord(back).choiceId, 'terms-artist');
  assert.equal(termsFlags(back), 1, 'still one door');
  assert.equal(chapterEightPath(back), 'artist');

  // A save that already holds both — hand-edited, or older than the guard — is
  // repaired by the next answer instead of leaving the path ambiguous.
  const both = {
    ...artist,
    world: { story: { flags: { ...artist.world.story.flags, [MAYA_TERMS[1].id]: true } } },
  };
  assert.equal(termsFlags(both), 2);
  assert.equal(termsFlags(recordMayaTerms(both, 'terms-producer')), 1);
});

test('every Chapter 7 objective is dispatchable by the mission engine', () => {
  // Chapter-unique ids, so the continuity check stays clean; each maps to the
  // room beat that actually plays it.
  const events = {
    'm7-enter-studio': 'enter-studio',
    'm7-meet-maya': 'dialogue-complete',
    'm7-build-loop': 'loop-built',
    'm7-play-for-maya': 'loop-played',
    'm7-save-session': 'session-saved',
  };
  for (const mission of MAYA_STORY_MISSIONS) {
    let run = createMissionRun({ missionId: mission.id, now: 1 }).run;
    for (const objective of mission.objectives) {
      assert.equal(MISSION_EVENTS[objective.id], events[objective.id], `${objective.id} maps to its event`);
      run = dispatchMissionEvent(run, { type: events[objective.id] }).run;
      assert.notEqual(run.currentObjectiveId, objective.id, `${objective.id} advanced`);
    }
    assert.equal(run.status, 'complete', `${mission.id} can be finished by the real events`);
  }
});

test('the completion card states the terms and promises no unlock', () => {
  const chosen = recordMayaTerms(saveWith([FREIGHT_MISSION_ID]), 'terms-producer');
  const intro = mayaCompletion(MAYA_INTRO_MISSION_ID, chosen);
  assert.match(intro.subtitle, /run the desk/i, 'the card quotes the agreement that was made');
  assert.ok(intro.rows.some((row) => /producer/i.test(row)), 'the row names the terms');
  const take = mayaCompletion(MAYA_TAKE_MISSION_ID, chosen);
  assert.match(take.subtitle, /Eight bars saved/);
  assert.equal(/unlock/i.test(JSON.stringify(intro) + JSON.stringify(take)), false, 'no card promises an unlock');
});
