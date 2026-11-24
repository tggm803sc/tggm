/**
 * Act 4.2 — Rooms of Your Own.
 *
 * The chapter is a real runtime, not a screenplay row. These tests pin:
 * - 4.2 sits between the 4.1 scenes and the festival, one scene at a time;
 * - the festival now needs the last 4.2 scene as well as the signature;
 * - every scene has beats, authorized choices and a real venue behind it;
 * - each venue has a street door, a landmark, a building and a daily activity;
 * - each answer owns its consequence flag once and cannot pay twice;
 * - 4.2 is career-neutral: no career XP, so the seven ladders still start at 4.3.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACT4_ROOMS_CHAPTER,
  ACT4_ROOMS_PLAYABLE_MISSIONS,
  ACT4_ROOMS_STORY_MISSIONS,
} from '../src/world/act4-rooms.js';
import { ACT4_CHAPTERS } from '../src/world/act4-missions.js';
import { CHAPTERS, MISSIONS, missionById } from '../src/world/data/story.js';
import { MISSION_EVENTS, createMissionRun, dispatchMissionEvent } from '../src/world/mission-state.js';
import { applyDecision, day4Choices, day4Completion, day4Mission } from '../src/world/day4-missions.js';
import { applyMissionResult } from '../src/world/save.js';
import { missionAvailable, missionPrerequisites, startMission } from '../src/world/progression.js';
import { VENUES, applyVenueAction, emptyVenueState, venueById, venueSceneId } from '../src/world/venues.js';
import { venueActivityScript } from '../src/world/venue-activities.js';
import { DISTRICT_BUILDINGS, DISTRICT_LANDMARKS, districtColliders, pointInCollider } from '../src/world/data/district.js';
import { characterById } from '../src/world/data/cast.js';

const ROOM_IDS = ACT4_ROOMS_CHAPTER.missionIds;
const FIRST = 'm4-05-the-four-folders';
const LAST = 'm4-09-the-block';
const FESTIVAL = 'm4-04-meridian-festival';
const ACT3_IDS = MISSIONS.filter((mission) => ['ch1-arrival', 'ch2-signal', 'ch3-room-808'].includes(mission.chapterId)).map(
  (mission) => mission.id,
);
const ACT41_IDS = ['m4-01-the-price-of-a-name', 'm4-02-the-better-version', 'm4-03-the-letter', 'm4-02-the-second-page'];

const EXPECTED_OPTIONS = {
  'm4-05-the-four-folders': ['folder-studio', 'folder-share', 'folder-community', 'folder-none'],
  'm4-06-the-thursday': ['thursday-yes', 'thursday-buy-in', 'thursday-not-yet'],
  'm4-07-the-room-rate': ['room-rate', 'room-partner', 'room-exclusive'],
  'm4-08-three-minutes': ['hearing-hall', 'hearing-owners', 'hearing-marisol'],
  'm4-09-the-block': ['block-keon', 'block-nia', 'block-walk'],
};

const EXPECTED_FLAGS = {
  'm4-05-the-four-folders': {
    'folder-studio': 'room-studio',
    'folder-share': 'room-share',
    'folder-community': 'room-community',
    'folder-none': 'room-walked',
  },
  'm4-06-the-thursday': {
    'thursday-yes': 'thursday-taken',
    'thursday-buy-in': 'thursday-buyin',
    'thursday-not-yet': 'thursday-declined',
  },
  'm4-07-the-room-rate': {
    'room-rate': 'room-rate',
    'room-partner': 'room-partner',
    'room-exclusive': 'room-exclusive-refused',
  },
  'm4-08-three-minutes': {
    'hearing-hall': 'hearing-hall',
    'hearing-owners': 'hearing-owners',
    'hearing-marisol': 'hearing-marisol',
  },
  'm4-09-the-block': {
    'block-keon': 'block-keon',
    'block-nia': 'block-nia',
    'block-walk': 'block-walked',
  },
};

function saveWith({ completed = [], flags = {}, decisions = {}, cash = 2000, reputation = 40, xp = 500 } = {}) {
  return {
    profile: { id: 'p-rooms', name: 'Rooms', careerId: 'producer', cash, reputation, xp, avatar: {} },
    progress: { missionsCompleted: [...completed], missionsUnlocked: [], districtsUnlocked: [], xp, level: 2 },
    world: {
      career: { careerId: 'producer', xp: 0, history: [] },
      story: { decisions: { ...decisions }, flags: { ...flags } },
      venues: {},
    },
  };
}

const afterAct41 = () => saveWith({ completed: [...ACT3_IDS, ...ACT41_IDS], flags: { 'signature-own': true } });

test('4.2 is registered between 4.1 and the festival with five implemented scenes', () => {
  assert.equal(ACT4_ROOMS_CHAPTER.id, 'ch-a4-02');
  assert.equal(ACT4_ROOMS_CHAPTER.number, '4.2');
  assert.equal(ACT4_ROOMS_CHAPTER.title, 'Rooms of Your Own');
  assert.deepEqual(ROOM_IDS, Object.keys(EXPECTED_OPTIONS));
  assert.equal(ACT4_ROOMS_CHAPTER.missionIds.length, 5);
  assert.deepEqual(ACT4_CHAPTERS.map((chapter) => chapter.id), ['ch-a4-01', 'ch-a4-02', 'ch-a4-03', 'ch-a4-04', 'ch-a4-05']);

  const order = CHAPTERS.map((chapter) => chapter.id);
  assert.ok(order.indexOf('ch-a4-01') < order.indexOf('ch-a4-02'));
  assert.ok(order.indexOf('ch-a4-02') < order.indexOf('ch-a4-03'));
  assert.equal(CHAPTERS.reduce((total, chapter) => total + chapter.missionIds.length, 0), MISSIONS.length);

  ACT4_ROOMS_STORY_MISSIONS.forEach((definition, index) => {
    assert.equal(definition.chapterId, 'ch-a4-02');
    assert.equal(definition.order, index + 1);
    assert.equal(definition.id, ROOM_IDS[index]);
    const mission = missionById(definition.id);
    assert.ok(mission, `${definition.id} is in the story catalogue`);
    assert.equal(mission.status, 'implemented');
    assert.equal(mission.title, definition.title);
    assert.equal(mission.objectives.length, 3);
    assert.equal(mission.prerequisites[0], index === 0 ? 'm4-02-the-second-page' : ROOM_IDS[index - 1]);

    const playable = ACT4_ROOMS_PLAYABLE_MISSIONS.find((entry) => entry.id === definition.id);
    assert.ok(playable, `${definition.id} has beats`);
    assert.equal(playable.sceneId, mission.playableSceneId);
    assert.equal(playable.venueId, mission.implementation.venue);
    assert.equal(playable.sceneId, venueSceneId(playable.venueId));
    assert.equal(day4Mission(playable.id).title, mission.title);
    assert.equal(playable.beats.length, mission.objectives.length);
    mission.objectives.forEach((objective) => {
      const beat = playable.beats.find((entry) => entry.objectiveId === objective.id);
      assert.ok(beat, `${definition.id}/${objective.id} has a beat`);
      assert.equal(MISSION_EVENTS[objective.id], beat.event);
    });
    const offered = new Set(day4Choices(definition.id).map((option) => option.id));
    assert.deepEqual(new Set(mission.branches), offered, `${definition.id} branch table matches its beats`);
    assert.equal(offered.size, 3 + (definition.id === FIRST ? 1 : 0));
    assert.deepEqual([...offered].sort(), [...EXPECTED_OPTIONS[definition.id]].sort());
    offered.forEach((optionId) => {
      assert.ok(EXPECTED_FLAGS[definition.id][optionId], `${optionId} documents its consequence flag`);
    });
  });
});

test('every 4.2 scene runs end to end through the mission state machine', () => {
  ACT4_ROOMS_PLAYABLE_MISSIONS.forEach((playable) => {
    const created = createMissionRun({ missionId: playable.id });
    assert.ok(created.ok, `${playable.id} starts`);
    let run = created.run;
    playable.beats.forEach((beat) => {
      if (beat.branch) {
        const chosen = dispatchMissionEvent(run, { type: 'choose', choiceId: beat.branch.options[0].id });
        assert.ok(chosen.ok, `${playable.id} accepts ${beat.branch.options[0].id}: ${chosen.reason || ''}`);
        run = chosen.run;
      }
      const result = dispatchMissionEvent(run, { type: beat.event, at: 1 });
      assert.ok(result.ok, `${playable.id}/${beat.objectiveId} accepted ${beat.event}: ${result.reason || ''}`);
      run = result.run;
    });
    assert.equal(run.status, 'complete', `${playable.id} completes`);
    const mission = missionById(playable.id);
    assert.equal(run.rewards.cash, mission.rewards.cash);
    assert.equal(run.rewards.xp, mission.rewards.xp);
    const copy = day4Completion(playable.id, run.choiceId);
    assert.ok(copy.subtitle.length > 20);
    assert.ok(copy.rows.some((row) => row.startsWith('Decision ·')), `${playable.id} completion names the decision`);
  });
});

test('4.2 is a chain that opens the festival and stays closed on a fresh save', () => {
  assert.deepEqual(missionPrerequisites(missionById(FIRST)), ['m4-02-the-second-page']);
  assert.deepEqual(missionById(FIRST).requires.flags, ['signature-own', 'signature-share', 'signature-sell']);
  ROOM_IDS.slice(1).forEach((id, index) => {
    assert.deepEqual(missionPrerequisites(missionById(id)), [ROOM_IDS[index]], `${id} follows the scene before it`);
  });
  assert.deepEqual(missionPrerequisites(missionById(FESTIVAL)), [LAST]);
  assert.deepEqual(missionById(LAST).unlocks, ['ch-a4-03']);

  const fresh = saveWith();
  ROOM_IDS.forEach((id) => {
    const before = JSON.parse(JSON.stringify(fresh));
    const refused = startMission(fresh, id, MISSIONS);
    assert.equal(refused.ok, false, `${id} is locked on a new save`);
    assert.ok(refused.reason.length > 8);
    assert.deepEqual(fresh, before, `${id} refusal does not mutate the save`);
  });
  assert.match(startMission(fresh, FIRST, MISSIONS).reason, /The Second Page/);

  // The chain opens one room at a time, then the festival.
  let save = afterAct41();
  ROOM_IDS.forEach((id) => {
    assert.equal(missionAvailable(save, missionById(id)).available, true, `${id} opens in order`);
    const next = missionById(ROOM_IDS[ROOM_IDS.indexOf(id) + 1]);
    if (next) assert.equal(missionAvailable(save, next).available, false, `${next.id} waits its turn`);
    save = applyMissionResult(save, { missionId: id, rewards: missionById(id).rewards }).save;
  });
  assert.equal(missionAvailable(save, missionById(FESTIVAL)).available, true, 'the festival opens after 4.2');

  // Act 4.1 alone is not enough for the festival any more.
  const act41 = saveWith({ completed: [...ACT3_IDS, ...ACT41_IDS], flags: { 'signature-own': true } });
  assert.equal(missionAvailable(act41, missionById(FESTIVAL)).available, false);
});

test('the five rooms are real venues with hosts, doors, landmarks and daily work', () => {
  const rooms = [
    ['harborline', 'ade-okonkwo', null, 'brief'],
    ['the-vault', 'rome-castellanos', null, 'pitch'],
    ['studio-808', 'maya-osei', null, 'session'],
    ['meridian-hall', 'marisol-vega', 'nadine-rowe', 'speak'],
    ['meridian-block', 'keon-mercer', 'nia-bellamy', 'walk'],
  ];
  const colliders = districtColliders();
  for (const [venueId, hostId, extraId, action] of rooms) {
    const venue = venueById(venueId);
    assert.ok(venue, `${venueId} is missing`);
    assert.ok(VENUES.includes(venue));
    assert.equal(venue.npc.id, hostId);
    assert.ok(characterById(hostId), `${hostId} is a cast record`);
    if (extraId) {
      assert.ok(venue.extraNpcs?.some((npc) => npc.id === extraId), `${extraId} stands in ${venueId}`);
      assert.ok(characterById(extraId));
    }
    assert.equal(pointInCollider(venue.entrance, colliders), false, `${venueId} door is walkable`);
    const landmark = DISTRICT_LANDMARKS.find((entry) => entry.id === venueId);
    assert.ok(landmark, `${venueId} has a street landmark`);
    assert.equal(landmark.name, venue.name);
    assert.deepEqual(landmark.entrance, venue.entrance);
    const building = DISTRICT_BUILDINGS.find((entry) => entry.landmarkId === venueId);
    assert.ok(building, `${venueId} has a building`);
    assert.ok(building.storefront, `${venueId} has a lit storefront`);
    const script = venueActivityScript(venueId);
    assert.ok(script, `${venueId} has an activity script`);
    assert.equal(script.action, action);
    assert.equal(venue.activity.id, action);
  }

  // The three scenes that needed new rooms use the new venues.
  assert.equal(venueById('studio-808').kind, 'studio');
  assert.equal(venueById('meridian-hall').kind, 'hall');
  assert.equal(venueById('meridian-block').kind, 'block');
});

test('each new room activity pays once a day and counts its own work', () => {
  const cases = [
    ['studio-808', 'session', 'sessions'],
    ['meridian-hall', 'speak', 'speeches'],
    ['meridian-block', 'walk', 'walks'],
  ];
  for (const [venueId, action, counter] of cases) {
    const first = applyVenueAction(venueId, emptyVenueState(), action, { day: 3 });
    assert.ok(first, `${venueId}/${action} resolves`);
    assert.equal(first.state[counter], 1);
    assert.ok(first.cash > 0 && first.reputation > 0 && first.xp > 0);
    assert.equal(applyVenueAction(venueId, first.state, action, { day: 3 }), null, `${venueId} cannot pay twice in a day`);
    const nextDay = applyVenueAction(venueId, first.state, action, { day: 4 });
    assert.equal(nextDay.state[counter], 2);
    assert.equal(applyVenueAction(venueId, first.state, 'brief', { day: 4 }), null, `${venueId} only runs its own work`);
  }
});

test('every 4.2 answer owns one flag and pays its effect exactly once', () => {
  const initial = afterAct41();
  let save = initial;
  ROOM_IDS.forEach((id) => {
    const playable = ACT4_ROOMS_PLAYABLE_MISSIONS.find((entry) => entry.id === id);
    const options = playable.beats.flatMap((beat) => beat.branch?.options || []);
    const [first, second] = options;
    const before = save;
    const firstFlag = EXPECTED_FLAGS[id][first.id];
    const secondFlag = EXPECTED_FLAGS[id][second.id];
    const paid = applyDecision(save, id, first.id, { at: 10 });
    assert.ok(paid, `${id} records its first answer`);
    assert.equal(paid.world.story.decisions[id].choiceId, first.id);
    assert.equal(paid.world.story.decisions[id].paid, true);
    assert.deepEqual(paid.world.story.decisions[id].flags, [firstFlag]);
    assert.equal(paid.world.story.flags[firstFlag], true);
    assert.equal(paid.world.career.xp, 0, `${id} never pays career XP`);
    assert.ok(paid.profile.cash >= before.profile.cash);
    assert.ok(paid.profile.reputation !== undefined);
    save = paid;

    const replayed = applyDecision(save, id, second.id, { at: 11 });
    assert.equal(replayed.world.story.flags[firstFlag], undefined, `${id} removes the old answer`);
    assert.equal(replayed.world.story.flags[secondFlag], true);
    assert.equal(replayed.world.story.decisions[id].paid, false);
    assert.equal(replayed.profile.cash, save.profile.cash, `${id} replay pays no cash`);
    assert.equal(replayed.profile.reputation, save.profile.reputation, `${id} replay pays no reputation`);
    assert.equal(replayed.profile.xp, save.profile.xp, `${id} replay pays no XP`);
    assert.equal(replayed.world.career.xp, 0);
    save = replayed;
  });
  assert.deepEqual(initial.world.story.decisions, {}, 'the input save is untouched');
  assert.deepEqual(initial.world.story.flags, { 'signature-own': true });
  // Every answer is authorized; a made-up one is refused without a write.
  assert.equal(applyDecision(save, FIRST, 'folder-nowhere', { at: 12 }), null);
});

test('4.2 reads earlier decisions and never depends on its own consequence flags', () => {
  let conditional = 0;
  ACT4_ROOMS_PLAYABLE_MISSIONS.forEach((playable) => {
    const ownFlags = new Set(Object.values(EXPECTED_FLAGS[playable.id]));
    playable.beats.forEach((beat) => {
      (beat.lines || []).forEach((line) => {
        if (!line.when) return;
        conditional += 1;
        if (line.when.flag) {
          assert.ok(!ownFlags.has(line.when.flag), `${playable.id} does not read its own flag`);
          assert.equal(typeof line.when.flag, 'string');
        }
        if (line.when.decision) {
          assert.equal(line.when.decision[0], 'm4-02-the-second-page');
        }
      });
    });
  });
  assert.ok(conditional >= 5, 'the rooms carry forward earlier choices');

  const ade = ACT4_ROOMS_PLAYABLE_MISSIONS.find((entry) => entry.id === FIRST);
  const math = ade.beats.find((beat) => beat.objectiveId === 'a42-ade-math');
  assert.ok(math.lines.some((line) => line.when?.flag === 'harborline-signed'));
  assert.ok(math.lines.some((line) => line.when?.flag === 'hall-press'));

  const hall = ACT4_ROOMS_PLAYABLE_MISSIONS.find((entry) => entry.id === 'm4-08-three-minutes');
  const nadine = hall.beats.find((beat) => beat.objectiveId === 'a42-nadine-line');
  assert.ok(nadine.lines.some((line) => line.when?.flag === 'hall-sold'));
});

test('a completed 4.2 scene replays without paying its mission rewards twice', () => {
  const mission = missionById(FIRST);
  let save = afterAct41();
  save = applyDecision(save, FIRST, 'folder-share', { at: 20 });
  const cash = save.profile.cash;
  const reputation = save.profile.reputation;
  const xp = save.profile.xp;

  const first = applyMissionResult(save, { missionId: FIRST, rewards: mission.rewards });
  assert.equal(first.ok, true);
  assert.equal(first.duplicate, false);
  assert.ok(first.save.progress.missionsCompleted.includes(FIRST));

  // Reloading the JSON round-trip keeps the decision and the completion.
  const reloaded = JSON.parse(JSON.stringify(first.save));
  assert.equal(reloaded.world.story.decisions[FIRST].paid, true);
  assert.equal(reloaded.progress.missionsCompleted.filter((id) => id === FIRST).length, 1);

  const replay = applyMissionResult(reloaded, { missionId: FIRST, rewards: mission.rewards });
  assert.equal(replay.duplicate, true);
  assert.equal(replay.granted.cash, 0);
  assert.equal(replay.save.profile.cash, cash + mission.rewards.cash);
  assert.equal(replay.save.profile.reputation, reputation + mission.rewards.reputation);
  assert.equal(replay.save.progress.xp, xp + mission.rewards.xp);
});
