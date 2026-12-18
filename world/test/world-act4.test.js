/**
 * Act 4 entry slice — chapter 4.1, all four scenes.
 *
 * The screenplay is not a runtime until a mission, a chapter, a gate and a beat
 * chain exist. These tests pin the contract:
 * - Act 4 is registered after Act 3, not beside it.
 * - It cannot start from a new save: the previous mission and one signature
 *   flag are both required (the signature gate is additional to the chain).
 * - Every scene plays through the same mission state machine as every other
 *   mission, with authorized choices and real rewards.
 * - The two new rooms are real venues with hosts, extras and door positions.
 * - The choices persist in the existing decision store and pay once.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { ACT4_CHAPTERS, ACT4_PLAYABLE_MISSIONS, ACT4_STORY_MISSIONS } from '../src/world/act4-missions.js';
import { CHAPTERS, MISSIONS, missionById } from '../src/world/data/story.js';
import { MISSION_EVENTS, createMissionRun, dispatchMissionEvent } from '../src/world/mission-state.js';
import { missionAvailable, missionPrerequisites } from '../src/world/progression.js';
import { applyDecision, day4Completion, day4Mission } from '../src/world/day4-missions.js';
import { missionRows } from '../src/world/phone.js';
import { buildAutoRoute } from '../src/world/auto-route.js';
import { VENUES, venueById } from '../src/world/venues.js';
import { DISTRICT_LANDMARKS, districtColliders, pointInCollider } from '../src/world/data/district.js';
import { characterById } from '../src/world/data/cast.js';

const ACT4_IDS = [
  'm4-01-the-price-of-a-name',
  'm4-02-the-better-version',
  'm4-03-the-letter',
  'm4-02-the-second-page',
];
const PRIOR_MISSIONS = MISSIONS.filter((mission) => ['ch1-arrival', 'ch2-signal', 'ch3-room-808'].includes(mission.chapterId)).map(
  (mission) => mission.id,
);

function saveWith({ completed = [], flags = {}, cash = 1000, reputation = 40, xp = 300 } = {}) {
  return {
    profile: { id: 'p-act4', name: 'Act Four', careerId: 'artist', cash, reputation, xp, avatar: {} },
    progress: { missionsCompleted: [...completed], missionsUnlocked: [], districtsUnlocked: [], xp, level: 2 },
    world: { story: { decisions: {}, flags: { ...flags } } },
  };
}

test('Act 4 chapter 4.1 is registered after Act 3 with four playable missions', () => {
  assert.equal(ACT4_CHAPTERS.length, 5);
  assert.deepEqual(
    ACT4_CHAPTERS.map((chapter) => chapter.id),
    ['ch-a4-01', 'ch-a4-02', 'ch-a4-03', 'ch-a4-04', 'ch-a4-05'],
  );
  const chapter = CHAPTERS.find((entry) => entry.id === 'ch-a4-01');
  assert.ok(chapter, 'chapter 4.1 exists');
  assert.equal(chapter.number, '4.1');
  assert.deepEqual(chapter.missionIds, ACT4_IDS);
  const act4ChapterIds = new Set(ACT4_CHAPTERS.map((entry) => entry.id));
  assert.equal(
    CHAPTERS.filter((entry) => act4ChapterIds.has(entry.id)).at(-1).id,
    'ch-a4-05',
    'Act 4.5 closes Act 4',
  );
  assert.equal(CHAPTERS.reduce((total, entry) => total + entry.missionIds.length, 0), MISSIONS.length);

  ACT4_STORY_MISSIONS.filter((definition) => definition.chapterId === 'ch-a4-01').forEach((definition, index) => {
    const mission = missionById(definition.id);
    assert.ok(mission, `${definition.id} is in the story catalogue`);
    assert.equal(mission.status, 'implemented');
    assert.equal(mission.chapterId, 'ch-a4-01');
    assert.equal(mission.order, index + 1, `${definition.id} keeps the scene order`);
    assert.ok(mission.objectives.length >= 3, `${definition.id} has a real objective chain`);
    const playable = ACT4_PLAYABLE_MISSIONS.find((entry) => entry.id === definition.id);
    assert.ok(playable, `${definition.id} has beats`);
    assert.equal(mission.playableSceneId, playable.sceneId);
    const offered = new Set(playable.beats.flatMap((beat) => (beat.branch?.options || []).map((option) => option.id)));
    assert.deepEqual(new Set(mission.branches), offered, `${definition.id} branch table matches its beats`);
    mission.objectives.forEach((objective) => {
      assert.equal(MISSION_EVENTS[objective.id], playable.beats.find((beat) => beat.objectiveId === objective.id)?.event);
    });
  });
});

test('the new 4.1 rooms are real venues with hosts, extras and clear doors', () => {
  for (const [venueId, hostId, extraId] of [
    ['voss-office', 'harlan-voss', 'deuce-hamilton'],
    ['nadine-salon', 'nadine-rowe', 'imani-rowe'],
  ]) {
    const venue = venueById(venueId);
    assert.ok(venue, `${venueId} is missing`);
    assert.equal(venue.npc.id, hostId);
    assert.ok(characterById(hostId), `${hostId} is a cast record`);
    assert.ok(venue.extraNpcs.some((npc) => npc.id === extraId), `${extraId} stands in the room`);
    assert.ok(characterById(extraId));
    assert.equal(venue.spawn.z > 0 && venue.exit.z > 0, true);
    assert.equal(VENUES.includes(venue), true);
    const landmark = DISTRICT_LANDMARKS.find((entry) => entry.id === venueId);
    assert.ok(landmark, `${venueId} has a street landmark`);
    assert.deepEqual(landmark.entrance, venue.entrance);
    assert.equal(pointInCollider(venue.entrance, districtColliders()), false, `${venueId} door is inside a wall`);
    assert.ok(venue.activity.radius > 0 && venue.shift.radius > 0);
  }
  assert.equal(venueById('voss-office').kind, 'executive');
  assert.equal(venueById('nadine-salon').kind, 'salon');
});

test('Act 4 needs Act 3 complete and one signature flag, then runs as a chain', () => {
  const necessary = missionById(ACT4_IDS[0]);
  assert.deepEqual(missionPrerequisites(necessary), ['m3-04-signature']);

  // Everything except the signature: the chain is satisfied, the position is not.
  const unsigned = saveWith({ completed: PRIOR_MISSIONS });
  const locked = missionAvailable(unsigned, necessary);
  assert.equal(locked.available, false);
  assert.match(locked.reason, /signature/);
  assert.deepEqual(locked.requiresFlags, ['signature-own', 'signature-share', 'signature-sell']);

  // A signature without the previous mission still cannot reach Act 4.
  const early = saveWith({ completed: ['m1-01-deadline-gate-9'], flags: { 'signature-own': true } });
  assert.equal(missionAvailable(early, necessary).available, false);
  assert.equal(missionAvailable(early, necessary).reason, 'Finish Signature first.');

  // Any one position opens it.
  ['signature-own', 'signature-share', 'signature-sell'].forEach((flag) => {
    const ready = saveWith({ completed: PRIOR_MISSIONS, flags: { [flag]: true } });
    assert.equal(missionAvailable(ready, necessary).available, true, `${flag} opens Act 4`);
  });

  // The four scenes open one at a time, in screenplay order.
  ACT4_IDS.slice(1).forEach((id, index) => {
    const previous = ACT4_IDS[index];
    assert.deepEqual(missionPrerequisites(missionById(id)), [previous]);
    const ready = saveWith({ completed: [...PRIOR_MISSIONS, ...ACT4_IDS.slice(0, index + 1)], flags: { 'signature-share': true } });
    assert.equal(missionAvailable(ready, missionById(id)).available, true, `${id} opens after ${previous}`);
    assert.equal(missionAvailable(saveWith({ completed: [...PRIOR_MISSIONS, ...ACT4_IDS.slice(0, index)], flags: { 'signature-share': true } }), missionById(id)).available, false);
  });
});

test('menu, phone and Auto-Route show Act 4 as locked until it is earned', () => {
  const save = saveWith({ completed: MISSIONS.slice(0, 13).map((mission) => mission.id) });
  const catalogue = missionRows(save).catalogue;
  ACT4_IDS.forEach((id) => {
    const row = catalogue.find((entry) => entry.id === id);
    assert.equal(row.state, 'locked', `${id} is locked in the phone`);
    assert.ok(row.reason.length > 8, `${id} explains what is missing`);
  });
  assert.match(catalogue.find((entry) => entry.id === ACT4_IDS[0]).reason, /signature/i);
  assert.match(catalogue.find((entry) => entry.id === ACT4_IDS[1]).reason, /Price of a Name/i);
  assert.match(catalogue.find((entry) => entry.id === ACT4_IDS[2]).reason, /Better Version/i);
  assert.match(catalogue.find((entry) => entry.id === ACT4_IDS[3]).reason, /The Letter/i);
  const route = buildAutoRoute({ save, missions: MISSIONS, venues: [], career: null, hour: 22 });
  ACT4_IDS.forEach((id) => {
    const card = route.options.find((option) => option.missionId === id);
    assert.equal(card.available, false);
  });
});

test('all four Act 4 scenes play end to end and record a decision', () => {
  ACT4_PLAYABLE_MISSIONS.forEach((playable) => {
    const created = createMissionRun({ missionId: playable.id });
    assert.ok(created.ok, `${playable.id} starts`);
    let run = created.run;
    playable.beats.forEach((beat) => {
      if (beat.branch) {
        const option = beat.branch.options[0];
        const chosen = dispatchMissionEvent(run, { type: 'choose', choiceId: option.id });
        assert.ok(chosen.ok, `${playable.id} accepts ${option.id}: ${chosen.reason || ''}`);
        run = chosen.run;
      }
      const result = dispatchMissionEvent(run, { type: beat.event, at: 1 });
      assert.ok(result.ok, `${playable.id}/${beat.objectiveId} accepted ${beat.event}: ${result.reason || ''}`);
      run = result.run;
    });
    assert.equal(run.status, 'complete', `${playable.id} completes`);
    assert.equal(run.rewards.cash, missionById(playable.id).rewards.cash);
    assert.equal(run.rewards.xp, missionById(playable.id).rewards.xp);
    const copy = day4Completion(playable.id, run.choiceId);
    assert.ok(copy.rows.some((row) => row.startsWith('Decision ·')), `${playable.id} completion names the decision`);
    assert.equal(day4Mission(playable.id).venueId, playable.venueId);
  });
  assert.equal(ACT4_PLAYABLE_MISSIONS.length, 4);
});

test('Act 4 decisions persist once and cannot be farmed by replaying', () => {
  const save = saveWith();
  let current = save;
  const firstByMission = {
    'm4-01-the-price-of-a-name': 'read-finish',
    'm4-02-the-better-version': 'put-in-writing',
    'm4-03-the-letter': 'read-together',
    'm4-02-the-second-page': 'show-second-page',
  };
  ACT4_IDS.forEach((id, index) => {
    const before = current.profile.reputation;
    const updated = applyDecision(current, id, firstByMission[id], { at: 10 + index });
    assert.ok(updated, `${id} records its choice`);
    assert.equal(updated.world.story.decisions[id].choiceId, firstByMission[id]);
    assert.ok(updated.profile.reputation >= before, `${id} applies its decision effect once`);
    current = updated;
  });
  assert.deepEqual(save.world.story.decisions, {}, 'the input save is untouched');

  const replay = applyDecision(current, ACT4_IDS[0], 'read-release', { at: 20 });
  assert.equal(replay.world.story.decisions[ACT4_IDS[0]].choiceId, 'read-release');
  assert.equal(replay.profile.reputation, current.profile.reputation, 'replay pays nothing');
  assert.equal(replay.profile.xp, current.profile.xp);
  assert.equal(replay.world.story.decisions[ACT4_IDS[0]].paid, false);
  assert.equal(applyDecision(save, ACT4_IDS[0], 'not-a-sentence'), null);
});
