import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { readNeeds } from '../src/world/life/needs.js';
import { familySupperStatus, finishFamilySupper, readFamilyVisits, talkToFamily } from '../src/world/life/family-visits.js';
import { HOME_DINING_SEATS } from '../src/world/game/furniture-seating.js';

function fixture(reducedMotion=false) {
  const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester supper QA'}),
    backgroundId:'graft',careerId:'producer',now:10});
  const opening=createCareerSave({profile,now:20}).save;
  const save=skipMovingDay(opening,21).save;
  return {opening,save:{...save,settings:{...save.settings,reducedMotion},world:{...save.world,life:{
    ...save.world.life,
    activities:{stats:{hunger:40,social:40,mood:51,stress:23}},
  }}}};
}

test('family meal requires completion at the table; homecoming and needs survive reload exactly once',()=>{
  const {opening,save}=fixture();
  const day=12;
  const context={day,completed:true,seated:true,method:'table',at:31};
  assert.equal(finishFamilySupper(opening,context).save,opening);
  assert.equal(finishFamilySupper(save,{...context,completed:false}).save,save);
  assert.equal(finishFamilySupper(save,{...context,seated:false}).save,save);
  assert.equal(finishFamilySupper(save,{...context,method:'instant'}).save,save);
  let talked=save;
  for(const id of ['denise-stackhouse','ray-stackhouse','nia-stackhouse'])
    talked=talkToFamily(talked,id,{day,hour:19,at:30}).save;
  const meal=finishFamilySupper(talked,context);
  assert.equal(meal.ok,true);
  assert.equal(meal.visitCompleted,true);
  const restored=JSON.parse(JSON.stringify(meal.save));
  const family=readFamilyVisits(restored);
  assert.equal(family.mealDay,day);
  assert.deepEqual(family.supper,{day,method:'table'});
  assert.deepEqual(family.checkIn,{day,count:1});
  assert.equal(readNeeds(restored).hunger,64);
  assert.equal(readNeeds(restored).social,49);
  assert.equal(readNeeds(restored).mood,56);
  assert.equal(readNeeds(restored).stress,19);
  assert.deepEqual(restored.profile,save.profile);
  assert.deepEqual(restored.world.entry,save.world.entry);
  assert.equal(finishFamilySupper(restored,context).save,restored);
  assert.equal(familySupperStatus(restored,{day:day-1}).ok,false);
  assert.equal(familySupperStatus(restored,{day:day+1}).ok,true);
});

for(const reduced of [false,true])test(`native Chester chair interaction respects cancellation, seating and ${reduced?'reduced motion':'animated completion'}`,async()=>{
  const dom=installDom();
  let {save}=fixture(reduced);
  let settlements=0;
  const {session,hud,prompts}=createHeadlessSession({dom,save,callbacks:{onFinishFamilySupper(context){
    settlements++;
    const result=finishFamilySupper(save,context);
    if(result.ok)save=result.save;
    return result;
  }}});
  const chair=HOME_DINING_SEATS[2];
  const at={x:chair.approachX,z:chair.approachZ,heading:chair.heading};
  const step=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(.05);};
  const act=()=>{hud.touchState.interact=true;step();hud.touchState.interact=false;step();};
  const cycleUntil=(pred,max=240)=>{for(let i=0;i<max&&!pred();i++)step();assert(pred(),JSON.stringify({seat:session.debugSeating(),prompt:prompts.at(-1)}));};
  try{
    session.start('free-roam');
    session.enterScene('scene-family-home',{spawn:at});
    session.skipCinematic();
    for(let i=0;session.playerIdentity.status==='loading'&&i<80;i++)await new Promise(resolve=>setImmediate(resolve));
    step(8);
    assert.match(prompts.at(-1),/sit down for a family meal/i);
    hud.touchState.interact=true;
    step();
    hud.touchState.interact=false;
    assert.equal(settlements,0,'no settlement at prompt activation');
    step();
    if(!reduced){
      cycleUntil(()=>session.debugSeating().supper?.stage==='eating');
      assert.equal(session.debugSeating().player.phase,'seated');
      hud.touchState.x=0;hud.touchState.y=-1;step(2);hud.touchState.y=0;
      cycleUntil(()=>!session.debugSeating().player);
      assert.equal(session.debugSeating().meal.finished,false);
      assert.equal(settlements,0);
      assert.equal(readFamilyVisits(save).supper,undefined);
      session.debugTeleport(at.x,at.z,at.heading);
      step(8);
      act();
      cycleUntil(()=>session.debugSeating().meal?.sipped===true);
      assert.equal(session.debugSeating().meal.bite,3);
      assert.equal(settlements,0,'even the last sip does not equal cleanup');
    }
    cycleUntil(()=>settlements===1);
    assert.equal(session.debugSeating().player.phase,'seated');
    assert.equal(readFamilyVisits(save).supper.method,reduced?'reduced-motion':'table');
    assert.equal(readNeeds(save).hunger,64);
    step(12);
    assert.doesNotMatch(prompts.at(-1),/eat the family meal|sit down for a family meal/);
    assert.equal(settlements,1);
  }finally{session.destroy();dom.restore();}
});
