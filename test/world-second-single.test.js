/**
 * TGG World — Imani's second single, "Second Door".
 *
 * What these pin: the brief only appears after a Northside release has earned a
 * night; the objectives cannot be skipped or reordered; a take only qualifies on
 * the asked-for direction, a different direction from the previous master, and a
 * real quality bar; naming the master puts the new title in the portfolio and
 * leaves every earlier master untouched; completion pays once through the
 * existing reward path, survives a JSON round trip, and never pays twice.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { scoreTake } from '../src/world/studio-recording.js';
import { createCareerSave, applyMissionResult } from '../src/world/save.js';
import {
  SECOND_SINGLE,
  SECOND_SINGLE_DIRECTION,
  SECOND_SINGLE_ID,
  advanceSecondSingle,
  nameSecondSingleTrack,
  qualifySecondSingleTake,
  readSecondSingle,
  secondSingleCatalogue,
  secondSingleEligible,
  secondSingleReferenceMaster,
  secondSingleRun,
  startSecondSingle,
} from '../src/world/second-single.js';

const takeOn = (beatId, mixId, delta = 3) =>
  scoreTake({ beatId, mixId, hits: Array.from({ length: 12 }, () => ({ delta })) });

const clean = takeOn('room-tempo', 'dry');

const releasedNorthside = {
  id: 'master-001',
  sessionId: 'studio-808:d8',
  title: 'Late Bus',
  beatId: 'boom-bap',
  mixId: 'ride',
  beatLabel: 'Boom bap · 92',
  mixLabel: 'Ride the fader',
  grade: 'S',
  gradeLabel: 'Mastered',
  percent: 100,
  coverage: 'northside',
  recordedDay: 8,
  master: 'northside',
  status: 'released',
  release: { channel: 'northside', day: 8, rate: 45, ownership: 'northside', eligibleFrom: 9 },
  revenue: { gross: 500, paid: 225, days: 3 },
  history: [{ kind: 'recorded', day: 8 }],
};

const previousMaster = {
  id: 'master-002',
  sessionId: 'studio-808:d11',
  title: 'Room Tone',
  beatId: 'boom-bap',
  mixId: 'ride',
  beatLabel: 'Boom bap · 92',
  mixLabel: 'Ride the fader',
  grade: 'S',
  gradeLabel: 'Mastered',
  percent: 100,
  coverage: 'desk',
  recordedDay: 11,
  master: 'player',
  status: 'unreleased',
  release: null,
  revenue: { gross: 0, paid: 0, days: 0 },
  history: [{ kind: 'recorded', day: 11 }],
};

function baseSave({ tracks = [releasedNorthside, previousMaster], released = true } = {}) {
  const save = createCareerSave({
    profile: {
      id: 'second-single-test',
      name: 'Ade Goode',
      careerId: 'producer',
      careerLabel: 'Producer',
      districtId: 'studio-row',
      cash: 2400,
      reputation: 40,
      xp: 600,
      energy: 90,
      skills: { performance: 2, writing: 2, production: 3, business: 1 },
    },
  }).save;
  return {
    ...save,
    world: {
      ...save.world,
      day: 14,
      hour: 23,
      music: { tracks: released ? tracks : [previousMaster], count: tracks.length, ledger: [], history: [] },
    },
  };
}

/** Walk the mission up to (not through) the take objective. */
function atTakeStep(save = baseSave()) {
  let current = startSecondSingle(save, { day: 14 }).save;
  current = advanceSecondSingle(current, 'message-read').save;
  current = advanceSecondSingle(current, 'enter-studio').save;
  current = advanceSecondSingle(current, 'room-booked').save;
  return current;
}

/** The mission after the take, with the new master sitting in the folder. */
function atNamingStep() {
  const cut = advanceSecondSingle(atTakeStep(), 'take-cut', { take: clean, previous: previousMaster, trackId: 'master-003' });
  return {
    ...cut.save,
    world: {
      ...cut.save.world,
      music: {
        ...cut.save.world.music,
        count: 3,
        tracks: [
          ...cut.save.world.music.tracks,
          {
            id: 'master-003',
            title: 'Second Door',
            beatId: 'room-tempo',
            mixId: 'dry',
            beatLabel: 'Room tempo · 104',
            mixLabel: 'Keep it dry',
            grade: 'S',
            gradeLabel: 'Mastered',
            percent: clean.percent,
            master: 'player',
            status: 'unreleased',
            release: null,
            revenue: { gross: 0, paid: 0, days: 0 },
            history: [{ kind: 'recorded', day: 14 }],
          },
        ],
      },
    },
  };
}

test('the second single is only offered after a Northside release has earned a night', () => {
  const unsigned = baseSave({ released: false });
  assert.equal(secondSingleEligible(unsigned), false);
  assert.equal(startSecondSingle(unsigned, { day: 12 }).ok, false);
  assert.equal(readSecondSingle(unsigned).status, 'none');

  const unearned = baseSave({
    tracks: [releasedNorthside, previousMaster].map((track) =>
      track.id === 'master-001' ? { ...track, revenue: { gross: 0, paid: 0, days: 0 } } : track,
    ),
  });
  assert.equal(secondSingleEligible(unearned), false);

  const armed = baseSave();
  assert.equal(secondSingleEligible(armed), true);
  const started = startSecondSingle(armed, { day: 14 });
  assert.equal(started.ok, true);
  assert.match(started.line, /Late Bus/);
  assert.equal(readSecondSingle(started.save).status, 'active');
  assert.equal(readSecondSingle(started.save).stepIndex, 0);

  // The same settlement runs again after a reload: it must not rewrite the brief.
  const again = startSecondSingle(started.save, { day: 14 });
  assert.equal(again.ok, false);
  assert.equal(again.already, true);
  assert.deepEqual(readSecondSingle(again.save), readSecondSingle(started.save));
});

test('the objectives run in order and refuse a step that is not next', () => {
  const armed = startSecondSingle(baseSave(), { day: 14 }).save;
  const skipped = advanceSecondSingle(armed, 'room-booked');
  assert.equal(skipped.ok, false);
  assert.match(skipped.reason, /Read Imani/);

  const read = advanceSecondSingle(armed, 'message-read');
  assert.equal(read.ok, true);
  assert.equal(read.stepLabel, 'Get to Studio 808');

  const arrive = advanceSecondSingle(read.save, 'enter-studio');
  assert.equal(arrive.stepIndex, 2);
  const booked = advanceSecondSingle(arrive.save, 'room-booked');
  assert.equal(booked.ok, true);
  assert.equal(readSecondSingle(booked.save).stepIndex, 3);

  // A second booking is not a skip: the take is the only thing that advances here.
  const again = advanceSecondSingle(booked.save, 'room-booked');
  assert.equal(again.ok, false);
  assert.match(again.reason, /Cut Room tempo/);
});

test('a take only qualifies on the brief, a new direction and the quality bar', () => {
  const wrongBeat = takeOn('boom-bap', 'dry');
  assert.equal(qualifySecondSingleTake(wrongBeat, previousMaster).ok, false);
  assert.match(qualifySecondSingleTake(wrongBeat, previousMaster).reason, /Room tempo/);

  const wrongMix = takeOn('room-tempo', 'ride');
  assert.equal(qualifySecondSingleTake(wrongMix, previousMaster).ok, false);
  assert.match(qualifySecondSingleTake(wrongMix, previousMaster).reason, /dry/i);

  // 80ms still lands in the pocket on room tempo; the bar needs a pass that misses.
  const rough = takeOn('room-tempo', 'dry', 120);
  const roughGate = qualifySecondSingleTake(rough, previousMaster);
  assert.equal(roughGate.ok, false);
  assert.match(roughGate.reason, new RegExp(String(SECOND_SINGLE_DIRECTION.minPercent)));

  const sameAsLast = qualifySecondSingleTake(clean, { ...previousMaster, beatId: 'room-tempo', mixId: 'dry', beatLabel: 'Room tempo · 104', mixLabel: 'Keep it dry' });
  assert.equal(sameAsLast.ok, false);
  assert.match(sameAsLast.reason, /Room Tone/);

  const pass = qualifySecondSingleTake(clean, previousMaster);
  assert.equal(pass.ok, true);
  assert.ok(pass.percent >= SECOND_SINGLE_DIRECTION.minPercent);
});

test('the brief measures against the previous release, not the last rough take', () => {
  const tracked = {
    ...baseSave().world.music,
    tracks: [
      releasedNorthside,
      previousMaster,
      {
        ...previousMaster,
        id: 'master-003',
        sessionId: 'studio-808:d11b',
        title: 'Room Tone (alt)',
        beatId: 'room-tempo',
        mixId: 'dry',
        beatLabel: 'Room tempo · 104',
        mixLabel: 'Keep it dry',
        percent: 21,
        grade: 'D',
      },
    ],
  };
  const withAlt = { ...baseSave(), world: { ...baseSave().world, music: tracked } };
  const reference = secondSingleReferenceMaster(withAlt, 'master-004');
  assert.equal(reference.id, 'master-001');
  assert.equal(qualifySecondSingleTake(clean, reference).ok, true);
  // The rough take itself would have blocked a retry; the release does not.
  assert.equal(qualifySecondSingleTake(clean, tracked.tracks[2]).ok, false);
});

test('a failed take leaves the mission where it was', () => {
  const atTake = atTakeStep();
  const failed = advanceSecondSingle(atTake, 'take-cut', { take: takeOn('boom-bap', 'dry'), previous: previousMaster, trackId: 'master-003' });
  assert.equal(failed.ok, false);
  assert.equal(readSecondSingle(failed.save).stepIndex, 3);
  assert.equal(readSecondSingle(failed.save).trackId, null);
});

test('naming the master finishes the mission, renames only that track and pays once', () => {
  const atTake = atTakeStep();
  const cut = advanceSecondSingle(atTake, 'take-cut', { take: clean, previous: previousMaster, trackId: 'master-003' });
  assert.equal(cut.ok, true);
  assert.equal(cut.complete, false);
  assert.equal(readSecondSingle(cut.save).stepIndex, 4);
  assert.equal(readSecondSingle(cut.save).trackId, 'master-003');

  // The master exists in the portfolio before it is named.
  const withMaster = atNamingStep();

  const named = nameSecondSingleTrack(withMaster, { trackId: 'master-003', title: 'Open Late' });
  assert.equal(named.ok, true);
  assert.equal(named.complete, true);
  assert.equal(readSecondSingle(named.save).status, 'complete');
  assert.equal(readSecondSingle(named.save).title, 'Open Late');
  assert.equal(readSecondSingle(named.save).completedDay, 14);

  const tracks = named.save.world.music.tracks;
  assert.equal(tracks.find((track) => track.id === 'master-003').title, 'Open Late');
  assert.deepEqual(tracks.find((track) => track.id === 'master-001'), releasedNorthside);
  assert.deepEqual(tracks.find((track) => track.id === 'master-002'), previousMaster);

  const paid = applyMissionResult(named.save, { missionId: SECOND_SINGLE_ID, rewards: SECOND_SINGLE.rewards });
  assert.equal(paid.ok, true);
  assert.equal(paid.duplicate, false);
  assert.equal(paid.save.profile.cash, named.save.profile.cash + SECOND_SINGLE.rewards.cash);
  assert.equal(paid.save.world.story.flags['second-door-mastered'], true);

  // A replay (or a duplicated callback after a reload) is a no-op on the wallet.
  const replay = applyMissionResult(paid.save, { missionId: SECOND_SINGLE_ID, rewards: SECOND_SINGLE.rewards });
  assert.equal(replay.duplicate, true);
  assert.equal(replay.save.profile.cash, paid.save.profile.cash);

  // Naming again is refused: the mission is closed and cannot be farmed.
  const rename = nameSecondSingleTrack(paid.save, { trackId: 'master-003', title: 'Again' });
  assert.equal(rename.ok, false);
});

test('the phone catalogue lists Second Door while it runs and after it completes', () => {
  assert.deepEqual(secondSingleCatalogue(baseSave()), [], 'nothing to list before the brief arrives');

  const armed = startSecondSingle(baseSave(), { day: 14 }).save;
  const running = secondSingleCatalogue(armed);
  assert.equal(running.length, 1);
  assert.equal(running[0].id, SECOND_SINGLE_ID);
  assert.equal(running[0].state, 'active');
  assert.equal(running[0].career, true, 'career missions offer no menu Play button');
  assert.match(running[0].detail, /^1\/5/);

  const named = nameSecondSingleTrack(atNamingStep(), { trackId: 'master-003', title: 'Open Late' });
  assert.equal(named.complete, true);
  const done = secondSingleCatalogue(named.save);
  assert.equal(done[0].state, 'done');
  assert.match(done[0].detail, /Open Late/);

  // The completion outlives the working state: a save that only kept the
  // progress entry still lists the mission as complete.
  const awarded = applyMissionResult(named.save, { missionId: SECOND_SINGLE_ID, rewards: SECOND_SINGLE.rewards }).save;
  const legacy = { ...awarded, world: { ...awarded.world, secondSingle: undefined } };
  assert.equal(secondSingleCatalogue(legacy)[0].state, 'done');
});

test('the brief and its progress survive a JSON round trip', () => {
  const atTake = atTakeStep();
  const restored = JSON.parse(JSON.stringify(atTake));
  assert.deepEqual(readSecondSingle(restored), readSecondSingle(atTake));
  const view = secondSingleRun(restored);
  assert.equal(view.steps.length, 5);
  assert.equal(view.steps[view.stepIndex].objectiveId, 'ss-cut-take');
  const advanced = advanceSecondSingle(restored, 'take-cut', { take: clean, previous: previousMaster, trackId: 'master-003' });
  assert.equal(advanced.ok, true);
  assert.equal(secondSingleRun(advanced.save).stepIndex, 4);
});
