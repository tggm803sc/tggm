import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { CHESTER_BED_REST } from '../src/world/game/home-detail-effects.js';
import { chesterNapClock, finishBodyCare } from '../src/world/life/body-care.js';
import { readNeeds } from '../src/world/life/needs.js';

function fixture() {
  const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester nap QA'}),
    backgroundId:'graft',careerId:'producer',now:10});
  const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
  return {...save,settings:{...save.settings,reducedMotion:false},
    world:{...save.world,life:{...save.world.life,activities:{stats:{energy:18,stress:29}}}}};
}

test('nap settles Chester bed and authoritative same-day clock once, preserving other sinks and schedules',()=>{
  const save=fixture();
  const context={completed:true,kind:'sleep',place:'chester-family-home',hour:21,day:4,at:30};
  assert.deepEqual(chesterNapClock(21,4),{hour:21.5,day:4,minutes:30});
  assert.deepEqual(chesterNapClock(23.75,4),{hour:23+59/60,day:4,minutes:14});
  assert.equal(chesterNapClock(23.99,4),null);
  assert.equal(chesterNapClock(24,4),null);
  assert.equal(chesterNapClock(-.01,4),null);
  assert.equal(chesterNapClock(NaN,4),null);
  assert.equal(chesterNapClock(21,0),null);
  assert.equal(finishBodyCare(save,{...context,completed:false}).save,save);
  assert.equal(finishBodyCare(save,{...context,kind:'shower'}).napClock,undefined);
  assert.equal(finishBodyCare(save,{...context,place:'apartment-2b'}).napClock,undefined);
  const rested=finishBodyCare(save,context);
  assert.ok(rested.ok);
  assert.deepEqual(rested.napClock,{hour:21.5,day:4,minutes:30});
  assert.equal(readNeeds(rested.save).energy,54);
  assert.equal(readNeeds(rested.save).stress,20);
  assert.equal(rested.save.world.hour,21.5);
  assert.equal(rested.save.world.day,4);
  assert.deepEqual(rested.save.world.life.bodyCare.sleep,{day:4,at:30,place:'chester-family-home',napMinutes:30,wakeHour:21.5});
  assert.deepEqual(rested.save.profile,save.profile);
  assert.deepEqual(rested.save.world.entry,save.world.entry);
  const continued=JSON.parse(JSON.stringify(rested.save));
  const same=finishBodyCare(continued,{...context,hour:22});
  assert.equal(same.save,continued);
  assert.equal(same.already,true);
  assert.equal(same.napClock,undefined);
  const tooLate=finishBodyCare(save,{...context,hour:23.99});
  assert.ok(tooLate.ok);
  assert.equal(tooLate.napClock,undefined,'near midnight still restores Energy without opening an overnight time skip');
});

test('native Chester bed advances only after a successful completed rest, never from cancellation or failed storage',async()=>{
  const dom=installDom();
  let save=fixture();
  let attempts=0,storageOk=false;
  const {session,hud,prompts}=createHeadlessSession({dom,save,callbacks:{onHomeBodyCare(context){
    attempts++;
    if(!storageOk)return {ok:false,reason:'test storage failure'};
    const result=finishBodyCare(save,context);
    if(result.ok)save=result.save;
    return result;
  }}});
  const at={x:CHESTER_BED_REST.approachX,z:CHESTER_BED_REST.approachZ};
  const tick=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(.05);};
  const act=()=>{hud.touchState.interact=true;tick();hud.touchState.interact=false;tick();};
  const stage=()=>{session.debugTeleport(at.x,at.z,Math.PI);tick(4);assert.match(prompts.at(-1),/sleep in your bed/i);};
  try{
    session.start('free-roam');
    session.enterScene('scene-family-home');
    session.skipCinematic();
    for(let i=0;session.playerIdentity.status==='loading'&&i<80;i++)await new Promise(resolve=>setImmediate(resolve));
    session.debugSetHour(21);
    stage();
    act();tick(18);
    assert.equal(attempts,0);
    hud.touchState.x=0;hud.touchState.y=-1;tick(2);hud.touchState.y=0;tick(18);
    assert.equal(session.debugSeating().player,null);
    assert.equal(attempts,0);
    assert.equal(save.world.life.bodyCare,undefined);
    stage();act();tick(140);
    assert.equal(attempts,1);
    assert.ok(session.clock().hour<21.45,'failed persistence leaves only ordinary elapsed time');
    assert.equal(save.world.life.bodyCare,undefined);
    act();tick(18);
    storageOk=true;
    stage();act();
    const before=session.clock();
    tick(140);
    assert.equal(save.world.life.bodyCare.sleep.napMinutes,30);
    assert.equal(attempts,2);
    assert.ok(session.clock().hour>before.hour+.5);
    assert.ok(session.clock().hour>=save.world.life.bodyCare.sleep.wakeHour);
    assert.equal(session.clock().day,before.day);
    tick(12);
    assert.equal(attempts,2);
  }finally{session.destroy();dom.restore();}
});
