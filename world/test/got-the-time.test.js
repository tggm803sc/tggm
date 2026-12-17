import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceMindset, missionState } from '../src/world/digital-mindset.js';
import { gotTimeState } from '../src/world/got-the-time.js';
import { createCareerSave, writeSave, readSaveSlots } from '../src/world/save.js';

const newSave = () => createCareerSave({ profile: { id: 'chapter-2-test', name: 'Jordan', careerId: 'producer' } }).save;
const desk = { onFoot: true, atDesk: true };
const plan = { action: 'time-plan', choice: 'callback' };
const finish = { action: 'time-finish', choice: 'clean' };
function completedOpening() {
  let save = advanceMindset(newSave(), { action: 'accept' }, { inChester: true, onFoot: true });
  save = advanceMindset(save, { action: 'arrive' }, desk);
  save = advanceMindset(save, { action: 'story-answer', choice: 'tell' }, desk);
  return advanceMindset(save, { action: 'save-session', mix: { cue: 36, direction: 'raw' } }, desk);
}
function roundTrip(save) {
  const rows = new Map(), storage = { getItem: k => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, v) };
  assert.equal(writeSave(save, storage).ok, true);
  return readSaveSlots(storage).saves[0];
}
test('chapter 02 cannot start early, off site, while driving, or inside another mission', () => {
  assert.equal(advanceMindset(newSave(), plan, desk), null);
  const before = completedOpening();
  for (const place of [{...desk, atDesk:false}, {...desk, onFoot:false}, {...desk, inMission:true}])
    assert.equal(advanceMindset(before, plan, place), null);
  assert.equal(advanceMindset(before, finish, desk), null);
  assert.equal(advanceMindset(before, {...plan, choice:'__proto__'}, desk), null);
});
test('both paths survive the career serializer without changing the first mission, wallet or payouts', () => {
  const before = completedOpening();
  for (const [choice, mix] of [['studio','raw'],['callback','clean']]) {
    const underway = roundTrip(advanceMindset(before, { ...plan, choice }, desk));
    assert.deepEqual(gotTimeState(underway), { step:'mix', plan:choice });
    assert.equal(advanceMindset(underway, { ...finish, choice:'wrong' }, desk), null);
    const done = roundTrip(advanceMindset(underway, { ...finish, choice:mix }, desk));
    assert.deepEqual(gotTimeState(done), { step:'complete', plan:choice, mix });
    assert.deepEqual(missionState(done), missionState(before));
    assert.equal(done.profile.cash, before.profile.cash);
    assert.equal(advanceMindset(done, finish, desk), null);
    assert.equal(advanceMindset(done, plan, desk), null);
  }
});
