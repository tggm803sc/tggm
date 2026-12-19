import test from 'node:test';
import assert from 'node:assert/strict';
import { GENERATORS } from '../src/world/generators.js';
import { MISSIONS, missionById } from '../src/world/data/story.js';
import { applyDecision, day4Mission } from '../src/world/day4-missions.js';
import { createMissionRun, dispatchMissionEvent } from '../src/world/mission-state.js';
import { missionRows } from '../src/world/phone.js';
import { flatsInvitePoint, FLATS_INVITE_ID as id } from '../src/world/story/flats-invite-route.js';

test('canonical Local Engine has 13 chapter arcs and 20 character arcs; chapters 1–3 are 4/5/4 existing missions', () => {
  const { chapterArcs, characterArcs } = GENERATORS.arcs();
  assert.equal(chapterArcs.length, 13);
  assert.equal(characterArcs.length, 20);
  assert.deepEqual(chapterArcs.slice(0, 3).map(({ id, turn }) => [id, turn.length]), [
    ['ch1-arrival', 4], ['ch2-signal', 5], ['ch3-room-808', 4],
  ]);
  const def = day4Mission(id);
  assert.equal(def.giverId, 'nia-bellamy', 'preserve the current playable script and Story Bible despite conflicting mission metadata');
  assert.ok(def.beats[1].lines.every(line => line.speakerId === 'nia-bellamy'));
  assert.ok(def.completion.rows.includes('Next: Depot Session'));
});

test('the native Phone locks Flats before Harborline and Room 808 until West Depot', () => {
  const early = MISSIONS.slice(0, MISSIONS.findIndex(row => row.id === 'm2-03-harborline-money'));
  const read = rows => missionRows({ progress: { missionsCompleted: rows.map(row => row.id) } }, null).catalogue;
  assert.equal(read(early).find(mission => mission.id === id).state, 'locked');
  assert.equal(read([...early, missionById('m2-03-harborline-money')]).find(mission => mission.id === id).state, 'available');
  const withFlats = read([...early, missionById('m2-03-harborline-money'), missionById(id)]);
  assert.equal(withFlats.find(mission => mission.id === 'm2-05-depot-session').state, 'available');
  assert.equal(withFlats.find(mission => mission.id === 'm3-01-the-split').state, 'locked');
});

test('Flats GPS changes from the actual parked ride to Nia then the finish', () => {
  const vehicle = { x: -38, z: -96.5 };
  const scene = { triggers: { venue: { x: 40, z: -30, radius: 9 }, booth: { x: 19.2, z: -52, radius: 2.6 } } };
  assert.equal(flatsInvitePoint('reach-flats', scene, null, false), null);
  assert.deepEqual(flatsInvitePoint('reach-flats', scene, vehicle, false), {
    x: -38, z: -96.5, radius: 4.6, label: 'Get in the driver’s seat',
  });
  assert.deepEqual(flatsInvitePoint('meet-crew', scene, vehicle, true), {
    ...scene.triggers.venue, label: 'Nia · crew check-in',
  });
  assert.deepEqual(flatsInvitePoint('run-route', scene, vehicle, true), {
    ...scene.triggers.booth, label: 'Flats Invite · finish marker',
  });
  assert.equal(flatsInvitePoint('run-route', scene, vehicle, false).x, -38);
});

test('pre-picking terms, cancel and an unauthorized answer cannot advance; both real choices can finish', () => {
  for (const choiceId of ['run-clean', 'run-for-the-card']) {
    const fresh = createMissionRun({ missionId: id, now: 1 }).run;
    assert.equal(dispatchMissionEvent(fresh, { type: 'choose', choiceId }).ok, false);
    const checkIn = dispatchMissionEvent(fresh, { type: 'enter-vehicle' }).run;
    for (const event of [{ type: 'arrive-pickup' }, { type: 'choose', choiceId: 'not-a-choice' }, { type: 'route-complete' }]) {
      const denied = dispatchMissionEvent(checkIn, event);
      assert.equal(denied.ok, false);
      assert.strictEqual(denied.run, checkIn);
    }
    const chosen = dispatchMissionEvent(checkIn, { type: 'choose', choiceId });
    const start = dispatchMissionEvent(chosen.run, { type: 'arrive-pickup' });
    assert.equal(start.next, 'run-route');
    const finish = dispatchMissionEvent(start.run, { type: 'route-complete', elapsed: 52, at: 54 });
    assert.equal(finish.complete, true);
    assert.equal(finish.run.choiceId, choiceId);
    assert.equal(dispatchMissionEvent(finish.run, { type: 'route-complete' }).ok, false);
  }
});

test('a confirmed card payout is applied once even after ordinary serialized reload', () => {
  const base = { profile: { cash: 200, reputation: 10 }, world: { story: { decisions: {}, flags: {} } }, progress: {} };
  const once = applyDecision(base, id, 'run-for-the-card', { at: 5 });
  const twice = applyDecision(JSON.parse(JSON.stringify(once)), id, 'run-for-the-card', { at: 10 });
  assert.equal(once.profile.cash, 700);
  assert.equal(twice.profile.cash, once.profile.cash);
  assert.equal(twice.world.story.flags['flats-card'], true);
  assert.equal(twice.world.story.decisions[id].paid, false);
  assert.deepEqual(base.world.story.decisions, {});
});
