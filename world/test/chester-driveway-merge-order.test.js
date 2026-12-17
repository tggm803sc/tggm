import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { FAMILY_DRIVEWAY } from '../src/world/game/family-driveway-link.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

test('the staged Chester driveway car waits for moving traffic and joins behind it',()=>{
const dom=installDom();
const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Merge QA'}),backgroundId:'graft',careerId:'producer',now:10}).profile;
const save=createCareerSave({profile,now:20,vehicleId:'compact-sedan'}).save;
delete save.world.entry.starterGaragePending;
const {session,hud}=createHeadlessSession({dom,save});
const drive=()=>session.debugDriveState();
const estate=()=>session.debugState.vehicles.find(car=>car.id==='chester-eastbound-estate');
const tick=()=>session.debugTick(1/60);
const hits=()=>session.debugState.trafficHits;
try {
  session.start('family-home'); session.enterScene('scene-neighborhood'); session.debugEnterVehicle('driver');
  // Stage once at the physical mouth, just clear of the eastbound lane.
  session.debugDrive({x:FAMILY_DRIVEWAY.x,z:FAMILY_DRIVEWAY.z+.10,heading:Math.PI/2,speed:0});
  hud.touchState.brake=true;
  for(let frame=0;frame<150&&!drive().canDrive;frame++)tick();
  const waiting=drive();
  assert.equal(waiting.canDrive,true,'car ready before the merge sequence');
  let seenBehind=false, passed=null, waited=0;
  for(;waited<1600;waited++){
    tick();
    const car=estate();
    if(!car)continue;
    if(car.x<waiting.x-5) seenBehind=true;
    if(seenBehind && car.x>waiting.x+6 && car.speed>2){passed=car;break;}
  }
  hud.touchState.brake=false;
  assert.ok(passed,JSON.stringify({waiting,estate:estate(),after:drive(),waited,hits:hits()}));
  assert.ok(Math.abs(drive().x-waiting.x)<.15&&Math.abs(drive().z-waiting.z)<.15);
  const before=hits();
  let joined=null;
  for(let i=0;i<500;i++){
    const p=drive();
    const h=Math.abs(p.z-9.55)>.38?1.91:Math.PI/2;
    hud.touchState.x=Math.max(-.70,Math.min(.70,(p.heading-h)*2.7));
    hud.touchState.y=p.speed<5?-.75:0;
    tick();
    const q=drive(),lead=estate();
    if(q.x>waiting.x+7 && Math.abs(q.z-9.55)<.85 && Math.abs(q.heading-Math.PI/2)<.32 && lead?.x>q.x+5){joined={car:q,lead,i};break;}
  }
  assert.ok(joined,JSON.stringify({waiting,passed,after:drive(),estate:estate(),hits:hits()}));
  assert.equal(session.sceneName,'neighborhood');
  assert.equal(hits(),before);
  assert.equal(before,0);
  console.log('Q007_STAGE_RECEIPT',JSON.stringify({waiting,passed,waited,joined,trafficHits:hits()-before}));
} finally {session.destroy();dom.restore();}

});
