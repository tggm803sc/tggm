/**
 * Mission access and the Gate 9 handoff.
 *
 * These tests exist because progression used to be recorded and never read:
 * `progress.missionsUnlocked` was written by every completion and consulted by
 * nothing, so a new save could start the finale from the menu. Every assertion
 * below goes through the same helper the menu, the phone, Auto-Route and the
 * session use.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MISSIONS, missionById } from '../src/world/data/story.js';
import { LORE } from '../src/world/data/bible.js';
import { GENERATORS } from '../src/world/generators.js';
import { buildAutoRoute } from '../src/world/auto-route.js';
import { missionRows } from '../src/world/phone.js';
import { recordMayaTerms } from '../src/world/maya-story.js';
import { applyMissionResult, createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import {
  GATE9_CALLED,
  GATE9_DEFERRED,
  GATE9_MISSION_ID,
  gate9State,
  missionAvailable,
  missionPrerequisites,
  startMission,
} from '../src/world/progression.js';
import { GATE9_ACCEPT, GATE9_DEFER, decideGate9, gate9DecisionPending } from '../src/world/gate9-call.js';
import { applyCareerActivity, careerLoop } from '../src/world/career-loops.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

function freshSave(now = 20) {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Gate Runner' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now });
  assert.equal(created.ok, true);
  return created.save;
}

function complete(save, missionId) {
  const mission = missionById(missionId);
  const applied = applyMissionResult(save, {
    missionId,
    rewards: { ...mission.rewards, unlocks: mission.unlocks, districts: [] },
  });
  assert.equal(applied.ok, true);
  return applied.save;
}

/** Earn the career's first rank through its three real gigs, using the same rules as play. */
function earnFirstRank(save, careerId) {
  let next = save;
  careerLoop(careerId).activities.forEach((entry, index) => {
    const result = applyCareerActivity(next, {
      venueId: entry.venueId,
      action: entry.action,
      day: index + 1,
      success: true,
    });
    assert.ok(result, `${careerId} gig ${index + 1} earns through the real career loop`);
    next = result.save;
  });
  return next;
}

test('a new career can only start the opening mission', () => {
  const save = freshSave();
  const open = MISSIONS.filter((mission) => missionAvailable(save, mission).available).map((mission) => mission.id);
  assert.deepEqual(open, [GATE9_MISSION_ID]);

  for (const missionId of ['m1-02-the-room', 'm2-01-crown-offer', 'm2-05-depot-session', 'm3-04-signature']) {
    const before = JSON.parse(JSON.stringify(save));
    const refused = startMission(save, missionId);
    assert.equal(refused.ok, false, `${missionId} cannot start on a new save`);
    assert.ok(refused.reason.length > 8, `${missionId} explains what is missing`);
    assert.deepEqual(save, before, `${missionId} refusal does not mutate the save`);
  }

  assert.equal(startMission(save, 'm9-99-not-a-mission').ok, false);
});

test('the mainline opens one mission at a time through the producer career room and finale', () => {
  let save = earnFirstRank(freshSave(), 'producer');
  // The seven career rooms are alternatives. Follow the save's producer branch;
  // the other six are asserted closed below.
  // 4.4 is optional and sits outside the spine: it opens from the festival and
  // never gates 4.5, so the single-chain assertion covers the spine without it.
  // Chapter 8 is a second pair of alternatives inside one chapter: like the
  // career rooms, this walk follows the door the save opened and asserts the
  // other one stays shut.
  const mainline = MISSIONS.filter(
    (mission) =>
      mission.chapterId !== 'ch-a4-04' &&
      mission.id !== 'm8-01-the-set-that-sticks' &&
      mission.id !== 'm9-01-the-headline' &&
      (!mission.requires?.careerId || mission.requires.careerId === 'producer'),
  );
  const freightIndex = mainline.findIndex(mission => mission.id === 'm6-01-airport-freight');
  mainline.splice(1, 0, ...mainline.splice(freightIndex, 1));
  mainline.forEach((mission, index) => {
    // Act 4 also needs the Act 3 position, not only the previous mission.
    if (mission.chapterId === 'ch-a4-01' || mission.chapterId === 'ch-a4-03') {
      save = {
        ...save,
        world: { ...save.world, story: { ...save.world.story, flags: { ...(save.world.story.flags || {}), 'signature-own': true } } },
      };
    }
    const access = missionAvailable(save, mission);
    assert.equal(access.available, true, `${mission.id} is open when its turn comes: ${access.reason}`);
    const next = mainline[index + 1];
    // 4.5.1 opens directly from the festival finale, so it is the one spine
    // entry that is already available while the previous scene is the last
    // 4.3 mission; everything after it still waits its turn.
    if (next && !(mission.id === 'm4-28-last-twenty' && next.id === 'm4-29-the-envelope') && next.id !== 'm7-01-the-room-answers') {
      assert.equal(missionAvailable(save, next).available, false, `${next.id} stays closed`);
    }
    save = complete(save, mission.id);
    // The invitation in The Room is the choice Chapter 8 is built on. This walk
    // answers it as the producer, which is the door it then follows.
    if (mission.id === 'm7-01-the-room-answers') save = recordMayaTerms(save, 'terms-producer');
  });
  assert.equal(mainline.every((mission) => missionAvailable(save, mission).available), true);

  // The artist's chapter 8 door never opens on the producer's agreement, even
  // with both Chapter 7 missions complete.
  const artistDoor = missionAvailable(save, missionById('m8-01-the-set-that-sticks'));
  assert.equal(artistDoor.available, false);
  assert.equal(save.progress.missionsCompleted.includes('m8-02-the-credit'), true);

  // The optional Flats chapter is open from the festival and still unplayed in
  // a spine-only run; it was never required to reach the Act 4.5 ending.
  assert.equal(missionAvailable(save, missionById('m4-10-sunday-run')).available, true);
  assert.equal(save.progress.missionsCompleted.includes('m4-10-sunday-run'), false);
  assert.equal(save.progress.missionsCompleted.includes('m4-33-pier-twelve'), true);

  const otherCareers = MISSIONS.filter((mission) => mission.requires?.careerId && mission.requires.careerId !== 'producer');
  otherCareers.forEach((mission) => {
    const access = missionAvailable(save, mission);
    assert.equal(access.available, false, `${mission.id} belongs to another career`);
    assert.match(access.reason, /belongs to the .* career/);
  });

  // Replaying a finished mission is allowed and does not advance anything else.
  const replay = startMission(save, 'm1-01-deadline-gate-9');
  assert.equal(replay.ok, true);
  assert.equal(replay.replay, true);
});

test('prerequisites derive from chapter and order, not from the unlock record', () => {
  assert.deepEqual(missionPrerequisites(missionById('m1-02-the-room')), ['m1-01-deadline-gate-9']);
  assert.deepEqual(missionPrerequisites(missionById('m2-01-crown-offer')), ['m1-04-first-drop']);
  assert.deepEqual(missionPrerequisites(missionById(GATE9_MISSION_ID)), []);

  // m1-04 records the chapter id, not m2-01. The helper must still open m2-01.
  let save = freshSave();
  ['m1-01-deadline-gate-9', 'm1-02-the-room', 'm1-03-play-it-for-the-city', 'm1-04-first-drop'].forEach((id) => {
    save = complete(save, id);
  });
  assert.equal(save.progress.missionsUnlocked.includes('m2-01-crown-offer'), false, 'the record still has the old hole');
  assert.equal(missionAvailable(save, missionById('m2-01-crown-offer')).available, true, 'the rule does not');

  // The stage generator and the runtime share one prerequisite function.
  const generated = GENERATORS['mission-structure']().missions;
  generated.forEach((entry) => {
    assert.deepEqual(entry.prerequisites, missionPrerequisites(missionById(entry.id)), `${entry.id} prerequisites agree`);
  });
});

test('the Gate 9 call records accept or defer, persists it and refuses a second answer', () => {
  const storage = memoryStorage();
  const fresh = freshSave();
  assert.equal(gate9State(fresh), 'unset');
  assert.equal(gate9DecisionPending(fresh), true);

  // Accepting writes gate9-called and nothing else.
  const accepted = decideGate9(fresh, GATE9_ACCEPT, { at: 30 });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.state, 'called');
  assert.equal(accepted.save.world.story.flags[GATE9_CALLED], true);
  assert.equal(accepted.save.world.story.flags[GATE9_DEFERRED], undefined);
  assert.equal(gate9State(accepted.save), 'called');
  assert.equal(fresh.world.story.flags[GATE9_CALLED], undefined, 'the input save is untouched');

  assert.equal(writeSave(accepted.save, storage).ok, true);
  const reloaded = loadSave('slot-1', storage);
  assert.equal(reloaded.ok, true);
  assert.equal(gate9State(reloaded.save), 'called', 'the call persists');

  // Deferring is its own state, and it does not lock the mission.
  const deferred = decideGate9(freshSave(), GATE9_DEFER, { at: 40 });
  assert.equal(deferred.ok, true);
  assert.equal(deferred.state, 'deferred');
  assert.equal(deferred.save.world.story.flags[GATE9_DEFERRED], true);
  assert.equal(gate9State(deferred.save), 'deferred');
  assert.equal(missionAvailable(deferred.save, missionById(GATE9_MISSION_ID)).available, true);

  // The decision is final: a second answer cannot flip or duplicate it.
  const again = decideGate9(deferred.save, GATE9_ACCEPT, { at: 50 });
  assert.equal(again.ok, false);
  assert.equal(again.state, 'deferred');
  assert.equal(gate9State(deferred.save), 'deferred');

  // An unknown answer changes nothing.
  const unknown = decideGate9(freshSave(), 'walk-away');
  assert.equal(unknown.ok, false);
  assert.equal(unknown.state, 'unset');

  // Starting the mission checks availability only; it never writes the handoff.
  const started = startMission(fresh, GATE9_MISSION_ID, MISSIONS);
  assert.equal(started.ok, true);
  assert.equal(started.save, fresh);
  assert.equal(gate9State(fresh), 'unset', 'pressing Play does not answer the call');
});

test('menu, phone and Auto-Route agree on every locked mission', () => {
  let save = freshSave();
  save = complete(save, 'm1-01-deadline-gate-9');
  save = complete(save, 'm1-02-the-room');

  const route = buildAutoRoute({ save, missions: MISSIONS, venues: [], career: null, hour: 22 });
  const cards = new Map(route.options.filter((option) => option.category === 'mission').map((option) => [option.missionId, option]));
  const catalogue = new Map(missionRows(save).catalogue.map((row) => [row.id, row]));

  MISSIONS.forEach((mission) => {
    const access = missionAvailable(save, mission);
    assert.equal(cards.get(mission.id).available, access.available, `Auto-Route agrees on ${mission.id}`);
    if (!access.available) assert.equal(cards.get(mission.id).reason, access.reason);
    const row = catalogue.get(mission.id);
    const expected = mission.id === 'm1-03-play-it-for-the-city' ? 'available' : access.available ? (row.state === 'done' ? 'done' : 'available') : 'locked';
    assert.equal(row.state, expected, `phone agrees on ${mission.id}`);
    if (!access.available) assert.equal(row.reason, access.reason);
  });
});

test('a lane cannot be opened by a district the save does not have', () => {
  const save = freshSave();
  const applied = applyMissionResult(save, {
    missionId: 'm1-01-deadline-gate-9',
    rewards: { cash: 1200, reputation: 8, xp: 250, unlocks: missionById('m1-01-deadline-gate-9').unlocks, districts: ['studio-row'] },
  });
  assert.equal(applied.ok, true);
  assert.ok(applied.save.progress.districtsUnlocked.includes('studio-row'));

  const storyDistricts = new Set(LORE.districts.map((district) => district.id));
  applied.save.progress.districtsUnlocked.forEach((id) => assert.ok(storyDistricts.has(id), `${id} is a story district`));
  assert.equal(storyDistricts.has('midtown'), false, 'the downtown map id is not a story district');
});
