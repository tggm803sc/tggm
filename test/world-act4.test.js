/**
 * Act 4 entry slice — chapter 4.1.
 *
 * The screenplay is not a runtime until a mission, a chapter, a gate and a beat
 * chain exist. These tests pin the contract:
 * - Act 4 is registered after Act 3, not beside it.
 * - It cannot start from a new save: the previous mission and one signature
 *   flag are both required (the signature gate is additional to the chain).
 * - Both scenes play through the same mission state machine as every other
 *   mission, with authorized choices and real rewards.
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

const ACT4_IDS = ['m4-01-the-price-of-a-name', 'm4-02-the-second-page'];
const PRIOR_MISSIONS = MISSIONS.filter((mission) => mission.chapterId !== 'ch-a4-01').map((mission) => mission.id);

function saveWith({ completed = [], flags = {}, cash = 1000, reputation = 40, xp = 300 } = {}) {
  return {
    profile: { id: 'p-act4', name: 'Act Four', careerId: 'artist', cash, reputation, xp, avatar: {} },
    progress: { missionsCompleted: [...completed], missionsUnlocked: [], districtsUnlocked: [], xp, level: 2 },
    world: { story: { decisions: {}, flags: { ...flags } } },
  };
}

test('Act 4 chapter 4.1 is registered after Act 3 with two playable missions', () => {
  assert.equal(ACT4_CHAPTERS.length, 1);
  const chapter = CHAPTERS.find((entry) => entry.id === 'ch-a4-01');
  assert.ok(chapter, 'chapter 4.1 exists');
  assert.equal(chapter.number, '4.1');
  assert.deepEqual(chapter.missionIds, ACT4_IDS);
  assert.equal(CHAPTERS.at(-1).id, 'ch-a4-01', 'Act 4 sorts after Act 3');
  assert.equal(CHAPTERS.reduce((total, entry) => total + entry.missionIds.length, 0), MISSIONS.length);

  ACT4_STORY_MISSIONS.forEach((definition) => {
    const mission = missionById(definition.id);
    assert.ok(mission, `${definition.id} is in the story catalogue`);
    assert.equal(mission.status, 'implemented');
    assert.equal(mission.chapterId, 'ch-a4-01');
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

test('Act 4 needs Act 3 complete and one signature flag, not just the previous mission', () => {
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

  // The second scene follows the first.
  const second = missionById(ACT4_IDS[1]);
  assert.deepEqual(missionPrerequisites(second), [ACT4_IDS[0]]);
  const afterFirst = saveWith({ completed: [...PRIOR_MISSIONS, ACT4_IDS[0]], flags: { 'signature-share': true } });
  assert.equal(missionAvailable(afterFirst, second).available, true);
  assert.equal(missionAvailable(saveWith({ completed: PRIOR_MISSIONS, flags: { 'signature-share': true } }), second).available, false);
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
  const route = buildAutoRoute({ save, missions: MISSIONS, venues: [], career: null, hour: 22 });
  ACT4_IDS.forEach((id) => {
    const card = route.options.find((option) => option.missionId === id);
    assert.equal(card.available, false);
  });
});

test('both Act 4 scenes play end to end and record a decision', () => {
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
});

test('Act 4 decisions persist once and cannot be farmed by replaying', () => {
  const save = saveWith();
  const first = applyDecision(save, ACT4_IDS[0], 'read-finish', { at: 10 });
  assert.ok(first);
  assert.equal(first.world.story.decisions[ACT4_IDS[0]].choiceId, 'read-finish');
  assert.equal(first.profile.reputation, 43);
  assert.equal(first.profile.xp, 370);
  assert.equal(first.progress.xp, 370);
  assert.deepEqual(save.world.story.decisions, {}, 'the input save is untouched');

  const replay = applyDecision(first, ACT4_IDS[0], 'read-release', { at: 11 });
  assert.equal(replay.world.story.decisions[ACT4_IDS[0]].choiceId, 'read-release');
  assert.equal(replay.profile.reputation, first.profile.reputation, 'replay pays nothing');
  assert.equal(replay.profile.xp, first.profile.xp);
  assert.equal(replay.world.story.decisions[ACT4_IDS[0]].paid, false);

  assert.equal(applyDecision(save, ACT4_IDS[0], 'not-a-sentence'), null);
});
