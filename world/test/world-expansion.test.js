/**
 * Midtown expansion — the two new rooms, their hosts, the three new playable
 * missions and the career work those missions unlock.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { missionById } from '../src/world/data/story.js';
import { DAY4_MISSIONS, day4Beat, day4Choices, isDay4Mission } from '../src/world/day4-missions.js';
import { MISSION_EVENTS, createMissionRun, dispatchMissionEvent, missionSteps } from '../src/world/mission-state.js';
import {
  VENUES,
  applyVenueAction,
  emptyVenueState,
  isVenueOpen,
  venueById,
} from '../src/world/venues.js';
import { DISTRICT_LANDMARKS, DISTRICT_NPCS, districtColliders, pointInCollider } from '../src/world/data/district.js';
import { careerLeverage, sideWork } from '../src/world/careers.js';
import { activityAt, NPC_STATE } from '../src/world/npc-ai.js';
import { missionRows } from '../src/world/phone.js';

const NEW_MISSIONS = ['m2-05-depot-session', 'm3-01-the-split', 'm3-02-live-at-the-current'];
const colliders = districtColliders();

test('harborline and West Depot are enterable rooms with hosts, hours and work', () => {
  for (const id of ['harborline', 'west-depot']) {
    const venue = venueById(id);
    assert.ok(venue, `${id} is missing`);
    const landmark = DISTRICT_LANDMARKS.find((entry) => entry.id === id);
    assert.ok(landmark, `${id} has no map landmark`);
    assert.deepEqual(landmark.entrance, venue.entrance);
    assert.equal(pointInCollider(venue.entrance, colliders), false, `${id} door is inside a wall`);
    const npc = DISTRICT_NPCS.find((entry) => entry.id === venue.npc.id);
    assert.ok(npc, `${id} host is not in the city cast`);
    assert.equal(npc.workplace, id);
    assert.equal(activityAt(npc.schedule, 21).state, NPC_STATE.WORK, `${id} host is not on shift at 21:00`);
  }

  assert.equal(VENUES.filter((venue) => ['office', 'warehouse'].includes(venue.kind)).length, 2);
  assert.equal(isVenueOpen(venueById('harborline'), 12), true);
  assert.equal(isVenueOpen(venueById('harborline'), 2), false);
  assert.equal(isVenueOpen(venueById('west-depot'), 20), true);
  assert.equal(isVenueOpen(venueById('west-depot'), 23), false);

  const brief = applyVenueAction('harborline', emptyVenueState(), 'brief', { day: 4 });
  assert.equal(brief.state.briefings, 1);
  assert.ok(brief.cash > 0 && brief.reputation > 0 && brief.xp > 0);
  const rehearsal = applyVenueAction('west-depot', emptyVenueState(), 'rehearse', { day: 4 });
  assert.equal(rehearsal.state.rehearsals, 1);
  assert.equal(applyVenueAction('west-depot', emptyVenueState(), 'brief', { day: 4 }), null, 'a room only runs its own work');
});

test('the three expansion missions are implemented, mapped and consequential', () => {
  const castChoices = new Set();
  for (const id of NEW_MISSIONS) {
    const mission = missionById(id);
    assert.ok(mission, `${id} is not in the story catalogue`);
    assert.equal(mission.status, 'implemented');
    assert.ok(isDay4Mission(id), `${id} has no playable beats`);
    const day4 = DAY4_MISSIONS.find((entry) => entry.id === id);
    assert.equal(day4.sceneId, mission.playableSceneId);
    assert.ok(mission.objectives.length >= 3);
    mission.objectives.forEach((objective) => {
      assert.ok(day4Beat(id, objective.id), `${id}/${objective.id} has no beat`);
      assert.equal(MISSION_EVENTS[objective.id], day4Beat(id, objective.id).event);
    });
    day4Choices(id).forEach((choice) => castChoices.add(choice.id));
  }
  assert.deepEqual([...castChoices].sort(), [
    'call-voss-out', 'depot-crew', 'depot-solo', 'depot-walk', 'duck-voss',
    'name-voss', 'split-bought', 'split-even', 'split-major',
  ]);

  // Every expansion mission plays to completion through the real state machine.
  for (const id of NEW_MISSIONS) {
    const created = createMissionRun({ missionId: id });
    assert.equal(created.ok, true, created.message);
    let run = created.run;
    assert.equal(missionSteps(id).length, run.steps.length);
    DAY4_MISSIONS.find((entry) => entry.id === id).beats.forEach((beat) => {
      if (beat.branch) {
        const chosen = dispatchMissionEvent(run, { type: 'choose', choiceId: beat.branch.options[0].id });
        assert.equal(chosen.ok, true, chosen.reason);
        run = chosen.run;
      }
      const advanced = dispatchMissionEvent(run, { type: beat.event, at: 1 });
      assert.equal(advanced.ok, true, `${id}/${beat.objectiveId}: ${advanced.reason || ''}`);
      run = advanced.run;
    });
    assert.equal(run.status, 'complete', `${id} did not complete`);
    assert.ok(run.rewards.cash > 0);
  }
});

test('the new missions are gated by their prerequisites and the depot opens career work', () => {
  const rows = missionRows({ progress: { missionsCompleted: [] } }).catalogue;
  NEW_MISSIONS.forEach((id) => {
    const row = rows.find((entry) => entry.id === id);
    assert.ok(row, `${id} is not on the phone`);
    assert.equal(row.state, 'locked', `${id} is startable on a new save`);
    assert.ok(row.reason.length > 8, `${id} says what unlocks it`);
  });

  const producer = {
    profile: { careerId: 'producer', cash: 0, reputation: 0, xp: 0 },
    world: { day: 2, hour: 12, story: { flags: { 'depot-crew': true } } },
  };
  const offers = sideWork(producer, { venueId: 'west-depot', hour: 12, day: 2 });
  assert.equal(offers.length, 1);
  assert.equal(offers[0].id, 'depot-rehearsal-slot');
  assert.equal(offers[0].available, true);
  assert.equal(offers[0].pay, 160);
  assert.equal(sideWork(producer, { venueId: 'west-depot', hour: 23, day: 2 })[0].available, false, 'closed rooms do not pay');
  assert.deepEqual(sideWork({ ...producer, world: { ...producer.world, story: { flags: {} } } }, { hour: 12 }), []);

  const leverage = careerLeverage('artist', { 'split-even': true });
  assert.equal(leverage.length, 1);
  assert.equal(leverage[0].label, 'Even split');
  assert.ok(leverage[0].pay > 0);
});
