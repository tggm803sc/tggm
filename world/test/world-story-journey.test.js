import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../src/world/data/story.js';
import { newLifeState, MOVING_DAY, continueDecision } from '../src/world/entry.js';
import { nextStoryMission, storyOffer, recordStoryStart, recordStoryCompletion, storyFreeRoam } from '../src/world/story-journey.js';

const ids = ['m1-01-deadline-gate-9','m6-01-airport-freight','m1-02-the-room','m1-03-play-it-for-the-city','m1-04-first-drop'];
function life(done = []) {
  return { profile: { cash: 975, xp: 40, careerId: 'producer' },
    progress: { missionsCompleted: done }, world: { entry: newLifeState({ at: 1 }), garage: { activeVehicleId: 'family-sedan' }, story: { flags: {} } } };
}
test('new life gets a story invitation only after Moving Day and the recording corner', () => {
  const save = life();
  assert.equal(storyOffer(save), null);
  save.world.entry.movingDay.done = MOVING_DAY.map(row => row.id);
  assert.equal(storyOffer(save), null);
  save.world.life = { apartment: { studio: true } };
  assert.equal(storyOffer(save)?.id, ids[0]);
});
test('arrival chapters advance through the real early freight return, without skipping the next legacy chapter', () => {
  for (let i = 0; i < ids.length; i++) {
    assert.equal(nextStoryMission(life(ids.slice(0,i)))?.id, ids[i]);
  }
});
test('locked and unimplemented missions cannot be started or selected', () => {
  const save = life();
  assert.equal(recordStoryStart(save, ids[2]), save);
  const missions = [
    { id: 'a', chapterId: 'test', order: 1, status: 'planned' },
    { id: 'b', chapterId: 'test', order: 2, status: 'implemented' },
  ];
  assert.equal(nextStoryMission(save, missions), null);
});
test('career alternatives use real prerequisites and do not replay a completed stage', () => {
  const missions = [
    { id: 'a', chapterId: 'test', order: 1, status: 'implemented' },
    { id: 'artist', chapterId: 'test', order: 2, status: 'implemented', prerequisites: ['a'], requires: { careerId: 'artist' } },
    { id: 'producer', chapterId: 'test', order: 3, status: 'implemented', prerequisites: ['a'], requires: { careerId: 'producer', careerXp: 10 } },
  ];
  const save = life(['a']);
  assert.equal(nextStoryMission(save, missions), null);
  save.world.career = { careerId: 'producer', xp: 10 };
  assert.equal(nextStoryMission(save, missions)?.id, 'producer');
  save.progress.missionsCompleted.push('producer');
  assert.equal(nextStoryMission(save, missions), null);
});
test('checkpoints survive reload without touching wallet, garage or completion ledger', () => {
  const save = life(ids.slice(0,2));
  const before = structuredClone(save);
  const running = recordStoryStart(save, ids[2], MISSIONS, 2);
  assert.equal(continueDecision(running).target, ids[2]);
  const completed = { ...running, progress: { missionsCompleted: ids.slice(0,3) } };
  const checkpoint = recordStoryCompletion(completed, ids[2], MISSIONS, 3);
  assert.equal(continueDecision(JSON.parse(JSON.stringify(checkpoint))).target, ids[3]);
  const roam = storyFreeRoam(checkpoint, 4);
  assert.equal(roam.world.entry.suspendedMission, ids[3]);
  assert.equal(roam.world.entry.missionId, null);
  assert.deepEqual(roam.profile, save.profile);
  assert.deepEqual(roam.world.garage, save.world.garage);
  assert.deepEqual(roam.progress, completed.progress);
  assert.deepEqual(save, before);
});
test('Charlotte and Chester life checkpoints resume at the correct existing scene', () => {
  const save = life();
  save.world.entry.stage = 'chester';
  assert.equal(continueDecision(save).target, 'scene-neighborhood');
  save.world.entry.stage = 'first-apartment';
  assert.equal(continueDecision(save).target, 'scene-apartments');
});
test('completed story stays playable in free roam without replaying the ending', () => {
  const missions = [{ id: 'last', chapterId: 'test', order: 1, status: 'implemented' }];
  const save = recordStoryCompletion(life(['last']), 'last', missions, 2);
  assert.equal(save.world.entry.mode, 'free-roam');
  assert.equal(save.world.entry.missionId, null);
  assert.equal(nextStoryMission(save, missions), null);
});
