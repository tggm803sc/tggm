import test from 'node:test';
import assert from 'node:assert/strict';

import { MISSIONS, missionById } from '../src/world/data/story.js';
import { CHARACTERS } from '../src/world/data/cast.js';
import { MISSION_EVENTS, createMissionRun, dispatchMissionEvent, missionSteps } from '../src/world/mission-state.js';
import {
  DAY4_MISSION_IDS,
  DAY4_MISSIONS,
  applyDecision,
  day4Beat,
  day4Choice,
  day4Choices,
  day4Completion,
  day4EventTable,
  day4Mission,
  decisionLog,
  isDay4Mission,
} from '../src/world/day4-missions.js';
import { missionRows } from '../src/world/phone.js';
import { venueSceneId } from '../src/world/venues.js';

const CAREER = {
  profile: {
    id: 'p-day4',
    name: 'Test Driver',
    careerId: 'producer',
    cash: 1000,
    reputation: 40,
    xp: 300,
    avatar: {},
    districtId: 'studio-row',
  },
  progress: { missionsCompleted: [], missionsUnlocked: [], districtsUnlocked: [], xp: 300, level: 2 },
  world: { story: { decisions: {}, flags: {} } },
};

test('the beat-driven catalogue ships thirty-seven implemented missions', () => {
  assert.equal(DAY4_MISSION_IDS.length, 37);
  DAY4_MISSIONS.forEach((day4) => {
    const mission = missionById(day4.id);
    assert.ok(mission, `${day4.id} exists in the story catalogue`);
    assert.equal(mission.status, 'implemented');
    assert.equal(mission.playableSceneId, day4.sceneId, `${day4.id} declares its playable scene`);
    assert.ok(mission.objectives.length >= 3, `${day4.id} has a real objective chain`);
    assert.ok(isDay4Mission(day4.id));
  });
  // The opening chapter still has its four missions and chapter 2 keeps four.
  assert.equal(MISSIONS.filter((mission) => mission.chapterId === 'ch1-arrival').length, 4);
  assert.equal(MISSIONS.filter((mission) => mission.chapterId === 'ch2-signal').length, 5);
  assert.equal(MISSIONS.filter((mission) => mission.chapterId === 'ch3-room-808' && mission.status === 'implemented').length, 4);
  // Act 4.1 is four scenes, 4.2 adds five rooms, and 4.3 adds the site, seven
  // career rooms and the shared finale.
  assert.equal(MISSIONS.filter((mission) => mission.chapterId === 'ch-a4-01').length, 4);
  assert.equal(MISSIONS.filter((mission) => mission.chapterId === 'ch-a4-02').length, 5);
  assert.equal(MISSIONS.filter((mission) => mission.chapterId === 'ch-a4-03').length, 9);
  // 4.4 is the optional Flats chapter; 4.5 closes Act 4 with five scenes.
  assert.equal(MISSIONS.filter((mission) => mission.chapterId === 'ch-a4-04').length, 4);
  assert.equal(MISSIONS.filter((mission) => mission.chapterId === 'ch-a4-05').length, 5);
});

test('every day 4 objective has a mission event and a scene beat', () => {
  const table = day4EventTable();
  DAY4_MISSIONS.forEach((day4) => {
    const mission = missionById(day4.id);
    const steps = missionSteps(day4.id);
    assert.equal(steps.length, mission.objectives.length);
    mission.objectives.forEach((objective) => {
      const beat = day4Beat(day4.id, objective.id);
      assert.ok(beat, `${day4.id}/${objective.id} has a beat`);
      assert.equal(beat.event, MISSION_EVENTS[objective.id], `${objective.id} maps to its event`);
      assert.equal(table[objective.id], beat.event);
      const step = steps.find((entry) => entry.objectiveId === objective.id);
      assert.equal(step.event, beat.event, `${objective.id} step event matches the beat`);
      assert.equal(typeof beat.prompt, 'string');
      assert.ok(beat.prompt.length > 4);
    });
  });
});

test('day 4 dialogue choices are authorized, voiced and consequential', () => {
  const castIds = new Set(CHARACTERS.map((character) => character.id));
  let choices = 0;
  DAY4_MISSIONS.forEach((day4) => {
    const mission = missionById(day4.id);
    day4.beats.forEach((beat) => {
      (beat.lines || []).forEach((line) => {
        if (line.speakerId) assert.ok(castIds.has(line.speakerId), `${line.speakerId} is cast`);
      });
      if (!beat.branch) return;
      const ids = beat.branch.options.map((option) => option.id);
      ids.forEach((id) => {
        assert.ok(mission.branches.includes(id), `${day4.id} authorizes choice ${id}`);
        const option = day4Choice(day4.id, id);
        assert.ok(option.effects, `${id} has consequences`);
        assert.equal(typeof option.effects.note, 'string');
        choices += 1;
      });
      assert.ok(beat.branch.prompt.length > 8);
    });
    // Branch ids in the data are exactly the choices the beats offer.
    const offered = new Set(day4Choices(day4.id).map((option) => option.id));
    assert.deepEqual(new Set(mission.branches), offered, `${day4.id} branch table matches its beats`);
  });
  assert.ok(choices >= 12, `at least twelve meaningful decisions, got ${choices}`);
});

test('day 4 decisions persist once and cannot be farmed by replay', () => {
  const first = applyDecision(CAREER, 'm2-01-crown-offer', 'sign-crown', { at: 1 });
  assert.ok(first);
  assert.equal(first.world.story.decisions['m2-01-crown-offer'].choiceId, 'sign-crown');
  assert.equal(first.world.story.flags['crown-signed'], true);
  assert.equal(first.profile.cash, 1000 + 1500);
  assert.equal(first.profile.reputation, 40 - 10);
  assert.equal(first.progress.xp, 300 + 60);

  // A replay that changes the answer rewrites the decision and flag but pays nothing.
  const replay = applyDecision(first, 'm2-01-crown-offer', 'walk-crown', { at: 2 });
  assert.equal(replay.world.story.decisions['m2-01-crown-offer'].choiceId, 'walk-crown');
  assert.equal(replay.world.story.flags['crown-walked'], true);
  assert.equal(replay.profile.cash, first.profile.cash);
  assert.equal(replay.profile.reputation, first.profile.reputation);
  assert.equal(replay.world.story.decisions['m2-01-crown-offer'].paid, false);

  // The original save is untouched.
  assert.deepEqual(CAREER.world.story.decisions, {});
  assert.equal(CAREER.profile.cash, 1000);

  assert.equal(applyDecision(CAREER, 'm2-01-crown-offer', 'not-a-choice'), null);
  assert.equal(applyDecision(null, 'm2-01-crown-offer', 'sign-crown'), null);
  assert.equal(decisionLog(replay)[0].title, 'Crown Offer');
});

test('each day 4 mission can be played end to end through the state machine', () => {
  DAY4_MISSIONS.forEach((day4) => {
    const created = createMissionRun({ missionId: day4.id });
    assert.ok(created.ok, `${day4.id} starts`);
    let run = created.run;
    day4.beats.forEach((beat) => {
      const events = [];
      if (beat.branch) events.push({ type: 'choose', choiceId: beat.branch.options[0].id });
      events.push({ type: beat.event, at: Date.now() });
      events.forEach((event) => {
        const result = dispatchMissionEvent(run, event);
        assert.ok(result.ok, `${day4.id}/${beat.objectiveId} accepted ${event.type}: ${result.reason || ''}`);
        run = result.run;
      });
    });
    assert.equal(run.status, 'complete', `${day4.id} completes`);
    assert.ok(run.rewards.cash >= 0, `${day4.id} pays a non-negative cash reward`);
    assert.ok(run.rewards.xp > 0, `${day4.id} pays XP`);
    const copy = day4Completion(day4.id, run.choiceId);
    assert.ok(copy.subtitle.length > 20);
    assert.ok(copy.rows.some((row) => row.startsWith('Decision ·')));
  });
});

test('phone mission list gates the new missions behind their prerequisites', () => {
  const fresh = missionRows({ ...CAREER, progress: { ...CAREER.progress, missionsCompleted: [] } }, null);
  const byId = new Map(fresh.catalogue.map((row) => [row.id, row]));
  DAY4_MISSION_IDS.forEach((id) => {
    const row = byId.get(id);
    assert.ok(row, `${id} is listed`);
    assert.equal(row.state, 'locked', `${id} is not startable on a new save`);
    assert.match(row.reason, /^Finish .+ first\.$/, `${id} says what unlocks it`);
  });
  const ready = missionRows(
    { ...CAREER, progress: { ...CAREER.progress, missionsCompleted: ['m1-01-deadline-gate-9', 'm1-02-the-room', 'm1-03-play-it-for-the-city'] } },
    null,
  );
  assert.equal(ready.catalogue.find((row) => row.id === 'm1-04-first-drop').state, 'available');
  const done = missionRows({ ...CAREER, progress: { ...CAREER.progress, missionsCompleted: ['m1-04-first-drop'] } }, null);
  assert.equal(done.catalogue.find((row) => row.id === 'm1-04-first-drop').state, 'done');
});

test('the mission catalogue points at real scenes', () => {
  const scenes = new Set(['scene-airport', 'scene-studio', 'scene-district', 'scene-venue-neon-room', 'scene-venue-the-current', 'scene-venue-vega-casting', 'scene-venue-the-vault', 'scene-venue-harborline', 'scene-venue-west-depot', 'scene-venue-voss-office', 'scene-venue-nadine-salon', 'scene-venue-meridian-festival', 'scene-venue-crown-records', 'scene-venue-studio-808', 'scene-venue-meridian-hall', 'scene-venue-meridian-block', 'scene-venue-meridian-diner', 'scene-venue-salt-flats', 'scene-venue-pier-12']);
  DAY4_MISSIONS.forEach((day4) => {
    assert.ok(scenes.has(day4.sceneId), `${day4.id} scene exists`);
    assert.equal(day4Mission(day4.id).title, missionById(day4.id).title);
  });
});

test('every indoor beat mission plays in the room it names', () => {
  DAY4_MISSIONS.filter((day4) => day4.venueId).forEach((day4) => {
    const story = missionById(day4.id);
    assert.equal(day4.sceneId, venueSceneId(day4.venueId), `${day4.id} scene is its venue`);
    assert.equal(story.playableSceneId, day4.sceneId, `${day4.id} story scene matches`);
    assert.equal(story.implementation?.venue, day4.venueId, `${day4.id} story venue matches`);
  });
});

test('every host beat is spoken by the mission giver booked into the room', () => {
  DAY4_MISSIONS.filter((day4) => day4.venueId).forEach((day4) => {
    day4.beats.filter((beat) => beat.kind === 'talk' && beat.point === 'host').forEach((beat) => {
      assert.equal(beat.speakerId, day4.giverId, `${day4.id}/${beat.objectiveId} speaker must be the giver`);
    });
  });
});
