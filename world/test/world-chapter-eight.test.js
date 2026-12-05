import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ARTIST_BILL_CHOICES,
  CHAPTER_EIGHT,
  CHAPTER_EIGHT_ARTIST_MISSION,
  CHAPTER_EIGHT_ID,
  CHAPTER_EIGHT_MISSIONS,
  CHAPTER_EIGHT_PRODUCER_MISSION,
  PRODUCER_CREDIT_CHOICES,
  artistBillScript,
  artistPosterScript,
  chapterEightCompletion,
  chapterEightDecision,
  chapterEightPath,
  isChapterEightMission,
  producerBriefScript,
  producerCreditScript,
  producerVerdictScript,
  recordChapterEightChoice,
} from '../src/world/chapter-eight.js';
import { MAYA_TAKE_MISSION_ID } from '../src/world/maya-story.js';
import { CHAPTERS, MISSIONS, missionById } from '../src/world/data/story.js';
import { missionAvailable, missionPrerequisites } from '../src/world/progression.js';
import { MISSION_EVENTS, createMissionRun, dispatchMissionEvent } from '../src/world/mission-state.js';

function saveWith(completed = [], flags = {}) {
  return {
    format: 'tgg-world-save',
    version: 1,
    profile: { id: 'ch8-qa', name: 'Ch8 QA', careerId: 'artist', districtId: 'runway' },
    progress: { missionsCompleted: [...completed], missionsUnlocked: [], chapterId: CHAPTER_EIGHT_ID },
    world: { story: { flags: { ...flags } } },
  };
}

const ARTIST = saveWith([MAYA_TAKE_MISSION_ID], { 'maya-terms-artist': true });
const PRODUCER = saveWith([MAYA_TAKE_MISSION_ID], { 'maya-terms-producer': true });

test('Chapter 8 is registered after Chapter 7 with both career missions', () => {
  assert.ok(CHAPTERS.some((chapter) => chapter.id === CHAPTER_EIGHT_ID), 'Chapter 8 is in the story');
  assert.equal(CHAPTER_EIGHT.number, 8);
  assert.deepEqual(CHAPTER_EIGHT.missionIds, [CHAPTER_EIGHT_ARTIST_MISSION, CHAPTER_EIGHT_PRODUCER_MISSION]);
  for (const mission of CHAPTER_EIGHT_MISSIONS) {
    assert.equal(missionById(mission.id)?.id, mission.id, `${mission.id} is in the catalogue`);
    assert.equal(mission.status, 'implemented');
    assert.ok(mission.rewards.cash > 0 && mission.rewards.xp > 0);
  }
  // Both are alternatives inside the chapter, so both name Chapter 7's take.
  assert.deepEqual(missionPrerequisites(missionById(CHAPTER_EIGHT_ARTIST_MISSION), MISSIONS), [MAYA_TAKE_MISSION_ID]);
  assert.deepEqual(missionPrerequisites(missionById(CHAPTER_EIGHT_PRODUCER_MISSION), MISSIONS), [MAYA_TAKE_MISSION_ID]);
});

test('each Chapter 8 door opens only for the agreement actually saved', () => {
  const artist = missionById(CHAPTER_EIGHT_ARTIST_MISSION);
  const producer = missionById(CHAPTER_EIGHT_PRODUCER_MISSION);
  assert.equal(missionAvailable(ARTIST, artist, MISSIONS).available, true, 'artist path opens for the artist');
  assert.equal(missionAvailable(ARTIST, producer, MISSIONS).available, false, 'and not for the producer');
  assert.equal(missionAvailable(PRODUCER, producer, MISSIONS).available, true, 'producer path opens for the producer');
  assert.equal(missionAvailable(PRODUCER, artist, MISSIONS).available, false, 'and not for the artist');
  // A flag with no completed Chapter 7 is still a locked chapter: the mission
  // list is the gate, the flag only chooses the door.
  const forged = saveWith([], { 'maya-terms-artist': true });
  assert.equal(missionAvailable(forged, artist, MISSIONS).available, false);
  assert.match(missionAvailable(forged, artist, MISSIONS).reason, /The Room|Take/i);
  // No agreement at all: both doors stay shut.
  const noTerms = saveWith([MAYA_TAKE_MISSION_ID], {});
  assert.equal(missionAvailable(noTerms, artist, MISSIONS).available, false);
  assert.equal(missionAvailable(noTerms, producer, MISSIONS).available, false);
});

test('the saved agreement decides which chapter 8 door exists, not the profile career', () => {
  assert.equal(chapterEightPath(ARTIST), 'artist');
  assert.equal(chapterEightPath(PRODUCER), 'producer');
  assert.equal(chapterEightPath(saveWith([], {})), null);
  assert.equal(isChapterEightMission(CHAPTER_EIGHT_ARTIST_MISSION), true);
  assert.equal(isChapterEightMission('m7-01-the-room-answers'), false);
});

test('both Chapter 8 missions can be finished by the events the rooms dispatch', () => {
  for (const mission of CHAPTER_EIGHT_MISSIONS) {
    let run = createMissionRun({ missionId: mission.id, now: 1 }).run;
    for (const objective of mission.objectives) {
      assert.ok(MISSION_EVENTS[objective.id], `${objective.id} has an event`);
      const result = dispatchMissionEvent(run, { type: MISSION_EVENTS[objective.id] });
      assert.equal(result.ok, true, `${objective.id} accepted ${MISSION_EVENTS[objective.id]}: ${result.reason || ''}`);
      run = result.run;
    }
    assert.equal(run.status, 'complete', `${mission.id} completes`);
  }
});

test('the branch the overlay sends is one the mission accepts', () => {
  // Same class of bug Chapter 7 shipped: a choice the mission will refuse.
  const artistRun = createMissionRun({ missionId: CHAPTER_EIGHT_ARTIST_MISSION, now: 1 }).run;
  for (const option of artistPosterScript().branch.options) {
    const accepted = dispatchMissionEvent(artistRun, { type: 'choose', choiceId: option.id });
    assert.equal(accepted.ok, true, `mission accepts ${option.id}`);
    assert.equal(typeof option.response, 'string');
    assert.ok(option.response.length > 20, `${option.id} has a response the box can show`);
  }
  const producerRun = createMissionRun({ missionId: CHAPTER_EIGHT_PRODUCER_MISSION, now: 1 }).run;
  for (const option of producerCreditScript().branch.options) {
    assert.equal(dispatchMissionEvent(producerRun, { type: 'choose', choiceId: option.id }).ok, true);
  }
  // Every line the overlay will render carries words.
  for (const script of [artistBillScript(), artistPosterScript(), producerBriefScript(), producerVerdictScript(), producerCreditScript()]) {
    script.lines.forEach((line) => {
      assert.equal(typeof line.speakerId, 'string');
      assert.ok(typeof line.line === 'string' && line.line.length > 20);
      assert.equal(line.text, undefined);
    });
  }
});

test('a decision is recorded once, keeps one door per path and never completes a mission', () => {
  const chosen = recordChapterEightChoice(ARTIST, 'artist-bill-split');
  assert.equal(chosen.world.story.flags['artist-bill-split'], true);
  assert.equal(chapterEightDecision(chosen, CHAPTER_EIGHT_ARTIST_MISSION).id, 'artist-bill-split');
  assert.deepEqual(chosen.progress.missionsCompleted, ARTIST.progress.missionsCompleted, 'a decision is not a completion');
  assert.equal(recordChapterEightChoice(chosen, 'artist-bill-split'), chosen, 'same answer is a no-op');
  // A replay may change its mind. The later door replaces the earlier one, so a
  // save can never hold two answers to the same question.
  const second = recordChapterEightChoice(chosen, 'artist-bill-headline');
  assert.equal(chapterEightDecision(second, CHAPTER_EIGHT_ARTIST_MISSION).id, 'artist-bill-headline', 'the latest answer is the one kept');
  assert.equal(second.world.story.flags['artist-bill-split'], undefined, 'the old door is cleared');
  assert.equal(
    Object.keys(second.world.story.flags).filter((flag) => flag.startsWith('artist-bill-')).length,
    1,
    'one artist door at a time',
  );
  const artistCard = chapterEightCompletion(CHAPTER_EIGHT_ARTIST_MISSION, second);
  assert.match(artistCard.subtitle, /headline/i, 'the card names the door just chosen');
  assert.ok(artistCard.rows.some((row) => /headline/i.test(row)));
  assert.equal(recordChapterEightChoice(chosen, 'not-a-choice'), chosen, 'an unknown answer is refused');
  const producer = recordChapterEightChoice(PRODUCER, 'producer-points');
  assert.equal(chapterEightDecision(producer, CHAPTER_EIGHT_PRODUCER_MISSION).id, 'producer-points');
  assert.equal(recordChapterEightChoice(producer, 'artist-bill-support'), producer, 'the artist answers stay in the artist mission');
  assert.equal(recordChapterEightChoice(saveWith([MAYA_TAKE_MISSION_ID], {}), 'producer-fee').world.story.flags['producer-fee'], undefined, 'no agreement, no decision');
});

test('the completion card names the decision and promises no unlock', () => {
  const artist = recordChapterEightChoice(ARTIST, 'artist-bill-headline');
  const artistCard = chapterEightCompletion(CHAPTER_EIGHT_ARTIST_MISSION, artist);
  assert.match(artistCard.subtitle, /headline/i);
  assert.ok(artistCard.rows.some((row) => /headline/i.test(row)));
  const producer = recordChapterEightChoice(PRODUCER, 'producer-credit-shared');
  const producerCard = chapterEightCompletion(CHAPTER_EIGHT_PRODUCER_MISSION, producer);
  assert.match(producerCard.subtitle, /credit|shared/i);
  assert.equal(/unlock/i.test(JSON.stringify(artistCard) + JSON.stringify(producerCard)), false);
  // A mission finished without an answer still has a card.
  const bare = chapterEightCompletion(CHAPTER_EIGHT_ARTIST_MISSION, ARTIST);
  assert.ok(bare.subtitle.length > 20 && bare.rows.length === 3);
});

test('each path offers exactly three answers and the chapter closes on both', () => {
  const doneArtist = saveWith([MAYA_TAKE_MISSION_ID, CHAPTER_EIGHT_ARTIST_MISSION], { 'maya-terms-artist': true });
  assert.equal(missionAvailable(doneArtist, missionById(CHAPTER_EIGHT_PRODUCER_MISSION), MISSIONS).available, false, 'an artist cannot walk into the producer side');
  assert.deepEqual(ARTIST_BILL_CHOICES.map((c) => c.id), ['artist-bill-support', 'artist-bill-split', 'artist-bill-headline']);
  assert.deepEqual(PRODUCER_CREDIT_CHOICES.map((c) => c.id), ['producer-fee', 'producer-points', 'producer-credit-shared']);
});
