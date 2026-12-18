import test from 'node:test';
import assert from 'node:assert/strict';
import { skipMovingDay } from '../src/world/entry.js';
import { createCareerSave, writeSave, loadSave } from '../src/world/save.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { installDom } from './fixtures/headless-dom.js';
import { activeFitGroundedMeters, applyActiveFit, meaningfulMotion, motionFrameLuma,
  readActiveFit } from '../src/world/life/active-fit.js';

const career=()=>createCareerSave({profile:{id:'fit-test',name:'Jordan',careerId:'artist',cash:100},now:100}).save;
const fitContext={sceneId:'scene-district',onFoot:true,free:true,day:3};

test('career-only workout receipts cannot mint XP, cash or an offline bonus save',()=>{
  const save=career();
  assert.equal(applyActiveFit(null,'workout-finish',{mode:'self-paced',cues:12},fitContext).ok,false);
  assert.equal(applyActiveFit(save,'workout-finish',{mode:'unknown',cues:12},fitContext).ok,false);
  assert.equal(applyActiveFit(save,'workout-finish',{mode:'camera-motion',cues:11},fitContext).ok,false);
  const result=applyActiveFit(save,'workout-finish',{mode:'self-paced',cues:12},fitContext);
  assert.equal(result.activeFit.workouts,1);
  assert.deepEqual(result.save.profile,save.profile);
  assert.deepEqual(result.save.progress,save.progress);
  assert.deepEqual(result.save.world.mystic,save.world.mystic);
  assert.deepEqual(result.activeFit.lastWorkout,{mode:'self-paced',day:3});
});

test('city strictly consumes bounded grounded capsule samples, not clocks, teleports or assists',()=>{
  const sample={sceneId:'scene-district',from:{x:0,z:0},to:{x:.05,z:0},dt:.02,gaitSpeed:2.5,grounded:true,moving:true};
  assert.equal(activeFitGroundedMeters(sample),.05);
  for(const change of [
    {sceneId:'scene-venue-studio-808'},{moving:false},{grounded:false},{depenetrated:true},{inMission:true},{assisted:true},
    {to:{x:24,z:0}},{gaitSpeed:0},{dt:.5},{to:{x:0,z:0}},
  ])assert.equal(activeFitGroundedMeters({...sample,...change}),0);
  assert.equal(applyActiveFit(career(),'city-start',{}, {...fitContext,free:false}).ok,false);
  assert.equal(applyActiveFit(career(),'city-start',{}, {...fitContext,onFoot:false}).ok,false);
});

test('exact 100 m receipt saves once and does not alter any progression or career wallet',()=>{
  const save=career();let {save:live}=applyActiveFit(save,'city-start',{},fitContext);
  for(let i=0;i<20;i++)live=applyActiveFit(live,'city-credit',{meters:5},fitContext).save;
  assert.deepEqual(readActiveFit(live).city,{id:'meridian-100m-v1',meters:100,stage:'done'});
  assert.equal(applyActiveFit(live,'city-credit',{meters:5},fitContext).ok,false);
  assert.deepEqual(live.profile,save.profile);
  assert.deepEqual(live.progress,save.progress);
  const map=new Map(),store={getItem:key=>map.get(key)??null,setItem:(key,v)=>map.set(key,v)};
  assert.ok(writeSave(live,store).ok);
  assert.deepEqual(readActiveFit(loadSave(live.slot,store).save),readActiveFit(live));
});

test('broad local image change detects synthetic motion without storing a frame',()=>{
  const p=new Uint8Array(32*24*4);
  const prior=motionFrameLuma(p);
  p.fill(240,0,32);
  assert.equal(meaningfulMotion(prior,motionFrameLuma(p)),false);
  p.fill(240,0,1000);
  assert.equal(meaningfulMotion(prior,motionFrameLuma(p)),true);
  assert.equal(meaningfulMotion(null,prior),false);
  assert.equal(motionFrameLuma(new Uint8Array(3)),null);
});

test('World session grants real physical district walking, not debug pose updates or idle frames',async()=>{
  const dom=installDom();
  let saved=skipMovingDay(career(),101).save;
  const h=createHeadlessSession({dom,save:saved,callbacks:{
    onActiveFit(action,payload,ctx){
      const result=applyActiveFit(saved,action,payload,ctx);
      if(result.ok)saved=result.save;
      return result;
    },
  }});
  try{
    const {session,hud}=h;
    session.start('free-roam');
    session.enterScene('scene-district');
    session.skipCinematic();
    for(let i=0;i<120&&session.playerIdentity.status==='loading';i++)await new Promise(resolve=>setImmediate(resolve));
    session.debugTeleport(-116,-123,0);
    const step=(n)=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
    step(4);
    assert.equal(session.phoneAction('activeFitCity'),true);
    session.debugTeleport(-48,160.8,Math.PI);
    step(90);
    assert.equal(readActiveFit(saved).city.meters,0);
    let motion=0;
    // Alternate vectors across a clear patch; no clock or debug position
    // adjustment is used to generate a single meter.
    for(let i=0;i<800&&readActiveFit(saved).city.meters<10;i++){
      hud.touchState.active=true;
      hud.touchState.y=0;
      hud.touchState.x=i%120<60?-.7:.7;
      const before=session.debugPose().player;
      step(1);
      const after=session.debugPose().player;
      motion+=Math.hypot(after.x-before.x,after.z-before.z);
    }
    assert.ok(readActiveFit(saved).city.meters>=10,JSON.stringify({motion,pose:session.debugPose(),probe:session.debugWalkProbe({heading:Math.PI/2}),save:readActiveFit(saved),toasts:h.toasts}));
  }finally{h.session.destroy();dom.restore();}
});
