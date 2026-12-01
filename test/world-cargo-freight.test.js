/**
 * Chapter 6 — the airport freight run.
 *
 * Two layers are checked here: the mission is a real, dispatchable chapter in
 * the story catalogue, and the run's progress is replayed from recorded
 * gameplay events rather than trusted from the save.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { CHAPTERS, MISSIONS, missionById } from '../src/world/data/story.js';
import { DAY4_MISSIONS, day4Mission } from '../src/world/day4-missions.js';
import { MISSION_EVENTS, createMissionRun, dispatchMissionEvent } from '../src/world/mission-state.js';
import { missionAvailable, missionPrerequisites, orderedMissions } from '../src/world/progression.js';
import { createCareerSave, validateSave } from '../src/world/save.js';
import {
  CARGO_FREIGHT_CHAPTER,
  CARGO_FREIGHT_PLAYABLE_MISSIONS,
  CARGO_FREIGHT_STORY_MISSIONS,
  FREIGHT_EVENT_ORDER,
  advanceFreight,
  canStartMayaStory,
  createFreightState,
  freightEventForStage,
  freightObjective,
  freightProgress,
  freightState,
  recordFreightEvent,
} from '../src/world/cargo-freight.js';

const FREIGHT_ID = 'm6-01-airport-freight';

function careerSave() {
  const created = createCareerSave({
    profile: { id: 'p-freight', name: 'Ade', careerId: 'artist', districtId: 'runway' },
    now: 10,
  });
  assert.equal(created.ok, true, created.message);
  return created.save;
}

test('the freight run advances only through the four legs the runtime dispatches', () => {
  const created = createMissionRun({ missionId: FREIGHT_ID, now: 1 });
  assert.equal(created.ok, true, created.message);
  assert.deepEqual(
    created.run.steps.map((step) => step.event),
    FREIGHT_EVENT_ORDER,
    'a leg is waiting for an event the runtime does not dispatch',
  );

  let current = created.run;
  let final = null;
  for (const event of FREIGHT_EVENT_ORDER) {
    final = dispatchMissionEvent(current, { type: event, elapsed: 1 });
    assert.equal(final.ok, true, final.reason);
    current = final.run;
  }
  const closed = Boolean(final?.completed) || current?.status === 'complete';
  assert.equal(closed, true, 'the mission never closed after every leg was run');
});

test('the run is persisted with the save and survives a reload', () => {
  let save = careerSave();
  assert.equal(freightState(save).stage, 'collect-van');

  for (const event of FREIGHT_EVENT_ORDER.slice(0, 2)) {
    const result = recordFreightEvent(save, event, { at: 20 });
    assert.equal(result.changed, true, result.reason);
    save = result.save;
  }

  const reloaded = JSON.parse(JSON.stringify(save));
  assert.equal(reloaded.world.freight.stage, 'deliver-to-airport');
  assert.deepEqual(reloaded.world.freight.completedEvents, FREIGHT_EVENT_ORDER.slice(0, 2));
  assert.equal(validateSave(reloaded).ok, true, 'the added field broke save validation');
  assert.deepEqual(freightProgress(reloaded), {
    stage: 'deliver-to-airport',
    done: 2,
    total: 4,
    percent: 50,
  });

  // A second dispatch of the leg that just closed cannot buy another leg.
  assert.equal(recordFreightEvent(reloaded, 'cargo-loaded').changed, false);

  const third = recordFreightEvent(reloaded, 'arrive-delivery', { at: 30 });
  assert.equal(third.changed, true);
  assert.equal(canStartMayaStory(third.save), false, 'Maya opened before the van came back');

  const fourth = recordFreightEvent(third.save, 'route-complete', { at: 40 });
  assert.equal(fourth.changed, true);
  assert.equal(canStartMayaStory(fourth.save), true);
  assert.match(freightObjective(freightState(fourth.save)), /Maya/);
});

test('Maya stays locked until the return leg, whatever the save says', () => {
  let save = careerSave();
  for (const event of FREIGHT_EVENT_ORDER.slice(0, 3)) {
    save = recordFreightEvent(save, event, { at: 5 }).save;
  }
  assert.equal(freightState(save).stage, 'return-van');
  assert.equal(canStartMayaStory(save), false);

  // A forged stage, a forged unlock and a forged event order all fail closed.
  assert.equal(canStartMayaStory({ world: { freight: { stage: 'complete', completedEvents: [] } } }), false);
  assert.equal(
    canStartMayaStory({
      world: { freight: { stage: 'complete', completedEvents: ['route-complete'], mayaUnlocked: true } },
    }),
    false,
  );
  assert.equal(freightState({ world: { freight: { stage: 'complete' } } }).stage, 'collect-van');
});

test('out-of-order, repeated and unknown events cannot skip a leg', () => {
  const initial = createFreightState();
  assert.equal(advanceFreight(initial, 'route-complete').changed, false);
  assert.equal(advanceFreight(initial, 'made-up-event').changed, false);
  assert.equal(advanceFreight(null, 'cargo-loaded').changed, false);

  let state = advanceFreight(initial, 'enter-vehicle').state;
  assert.equal(state.stage, 'load-cargo');
  assert.equal(advanceFreight(state, 'enter-vehicle').changed, false);
  assert.equal(advanceFreight(state, 'cargo-loaded').state.stage, 'deliver-to-airport');

  const complete = FREIGHT_EVENT_ORDER.reduce(
    (current, event) => advanceFreight(current, event).state,
    createFreightState(),
  );
  assert.equal(complete.stage, 'complete');
  assert.equal(advanceFreight(complete, 'cargo-loaded').changed, false);
});

test('the leg objective names what the player has to do next', () => {
  let state = createFreightState();
  for (const [event, needle] of [
    ['enter-vehicle', /cargo van/],
    ['cargo-loaded', /Salt Flats/],
    ['arrive-delivery', /Air Cargo/],
    ['route-complete', /TGG HQ|Maya/],
  ]) {
    assert.match(freightObjective(state), needle);
    assert.equal(freightEventForStage(state.stage), event);
    state = advanceFreight(state, event).state;
  }
  assert.match(freightObjective(state), /Maya/);
  assert.equal(freightEventForStage(state.stage), null);
});

test('chapter 6 is registered after chapter 5 and moves no earlier prerequisite', () => {
  assert.ok(CHAPTERS.some((chapter) => chapter.id === CARGO_FREIGHT_CHAPTER.id));
  assert.equal(
    CHAPTERS.reduce((total, chapter) => total + chapter.missionIds.length, 0),
    MISSIONS.length,
    'a chapter and the mission catalogue disagree',
  );
  assert.deepEqual(CARGO_FREIGHT_CHAPTER.missionIds, [FREIGHT_ID]);
  assert.deepEqual(missionPrerequisites(missionById(FREIGHT_ID), MISSIONS), ['m5-02-night-market']);
  assert.deepEqual(
    missionPrerequisites(missionById('m5-02-night-market'), MISSIONS),
    ['m5-01-block-walk'],
  );

  const allButFreight = orderedMissions(MISSIONS).filter((mission) => mission.id !== FREIGHT_ID);
  const ready = {
    ...careerSave(),
    progress: { ...careerSave().progress, missionsCompleted: allButFreight.map((mission) => mission.id) },
  };
  assert.equal(missionAvailable(ready, missionById(FREIGHT_ID), MISSIONS).available, true);
  assert.equal(missionAvailable(careerSave(), missionById(FREIGHT_ID), MISSIONS).available, false);
});

test('every freight objective is dispatchable and every beat is playable', () => {
  const mission = missionById(FREIGHT_ID);
  assert.equal(mission.status, 'implemented');
  assert.equal(mission.playableSceneId, 'scene-district');
  assert.equal(CARGO_FREIGHT_STORY_MISSIONS.length, 1);

  const playable = day4Mission(FREIGHT_ID);
  assert.ok(playable, 'the freight run has no playable beats');
  assert.ok(DAY4_MISSIONS.includes(playable));
  assert.deepEqual(
    playable.beats.map((beat) => beat.objectiveId),
    mission.objectives.map((objective) => objective.id),
  );
  for (const beat of playable.beats) {
    assert.equal(MISSION_EVENTS[beat.objectiveId], beat.event, `${beat.objectiveId} has no dispatchable event`);
    assert.ok(beat.prompt && beat.away, `${beat.objectiveId} has no prompt`);
    assert.ok(['van', 'venue', 'booth'].includes(beat.point), `${beat.objectiveId} uses an unknown drive point`);
  }
  assert.equal(CARGO_FREIGHT_PLAYABLE_MISSIONS[0].venueId, null, 'the run must not be staged inside a venue');

  // A branch option the mission does not authorize is rejected at dispatch time.
  const branch = playable.beats.find((beat) => beat.branch).branch;
  assert.deepEqual(
    mission.branches,
    branch.options.map((option) => option.id),
  );
  for (const option of branch.options) {
    assert.ok(option.effects.note, `${option.id} has no consequence note`);
    assert.ok(option.effects.flag, `${option.id} writes no flag`);
  }
});

test('a career saved before this chapter still loads with an unstarted run', () => {
  const save = careerSave();
  assert.equal(Object.hasOwn(save.world, 'freight'), false);
  assert.equal(freightState(save).stage, 'collect-van');
  assert.equal(canStartMayaStory(save), false);
  assert.equal(validateSave(save).ok, true);
  assert.deepEqual(freightProgress(save), { stage: 'collect-van', done: 0, total: 4, percent: 0 });
});
