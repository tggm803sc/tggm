import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';
import { COOKING_PHASES } from '../src/world/game/live-kitchen-sequence.js';
import { finishChesterCooking } from '../src/world/life/home-cooking.js';

test('real Chester session performs one E-to-sink take, cancels on movement and cannot settle it twice',async()=>{
 const dom=installDom();
 const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Chester cook session'}),
   backgroundId:'graft',careerId:'producer',now:10});
 let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
 let settlements=0;
 const {session,hud,prompts}=createHeadlessSession({dom,save,callbacks:{onFinishChesterCooking(context){
  settlements++;
  const result=finishChesterCooking(save,context);
  if(result.ok)save=result.save;
  return result;
 }}});
 const atFridge={x:7.42,z:2.02,heading:Math.PI/2};
 const step=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(.05);};
 const act=()=>{hud.touchState.interact=true;step();hud.touchState.interact=false;step();};
 try{
  session.start('free-roam');
  session.enterScene('scene-family-home',{spawn:atFridge});
  session.skipCinematic();
  for(let i=0;session.playerIdentity.status==='loading'&&i<80;i++)await new Promise(resolve=>setImmediate(resolve));
  step(8);
  assert.match(prompts.at(-1),/cook a meal/i);
  act();
  assert.equal(session.debugCooking().active,true);
  hud.touchState.x=0; hud.touchState.y=-1; step(2); hud.touchState.y=0;
  assert.equal(session.debugCooking().phase,'cancelled');
  assert.equal(settlements,0);
  session.debugTeleport(atFridge.x,atFridge.z,atFridge.heading);
  step(4);
  act();
  const seen=new Set(),samples=[];
  for(let i=0;i<1100;i++){
   step();
   const snap=session.debugCooking(), seating=session.debugSeating();
   seen.add(snap.phase);
   if(snap.phase.startsWith('to-'))samples.push(snap.position);
   if(!snap.active)break;
   if(snap.phase==='eat')assert.equal(seating.player?.phase,'seated');
  }
  const end=session.debugCooking();
  assert.equal(end.phase,'done',JSON.stringify(end));
  assert.deepEqual(end.history,COOKING_PHASES);
  assert.equal(end.settled,true);
  assert.equal(settlements,1);
  assert.ok(end.position.z>5.55 && end.position.x<6.5);
  assert.ok(Math.max(...samples.slice(1).map((p,i)=>Math.hypot(p.x-samples[i].x,p.z-samples[i].z)))<.95);
  assert.equal(session.debugSeating().player,null);
  step(20);
  assert.equal(settlements,1);
 }finally{session.destroy();dom.restore();}
});
