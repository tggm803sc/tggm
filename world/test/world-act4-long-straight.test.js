/**
 * Act 4.4 — The Long Straight.
 *
 * The screenplay is not a runtime until a chapter, a gate, a venue and a beat
 * chain exist. These tests pin the contract:
 * - 4.4 is registered after 4.3 and is optional: nothing else requires it.
 * - It cannot start from a fresh save or from the festival opening alone.
 * - Every scene plays through the shared mission state machine and pays once.
 * - The Salt Flats is a real venue with a host, a door, a landmark, a building
 *   and one paid activity; the diner carries the two street-side scenes.
 * - Dre's fate is one flag family (`dre-cover` / `dre-exposed`) and replay
 *   swaps it without paying twice.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACT4_LONG_STRAIGHT_CHAPTER,
  ACT4_LONG_STRAIGHT_PLAYABLE_MISSIONS,
  ACT4_LONG_STRAIGHT_STORY_MISSIONS,
} from '../src/world/act4-long-straight.js';
import { ACT4_CHAPTERS } from '../src/world/act4-missions.js';
import { CHAPTERS, MISSIONS, missionById } from '../src/world/data/story.js';
import { MISSION_EVENTS, createMissionRun, dispatchMissionEvent } from '../src/world/mission-state.js';
import { missionAvailable, missionPrerequisites, startMission } from '../src/world/progression.js';
import { applyDecision, day4Choices, day4Completion, day4Mission } from '../src/world/day4-missions.js';
import { applyMissionResult } from '../src/world/save.js';
import {
  VENUES,
  applyVenueAction,
  applyVenueShift,
  emptyVenueState,
  isVenueOpen,
  venueById,
  venueSceneId,
} from '../src/world/venues.js';
import { venueActivityScript } from '../src/world/venue-activities.js';
import { DISTRICT_BUILDINGS, DISTRICT_LANDMARKS, districtColliders, pointInCollider } from '../src/world/data/district.js';
import { characterById } from '../src/world/data/cast.js';

const LONG_STRAIGHT_IDS = ['m4-10-sunday-run', 'm4-11-the-pit', 'm4-12-the-straight', 'm4-13-route-nine'];
const FIRST = LONG_STRAIGHT_IDS[0];
const FESTIVAL_FINALE = 'm4-28-last-twenty';
const PRIOR_IDS = MISSIONS.filter((mission) => mission.chapterId !== 'ch-a4-04').map((mission) => mission.id);

function saveWith({ completed = [], flags = {}, cash = 1000, reputation = 40, xp = 300 } = {}) {
  return {
    profile: { id: 'p-long-straight', name: 'Long Straight', careerId: 'dj', cash, reputation, xp, avatar: {} },
    progress: { missionsCompleted: [...completed], missionsUnlocked: [], districtsUnlocked: [], xp, level: 2 },
    world: {
      career: { careerId: 'dj', xp: 0, history: [] },
      story: { decisions: {}, flags: { ...flags } },
      venues: {},
    },
  };
}

const afterFestival = () => saveWith({ completed: PRIOR_IDS, flags: { 'signature-own': true, 'festival-open': true } });

test('4.4 is registered last with four implemented scenes and a real chain', () => {
  assert.equal(ACT4_LONG_STRAIGHT_CHAPTER.id, 'ch-a4-04');
  assert.equal(ACT4_LONG_STRAIGHT_CHAPTER.number, '4.4');
  assert.equal(ACT4_LONG_STRAIGHT_CHAPTER.title, 'The Long Straight');
  assert.deepEqual(ACT4_LONG_STRAIGHT_CHAPTER.missionIds, LONG_STRAIGHT_IDS);
  assert.deepEqual(ACT4_CHAPTERS.map((chapter) => chapter.id), ['ch-a4-01', 'ch-a4-02', 'ch-a4-03', 'ch-a4-04', 'ch-a4-05']);
  // Act 4.5 still closes Act 4: the next chapter is the street chapter, and
  // later chapters append after that without moving this one.
  assert.equal(
    CHAPTERS[CHAPTERS.findIndex((chapter) => chapter.id === 'ch-a4-05') + 1].id,
    'ch5-street',
  );
  assert.equal(ACT4_CHAPTERS.at(-2).id, 'ch-a4-04', '4.4 still sits before the Act 4.5 close');
  assert.equal(CHAPTERS.reduce((total, chapter) => total + chapter.missionIds.length, 0), MISSIONS.length);

  ACT4_LONG_STRAIGHT_STORY_MISSIONS.forEach((definition, index) => {
    assert.equal(definition.id, LONG_STRAIGHT_IDS[index]);
    assert.equal(definition.chapterId, 'ch-a4-04');
    assert.equal(definition.order, index + 1);
    const mission = missionById(definition.id);
    assert.ok(mission, `${definition.id} is in the story catalogue`);
    assert.equal(mission.status, 'implemented');
    assert.equal(mission.title, definition.title);
    assert.equal(mission.objectives.length, 3);
    assert.deepEqual(missionPrerequisites(mission), [index === 0 ? FESTIVAL_FINALE : LONG_STRAIGHT_IDS[index - 1]]);

    const playable = ACT4_LONG_STRAIGHT_PLAYABLE_MISSIONS.find((entry) => entry.id === definition.id);
    assert.ok(playable, `${definition.id} has beats`);
    assert.equal(playable.sceneId, mission.playableSceneId);
    assert.equal(playable.venueId, mission.implementation.venue);
    assert.equal(playable.sceneId, venueSceneId(playable.venueId));
    assert.ok(venueById(playable.venueId), `${playable.venueId} is a venue`);
    assert.equal(day4Mission(playable.id).title, mission.title);
    assert.equal(playable.beats.length, mission.objectives.length);
    mission.objectives.forEach((objective) => {
      const beat = playable.beats.find((entry) => entry.objectiveId === objective.id);
      assert.ok(beat, `${definition.id}/${objective.id} has a beat`);
      assert.equal(MISSION_EVENTS[objective.id], beat.event);
    });
    const offered = new Set(day4Choices(definition.id).map((option) => option.id));
    assert.deepEqual(new Set(mission.branches), offered, `${definition.id} branch table matches its beats`);
    assert.equal(offered.size, 3);
  });
});

test('4.4 opens only after the festival finale and stays optional', () => {
  const fresh = saveWith();
  LONG_STRAIGHT_IDS.forEach((id) => {
    const refused = startMission(fresh, id, MISSIONS);
    assert.equal(refused.ok, false, `${id} is locked on a new save`);
    assert.ok(refused.reason.length > 8);
  });

  // 4.3 opening is not enough: the finale is the gate.
  const opening = saveWith({ completed: PRIOR_IDS.filter((id) => id !== FESTIVAL_FINALE), flags: { 'festival-open': true } });
  assert.equal(missionAvailable(opening, missionById(FIRST)).available, false);
  assert.match(missionAvailable(opening, missionById(FIRST)).reason, /The Last Twenty/);

  // Completed finale without the festival flag is still refused with the hint.
  const flagless = saveWith({ completed: PRIOR_IDS });
  assert.equal(missionAvailable(flagless, missionById(FIRST)).available, false);
  assert.match(missionAvailable(flagless, missionById(FIRST)).reason, /Meridian Festival/);

  let save = afterFestival();
  assert.equal(missionAvailable(save, missionById(FIRST)).available, true, 'the diner opens after the finale');
  LONG_STRAIGHT_IDS.slice(1).forEach((id) => {
    assert.equal(missionAvailable(save, missionById(id)).available, false, `${id} waits its turn`);
  });
  LONG_STRAIGHT_IDS.forEach((id) => {
    save = applyMissionResult(save, { missionId: id, rewards: missionById(id).rewards }).save;
    const next = missionById(LONG_STRAIGHT_IDS[LONG_STRAIGHT_IDS.indexOf(id) + 1]);
    if (next) assert.equal(missionAvailable(save, next).available, true, `${next.id} opens in order`);
  });

  // Optional: no other mission in the game requires a 4.4 scene.
  const later = MISSIONS.filter((mission) => mission.chapterId !== 'ch-a4-04');
  later.forEach((mission) => {
    const prereqs = missionPrerequisites(mission).filter((id) => LONG_STRAIGHT_IDS.includes(id));
    assert.deepEqual(prereqs, [], `${mission.id} does not depend on 4.4`);
    assert.equal((mission.requires?.missions || []).some((id) => LONG_STRAIGHT_IDS.includes(id)), false);
    assert.equal((mission.requires?.anyMissions || []).some((id) => LONG_STRAIGHT_IDS.includes(id)), false);
  });
});

test('every 4.4 scene runs end to end and names its decision', () => {
  ACT4_LONG_STRAIGHT_PLAYABLE_MISSIONS.forEach((playable) => {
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

test('each 4.4 answer pays its effects once and swaps its flag on replay', () => {
  let save = afterFestival();
  const initial = JSON.parse(JSON.stringify(save));
  LONG_STRAIGHT_IDS.forEach((id) => {
    const options = day4Choices(id);
    const [first, second] = options;
    const before = save;
    const paid = applyDecision(save, id, first.id, { at: 10 });
    assert.ok(paid, `${id} records its first answer`);
    assert.equal(paid.world.story.decisions[id].paid, true);
    assert.equal(paid.world.career.xp, 0, `${id} never pays career XP`);
    const firstFlags = paid.world.story.decisions[id].flags;
    assert.ok(firstFlags.length >= 1, `${id} writes a consequence flag`);
    assert.ok(paid.profile.cash >= before.profile.cash);
    save = paid;

    const replayed = applyDecision(save, id, second.id, { at: 11 });
    const secondFlags = replayed.world.story.decisions[id].flags;
    assert.equal(replayed.world.story.decisions[id].paid, false, `${id} replay pays nothing`);
    assert.equal(replayed.profile.cash, save.profile.cash);
    assert.equal(replayed.profile.reputation, save.profile.reputation);
    assert.equal(replayed.profile.xp, save.profile.xp);
    assert.equal(replayed.world.career.xp, 0);
    firstFlags
      .filter((flag) => !secondFlags.includes(flag))
      .forEach((flag) => assert.equal(replayed.world.story.flags[flag], undefined, `${id} removes ${flag}`));
    secondFlags.forEach((flag) => assert.equal(replayed.world.story.flags[flag], true));
    save = replayed;
  });
  assert.deepEqual(initial.world.story.decisions, {}, 'the input save is untouched');
  assert.equal(applyDecision(save, FIRST, 'drive-somewhere-else', { at: 12 }), null, 'unknown answers are refused');
});

test('Dre’s fate is one flag, and covering him twice keeps the same consequence', () => {
  const save = afterFestival();
  const last = 'm4-13-route-nine';
  const cover = applyDecision(save, last, 'cover-dre', { at: 1 });
  assert.deepEqual(cover.world.story.decisions[last].flags, ['dre-cover']);
  assert.equal(cover.world.story.flags['dre-cover'], true);
  assert.equal(cover.world.story.flags['dre-exposed'], undefined);

  const silence = applyDecision(cover, last, 'say-nothing', { at: 2 });
  assert.equal(silence.world.story.decisions[last].paid, false);
  assert.deepEqual(silence.world.story.decisions[last].flags, ['dre-cover'], 'silence covers for the same person');
  assert.equal(silence.world.story.flags['dre-cover'], true);

  const exposed = applyDecision(silence, last, 'expose-dre', { at: 3 });
  assert.deepEqual(exposed.world.story.decisions[last].flags, ['dre-exposed']);
  assert.equal(exposed.world.story.flags['dre-exposed'], true);
  assert.equal(exposed.world.story.flags['dre-cover'], undefined, 'the two positions cannot both exist');
  assert.equal(exposed.world.story.decisions[last].paid, false, 'the truth costs no second payout');
});

test('the Salt Flats is a real venue with a host, a door, a landmark and one paid activity', () => {
  const venue = venueById('salt-flats');
  assert.ok(venue, 'the Salt Flats venue exists');
  assert.ok(VENUES.includes(venue));
  assert.equal(venue.name, 'The Salt Flats');
  assert.equal(venue.kind, 'flats');
  assert.equal(venue.npc.id, 'rae-sloane');
  assert.ok(characterById('rae-sloane'));
  ['dre-whitfield', 'keon-mercer'].forEach((id) => {
    assert.ok(venue.extraNpcs.some((npc) => npc.id === id), `${id} stands on the salt`);
    assert.ok(characterById(id));
  });
  assert.equal(pointInCollider(venue.entrance, districtColliders()), false, 'the Route 9 door is walkable');
  assert.equal(venue.entrance.x >= -150 && venue.entrance.x <= 150, true);
  assert.ok(venue.activity.radius > 0 && venue.shift.radius > 0);

  const landmark = DISTRICT_LANDMARKS.find((entry) => entry.id === 'salt-flats');
  assert.ok(landmark, 'the venue has a street landmark');
  assert.equal(landmark.name, venue.name);
  assert.deepEqual(landmark.entrance, venue.entrance);
  const building = DISTRICT_BUILDINGS.find((entry) => entry.landmarkId === 'salt-flats');
  assert.ok(building, 'the venue has a lit building');
  assert.equal(building.storefront, true);

  const script = venueActivityScript('salt-flats');
  assert.ok(script, 'the venue has an activity script');
  assert.equal(script.action, 'run');
  assert.equal(venue.activity.id, 'run');

  const first = applyVenueAction('salt-flats', emptyVenueState(), 'run', { day: 3, hour: 22 });
  assert.ok(first, 'the run resolves inside opening hours');
  assert.equal(first.state.sets, 1);
  assert.ok(first.cash > 0 && first.reputation > 0 && first.xp > 0);
  assert.equal(applyVenueAction('salt-flats', first.state, 'run', { day: 3, hour: 22 }), null, 'one run pays once a day');
  assert.equal(applyVenueAction('salt-flats', first.state, 'run', { day: 4, hour: 12 }), null, 'the gates are shut by day');
  assert.equal(applyVenueAction('salt-flats', first.state, 'walk', { day: 4, hour: 22 }), null, 'only its own work');
  assert.equal(isVenueOpen(venue, 22), true);
  assert.equal(isVenueOpen(venue, 12), false);

  const shift = applyVenueShift('salt-flats', first.state, { day: 4, hour: 22 });
  assert.ok(shift, 'the salt crew shift pays');
  assert.ok(shift.cash > 0);
});

test('the diner carries both street scenes and the cast they need', () => {
  const diner = venueById('meridian-diner');
  ['keon-mercer', 'dre-whitfield', 'tariq-vaughn'].forEach((id) => {
    assert.ok(diner.extraNpcs?.some((npc) => npc.id === id), `${id} is in the diner`);
    assert.ok(characterById(id), `${id} is a cast record`);
  });
  const scenes = ACT4_LONG_STRAIGHT_PLAYABLE_MISSIONS.filter((entry) => entry.venueId === 'meridian-diner');
  assert.equal(scenes.length, 2);
  assert.deepEqual(
    scenes.map((entry) => entry.giverId),
    ['rae-sloane', 'dre-whitfield'],
  );
  scenes.forEach((entry) => assert.equal(entry.sceneId, 'scene-venue-meridian-diner'));
});

test('4.4 reads earlier choices and never depends on its own flags', () => {
  let conditional = 0;
  ACT4_LONG_STRAIGHT_PLAYABLE_MISSIONS.forEach((playable) => {
    // A scene may read the scene before it; it may not depend on its own answer.
    const ownFlags = new Set(
      playable.beats.flatMap((beat) => (beat.branch?.options || []).flatMap((option) => option.effects?.flags || [])),
    );
    assert.ok(ownFlags.size >= 1, `${playable.id} documents its own flags`);
    playable.beats.forEach((beat) => {
      (beat.lines || []).forEach((line) => {
        if (!line.when) return;
        conditional += 1;
        if (line.when.flag) {
          assert.equal(ownFlags.has(line.when.flag), false, `${playable.id} does not read its own flag ${line.when.flag}`);
        }
        if (line.when.decision) assert.equal(line.when.decision[0] !== playable.id, true);
      });
    });
  });
  assert.ok(conditional >= 8, 'the chapter carries the earlier acts into the run');

  const diner = ACT4_LONG_STRAIGHT_PLAYABLE_MISSIONS.find((entry) => entry.id === FIRST);
  const keon = diner.beats.find((beat) => beat.objectiveId === 'a44-diner-keon');
  assert.ok(keon.lines.some((line) => line.when?.flag === 'block-nia'), 'the block answer is remembered');
  assert.ok(keon.lines.some((line) => line.when?.flag === 'hearing-hall'));

  const pit = ACT4_LONG_STRAIGHT_PLAYABLE_MISSIONS.find((entry) => entry.id === 'm4-11-the-pit');
  const arrive = pit.beats.find((beat) => beat.objectiveId === 'a44-pit-arrive');
  assert.ok(arrive.lines.some((line) => line.when?.flag === 'run-declined'), 'declining the seat hands it to Dre');

  const dawn = ACT4_LONG_STRAIGHT_PLAYABLE_MISSIONS.find((entry) => entry.id === 'm4-13-route-nine');
  const cost = dawn.beats.find((beat) => beat.objectiveId === 'a44-dawn-cost');
  assert.ok(cost.lines.some((line) => line.when?.flag === 'straight-contact'));
  assert.ok(cost.lines.some((line) => line.when?.flag === 'straight-conceded'));
});

test('a completed 4.4 scene replays without paying its mission rewards twice', () => {
  const mission = missionById(FIRST);
  let save = afterFestival();
  save = applyDecision(save, FIRST, 'rae-crew', { at: 20 });
  const cash = save.profile.cash;
  const reputation = save.profile.reputation;
  const xp = save.profile.xp;

  const first = applyMissionResult(save, { missionId: FIRST, rewards: mission.rewards });
  assert.equal(first.ok, true);
  assert.equal(first.duplicate, false);
  const reloaded = JSON.parse(JSON.stringify(first.save));
  const replay = applyMissionResult(reloaded, { missionId: FIRST, rewards: mission.rewards });
  assert.equal(replay.duplicate, true);
  assert.equal(replay.granted.cash, 0);
  assert.equal(replay.save.profile.cash, cash + mission.rewards.cash);
  assert.equal(replay.save.profile.reputation, reputation + mission.rewards.reputation);
  assert.equal(replay.save.progress.xp, xp + mission.rewards.xp);
  assert.equal(replay.save.world.career.xp, 0, '4.4 is career-neutral');
});
