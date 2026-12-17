import { FAMILY_FALLBACK_CAR, familyToChester } from '../src/world/life/chester-property-layout.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  awaitingStarterGarageDeparture, CHAPTER_ONE_KIT, collectOpeningKit,
  completeMovingDay, continueDecision, openingKitStatus, recordStarterPorchDeparture,
} from '../src/world/entry.js';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';

function fresh() {
  return createCareerSave({ profile: createPlayerProfile({ avatar: defaultAvatarConfig({ name: 'Porch QA' }),
    backgroundId: 'graft', careerId: 'producer', now: 10 }).profile, now: 20 }).save;
}
const done = (save, ids) => ids.reduce((s, id) => completeMovingDay(s, id, 21).save, save);

test('shelf pickup follows the goodbye, round-trips in the career and cannot duplicate or change wallet/garage', () => {
  const initial = fresh();
  assert.equal(openingKitStatus(initial), 'waiting');
  assert.equal(collectOpeningKit(initial).ok, false);
  assert.equal(recordStarterPorchDeparture(done(initial, ['wake', 'family'])).ok, false);
  const after = collectOpeningKit(done(initial, ['wake', 'family']));
  assert.equal(after.ok, true);
  assert.equal(collectOpeningKit(after.save).save, after.save);
  const map = new Map();
  const store = { setItem: (k,v) => map.set(k,v), getItem: k => map.get(k) ?? null };
  assert.equal(writeSave(after.save, store).ok, true);
  const resumed = loadSave(after.save.slot, store).save;
  assert.equal(openingKitStatus(resumed), 'collected');
  const porch = recordStarterPorchDeparture(resumed);
  assert.equal(porch.ok, true);
  assert.equal(continueDecision(porch.save).target, 'scene-neighborhood');
  assert.deepEqual(porch.save.world.entry.movingDay.done, ['wake', 'family', 'leave']);
  assert.equal(awaitingStarterGarageDeparture(porch.save), false);
  assert.deepEqual(porch.save.world.garage, resumed.world.garage);
  assert.equal(porch.save.profile.cash, resumed.profile.cash);
  assert.equal(recordStarterPorchDeparture(porch.save).ok, false);
});

test('real session input can take the kit, exit through the front door and reach the same car', () => {
  const dom = installDom();
  let save = done(fresh(), ['wake', 'family']);
  const h = createHeadlessSession({ dom, save, callbacks: { onHomeAction(action, context) {
    if (action === 'chapter-one-kit') save = collectOpeningKit(save).save;
    if (action === 'porch-departure') {
      assert.equal(context.position.sceneId, 'scene-neighborhood');
      assert.equal(context.position.mode, 'foot');
      assert.deepEqual(context.position.vehicle, { ...familyToChester(FAMILY_FALLBACK_CAR), id:'family-sedan' });
      save = recordStarterPorchDeparture(save).save;
    }
    h.session.syncSave(save);
  } } });
  const { session, hud, prompts } = h;
  const step = () => session.debugTick(1 / 60);
  const interact = () => { hud.touchState.interact = true; step(); hud.touchState.interact = false; step(); };
  try {
    session.start('family-home');
    session.debugTeleport(CHAPTER_ONE_KIT.x, CHAPTER_ONE_KIT.z, Math.PI / 2);
    step();
    assert.match(prompts.at(-1), /notebook and car keys/);
    interact();
    assert.equal(openingKitStatus(save), 'collected');
    const vehicle = session.debugVehicle().id;
    session.debugTeleport(0, 6.55, 0);
    step();
    assert.match(prompts.at(-1), /open the front door/);
    interact();
    assert.equal(session.sceneName, 'neighborhood');
    const car = session.debugDriveState();
    assert.equal(session.debugVehicle().id, vehicle);
    assert.equal(car.x, -5.6);
    assert.equal(car.z,familyToChester(FAMILY_FALLBACK_CAR).z);
    assert.equal(session.worldPosition().vehicle.id, vehicle);
  } finally { session.destroy(); dom.restore(); }
});
