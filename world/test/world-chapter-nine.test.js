import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CHAPTER_NINE,
  CHAPTER_NINE_ARTIST_MISSION,
  CHAPTER_NINE_ID,
  CHAPTER_NINE_MISSIONS,
  CHAPTER_NINE_PRODUCER_MISSION,
  EXECUTIVE_ROOM_CHOICES,
  FESTIVAL_DOOR_CHOICES,
  artistDoorScript,
  artistOfferScript,
  chapterNineCompletion,
  chapterNineDecision,
  chapterNinePath,
  isChapterNineMission,
  producerCallScript,
  producerHouseBriefScript,
  producerOfferScript,
  recordChapterNineChoice,
} from '../src/world/chapter-nine.js';
import {
  CHAPTER_EIGHT_ARTIST_MISSION,
  CHAPTER_EIGHT_PRODUCER_MISSION,
} from '../src/world/chapter-eight.js';
import { MAYA_TAKE_MISSION_ID } from '../src/world/maya-story.js';
import { CHAPTERS, MISSIONS, missionById } from '../src/world/data/story.js';
import { missionAvailable, missionPrerequisites } from '../src/world/progression.js';
import { MISSION_EVENTS } from '../src/world/mission-state.js';

function saveWith(completed = [], flags = {}) {
  return {
    format: 'tgg-world-save',
    version: 1,
    profile: { id: 'ch9-qa', name: 'Ch9 QA', careerId: 'artist', districtId: 'runway' },
    progress: { missionsCompleted: [...completed], missionsUnlocked: [], chapterId: CHAPTER_NINE_ID },
    world: { story: { flags: { ...flags } } },
  };
}

const ARTIST = saveWith([MAYA_TAKE_MISSION_ID, CHAPTER_EIGHT_ARTIST_MISSION], { 'maya-terms-artist': true });
const PRODUCER = saveWith([MAYA_TAKE_MISSION_ID, CHAPTER_EIGHT_PRODUCER_MISSION], { 'maya-terms-producer': true });

test('Chapter 9 is registered after Chapter 8 with both career missions', () => {
  assert.ok(CHAPTERS.some((chapter) => chapter.id === CHAPTER_NINE_ID), 'Chapter 9 is in the story');
  assert.equal(CHAPTER_NINE.number, 9);
  assert.deepEqual(CHAPTER_NINE.missionIds, [CHAPTER_NINE_ARTIST_MISSION, CHAPTER_NINE_PRODUCER_MISSION]);
  const chapters = CHAPTERS.map((chapter) => chapter.id);
  assert.ok(chapters.indexOf(CHAPTER_NINE_ID) > chapters.indexOf('ch8-name-on-it'), 'it follows Chapter 8');
  for (const mission of CHAPTER_NINE_MISSIONS) {
    assert.equal(missionById(mission.id)?.id, mission.id, `${mission.id} is in the catalogue`);
    assert.equal(mission.status, 'implemented');
    assert.ok(mission.rewards.cash > 0 && mission.rewards.xp > 0);
    assert.ok(mission.objectives.length === 3);
    assert.ok(isChapterNineMission(mission.id));
    // A beat with no event can never complete: the room would stand still with
    // the player inside it. Every objective needs a dispatch it answers.
    for (const objective of mission.objectives) {
      assert.ok(MISSION_EVENTS[objective.id], `${objective.id} needs a mission event`);
    }
  }
  assert.equal(isChapterNineMission(CHAPTER_EIGHT_ARTIST_MISSION), false);
});

test('each Chapter 9 door waits for its own Chapter 8 mission', () => {
  const artist = missionById(CHAPTER_NINE_ARTIST_MISSION);
  const producer = missionById(CHAPTER_NINE_PRODUCER_MISSION);
  assert.deepEqual(missionPrerequisites(artist, MISSIONS), [CHAPTER_EIGHT_ARTIST_MISSION]);
  assert.deepEqual(missionPrerequisites(producer, MISSIONS), [CHAPTER_EIGHT_PRODUCER_MISSION]);

  assert.equal(missionAvailable(ARTIST, artist, MISSIONS).available, true, 'the artist headline opens');
  assert.equal(missionAvailable(ARTIST, producer, MISSIONS).available, false, 'and the desk stays shut');
  assert.equal(missionAvailable(PRODUCER, producer, MISSIONS).available, true, 'the executive room opens');
  assert.equal(missionAvailable(PRODUCER, artist, MISSIONS).available, false, 'and the headline stays shut');

  // Chapter 8 alone is not enough for both: the matching path has to be finished.
  const half = saveWith([MAYA_TAKE_MISSION_ID], { 'maya-terms-artist': true });
  assert.equal(missionAvailable(half, artist, MISSIONS).available, false, 'no headline before the set that sticks');
  const wrongPath = saveWith([MAYA_TAKE_MISSION_ID, CHAPTER_EIGHT_ARTIST_MISSION], { 'maya-terms-artist': true });
  assert.equal(missionAvailable(wrongPath, producer, MISSIONS).available, false);
});

test('the festival door and the desk are recorded once, on the right path', () => {
  assert.equal(chapterNinePath(ARTIST), 'artist');
  assert.equal(chapterNinePath(PRODUCER), 'producer');
  assert.equal(chapterNinePath(saveWith()), null);

  const answered = recordChapterNineChoice(ARTIST, 'festival-independent-bill');
  assert.equal(answered.world.story.flags['festival-independent-bill'], true);
  assert.equal(chapterNineDecision(answered, CHAPTER_NINE_ARTIST_MISSION)?.id, 'festival-independent-bill');
  assert.equal(chapterNineDecision(answered, CHAPTER_NINE_PRODUCER_MISSION), null);

  // The first answer is the one the save keeps.
  const again = recordChapterNineChoice(answered, 'festival-crown-headline');
  assert.deepEqual(again.world.story.flags, answered.world.story.flags);
  assert.equal(chapterNineDecision(again, CHAPTER_NINE_ARTIST_MISSION)?.id, 'festival-independent-bill');

  // A producer cannot sign an artist's poster, and an unknown door is refused.
  const crossed = recordChapterNineChoice(PRODUCER, 'festival-crown-headline');
  assert.deepEqual(crossed.world.story.flags, PRODUCER.world.story.flags);
  assert.equal(recordChapterNineChoice(ARTIST, 'festival-imaginary'), ARTIST);
  assert.equal(recordChapterNineChoice(null, 'festival-crown-headline'), null);

  const desk = recordChapterNineChoice(PRODUCER, 'producer-collective');
  assert.equal(chapterNineDecision(desk, CHAPTER_NINE_PRODUCER_MISSION)?.id, 'producer-collective');
});

test('the scripts ask the same question the decisions answer', () => {
  const offer = artistOfferScript();
  const door = artistDoorScript();
  const brief = producerHouseBriefScript();
  const call = producerCallScript();
  const contract = producerOfferScript();

  assert.equal(offer.branch, null, 'the letter is read before it is answered');
  assert.deepEqual(door.branch.options.map((option) => option.id), FESTIVAL_DOOR_CHOICES.map((choice) => choice.id));
  assert.equal(brief.branch, null);
  assert.equal(call.branch, null, 'Voss calls before he offers');
  assert.deepEqual(contract.branch.options.map((option) => option.id), EXECUTIVE_ROOM_CHOICES.map((choice) => choice.id));

  // Every decision carries copy the completion card can show.
  for (const choice of [...FESTIVAL_DOOR_CHOICES, ...EXECUTIVE_ROOM_CHOICES]) {
    assert.ok(choice.line.length > 20, `${choice.id} needs a line`);
    assert.ok(choice.response.length > 20, `${choice.id} needs a response`);
    assert.equal(choice.flag, choice.id);
  }
});

test('the completion card reads the decision back from the save', () => {
  const undecided = chapterNineCompletion(CHAPTER_NINE_ARTIST_MISSION, ARTIST);
  assert.equal(undecided.rows.length, 3);
  assert.match(undecided.subtitle, /Neon Room/);

  const decided = chapterNineCompletion(
    CHAPTER_NINE_ARTIST_MISSION,
    recordChapterNineChoice(ARTIST, 'festival-crown-headline'),
  );
  assert.match(decided.subtitle, /Crown headline/);

  const desk = chapterNineCompletion(CHAPTER_NINE_PRODUCER_MISSION, recordChapterNineChoice(PRODUCER, 'producer-exec-crown'));
  assert.match(desk.subtitle, /Crown desk/);
  assert.equal(desk.rows.length, 3);

  const unknown = chapterNineCompletion('m9-99-nowhere', PRODUCER);
  assert.ok(unknown.subtitle.length > 0, 'an unknown mission still gets a card rather than a crash');
});
