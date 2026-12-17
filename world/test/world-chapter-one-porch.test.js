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

test('real input takes the kit and walks out without moving the parked starter',()=>{
  const dom=installDom();
  let save=done(fresh(),['wake','family']);
  const actions=[];
  const {session,hud,prompts}=createHeadlessSession({dom,save,callbacks:{onHomeAction(action,context){
    actions.push(action);
    if(action==='chapter-one-kit')save=collectOpeningKit(save).save;
    if(action==='porch-walk-checkpoint'){
      assert.equal(context.position.sceneId,'scene-family-home');
      assert.equal(context.position.mode,'foot');
      assert.equal(context.position.vehicle.id,'family-sedan');
    }
    session.syncSave(save);
  }}});
  const step=()=>session.debugTick(1/60);
  try{
    session.start('family-home');
    session.debugTeleport(CHAPTER_ONE_KIT.x,CHAPTER_ONE_KIT.z,Math.PI/2);
    step();assert.match(prompts.at(-1),/notebook and car keys/);
    hud.touchState.interact=true;step();hud.touchState.interact=false;step();
    assert.equal(openingKitStatus(save),'collected');
    const parked=session.worldPosition().vehicle;
    session.debugTeleport(0,5.85,0);step();
    hud.touchState.y=-1;
    for(let i=0;i<150&&session.debugPose().player.z<10;i++)step();
    hud.touchState.y=0;step();
    assert.ok(session.debugPose().player.z>=10);
    assert.equal(session.sceneName,'family-home');
    assert.deepEqual(session.worldPosition().vehicle,parked);
    assert.equal(awaitingStarterGarageDeparture(save),true);
    assert.deepEqual(actions,['chapter-one-kit','porch-walk-checkpoint']);
  }finally{session.destroy();dom.restore();}
});
