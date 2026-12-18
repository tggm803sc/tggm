import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMissionResult, createCareerSave } from '../src/world/save.js';
import { SIDE_HUSTLES, transactSideHustle } from '../src/world/side-hustles.js';
import { applyProceduralStory, completedProceduralChapter, proceduralStoryBoard, readProceduralStories,
  settleProceduralStory } from '../src/world/procedural-stories.js';

const chapter1=['m1-01-deadline-gate-9','m1-02-the-room','m1-03-play-it-for-the-city','m1-04-first-drop'];
const newCareer=()=>createCareerSave({profile:{id:'city-call-qa',name:'Jordan QA',cash:500,xp:0,reputation:0},now:1}).save;
const completed=()=>chapter1.reduce((save,missionId)=>applyMissionResult(save,{missionId,rewards:{}}).save,newCareer());
const rich=()=>{
  const save=completed();
  save.world.music={tracks:[{id:'old',status:'released',release:{day:1}},{id:'fresh',status:'unreleased'}]};
  save.world.label={status:'signed',deal:{signedAt:1}};
  return save;
};
const ctx=day=>({day,free:true,at:22});
const action=(s,kind,id,day)=>applyProceduralStory(s,kind,{id},ctx(day));
function offerFor(save,family,from=1){
  for(let day=from;day<from+1200;day++){
    const offer=proceduralStoryBoard(save,{day}).offer;
    if(offer?.family===family)return {offer,day};
  }
  throw Error('No contract generated for '+family);
}
function baseEvent(offer){
  return {family:offer.family,site:offer.site,success:true,score:95,hour:23,key:offer.family+': native-1'.replaceAll(' ','')};
}

test('Chapter gate uses real scripted mission completion, not one offhand flag or one finished objective',()=>{
  const save=newCareer();
  save.world.story.flags={complete:true,chapterComplete:true,completed:true};
  save.world.entry.stage='city';
  assert.equal(proceduralStoryBoard(save).offer,null);
  const partial=applyMissionResult(save,{missionId:chapter1[3],rewards:{}}).save;
  assert.equal(completedProceduralChapter(partial),null);
  assert.ok(completedProceduralChapter(completed()));
  assert.ok(proceduralStoryBoard(completed()).offer);
  const freight=applyMissionResult(save,{missionId:'m6-01-airport-freight',rewards:{}}).save;
  assert.ok(proceduralStoryBoard(freight).offer,'A completed authored one-mission chapter is still a chapter.');
});

test('the offer is deterministic in a pacing window, and valid native families appear across later windows',()=>{
  const save=rich();
  const picks=new Set(),views=[];
  for(let day=1;day<=300;day+=3){
    const {offer}=proceduralStoryBoard(save,{day});
    assert.deepEqual(offer,proceduralStoryBoard(structuredClone(save),{day:day+2}).offer);
    picks.add(offer.family);views.push(offer.id);
    assert.ok(offer.caller && offer.site && offer.goal && offer.twist && offer.pay>0);
  }
  assert.equal(new Set(views).size,views.length);
  assert.deepEqual([...picks].sort(),['concert','court','cypher','escort','feature','release']);
  const plain=completed();
  for(let day=1;day<=300;day+=3)assert.ok(!['concert','release'].includes(proceduralStoryBoard(plain,{day}).offer.family));
});

test('only one active lead, reload and midnight retain it, late expiry cannot trap the following window',()=>{
  const save=rich();
  const {offer}=proceduralStoryBoard(save,{day:1});
  assert.equal(applyProceduralStory(save,'accept',{id:offer.id},{...ctx(1),free:false}).ok,false);
  const briefing=action(save,'brief',offer.id,1);
  assert.equal(briefing.ok,true);
  assert.equal(proceduralStoryBoard(briefing.save,{day:1}).briefed,true);
  const started=action(briefing.save,'accept',offer.id,3).save;
  const reloaded=JSON.parse(JSON.stringify(started));
  assert.equal(proceduralStoryBoard(reloaded,{day:4}).active.id,offer.id);
  assert.equal(action(reloaded,'accept',offer.id,4).ok,false);
  assert.equal(proceduralStoryBoard(reloaded,{day:5}).active.id,offer.id);
  const rolled=proceduralStoryBoard(reloaded,{day:6});
  assert.equal(rolled.active,null);
  assert.ok(rolled.offer&&rolled.offer.id!==offer.id);
  assert.equal(settleProceduralStory(reloaded,baseEvent(offer),ctx(6)).ok,false);
  assert.equal(action(reloaded,'accept',rolled.offer.id,6).ok,true);
});

test('every native family must match result and place; a qualifying receipt pays exactly once across reload',()=>{
  for(const family of ['concert','court','cypher','escort','feature','release']){
    const save=rich();
    const {offer,day}=offerFor(save,family);
    const started=action(save,'accept',offer.id,day).save;
    const before=started.profile.cash;
    const event=baseEvent(offer);
    assert.equal(action(started,'complete',offer.id,day).ok,false);
    assert.equal(settleProceduralStory(started,{...event,success:false},ctx(day)).save,started);
    assert.equal(settleProceduralStory(started,{...event,site:'another-site'},ctx(day)).ok,false);
    if (offer.min) assert.equal(settleProceduralStory(started,{...event,score:offer.min-1},ctx(day)).ok,false);
    if (family==='feature') assert.equal(settleProceduralStory(started,{...event,hour:15},ctx(day)).ok,false);
    const won=settleProceduralStory(started,event,ctx(day));
    assert.equal(won.ok,true);
    assert.equal(won.save.profile.cash,before+offer.pay);
    assert.deepEqual(won.save.progress.missionsCompleted,save.progress.missionsCompleted);
    assert.deepEqual(won.save.world.story,save.world.story);
    const reload=JSON.parse(JSON.stringify(won.save));
    assert.equal(settleProceduralStory(reload,event,ctx(day)).ok,false);
    assert.equal(reload.profile.cash,before+offer.pay);
    assert.equal(readProceduralStories(reload).history.length,1);
  }
});

test('only the physical VIP handoff can provide a positive native route receipt',()=>{
  const save=completed(),{offer,day}=offerFor(save,'escort');
  const joined=action(save,'accept',offer.id,day).save;
  const job=SIDE_HUSTLES.find(item=>item.id==='vip-chauffeur');
  const stop=point=>({sceneId:point.sceneId,x:point.x,z:point.z,onDriverSeat:true,freeRoam:true,speed:0,vehicleId:'family-sedan'});
  const load=transactSideHustle(joined,{id:job.id,action:'accept',receipt:null},stop(job.pickup));
  assert.equal(load.action,'accept');
  const receipt=load.save.world.sideHustles.active.receipt;
  assert.equal(settleProceduralStory(load.save,{...baseEvent(offer),success:load.action==='deliver'},ctx(day)).ok,false);
  const wrong=transactSideHustle(load.save,{id:job.id,action:'deliver',receipt},{...stop(job.destination),speed:16});
  assert.equal(wrong.ok,false);
  const done=transactSideHustle(load.save,{id:job.id,action:'deliver',receipt},stop(job.destination));
  assert.equal(done.action,'deliver');
  const bonus=settleProceduralStory(done.save,{...baseEvent(offer),key:'hustle:'+receipt,success:done.action==='deliver'},ctx(day));
  assert.equal(bonus.save.profile.cash,joined.profile.cash+job.pay+offer.pay);
  assert.equal(settleProceduralStory(bonus.save,{...baseEvent(offer),key:'hustle:'+receipt},ctx(day)).ok,false);
});

test('abandon consumes the offer but pays nothing; long seasons keep finite history',()=>{
  let save=rich();
  const balance=save.profile.cash;
  for(let day=1;day<=60;day+=3){
    const {offer}=proceduralStoryBoard(save,{day});
    assert.ok(offer);
    save=action(save,'accept',offer.id,day).save;
    save=action(save,'abandon',offer.id,day).save;
    assert.equal(proceduralStoryBoard(save,{day}).offer,null);
  }
  assert.equal(readProceduralStories(save).history.length,12);
  assert.equal(save.profile.cash,balance);
});

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { skipMovingDay } from '../src/world/entry.js';

test('actual World phone action routes to the signed VIP pickup, and native touch handoff pays one bonus',()=>{
  const dom=installDom();
  let saved=skipMovingDay(completed()).save;
  const {offer,day}=offerFor(saved,'escort');
  saved.world.day=day;
  saved.world.hour=16;
  const job=SIDE_HUSTLES.find(item=>item.id==='vip-chauffeur');
  const h=createHeadlessSession({dom,save:saved,displayProfile:'mobile-low',callbacks:{
    onCityCall(kind,payload,context){
      const result=applyProceduralStory(saved,kind,payload,context);
      if(result.ok)saved=result.save;
      return {...result,save:saved};
    },
    onSideHustle(request,context) {
      const result=transactSideHustle(saved,request,context);
      if(!result.ok)return result;
      const bonus=settleProceduralStory(result.save,{family:'escort',site:result.job.id,
        key:'hustle:'+request.receipt,success:result.action==='deliver'},{day:context.day});
      saved=bonus.save;
      return {...result,save:saved};
    },
  }});
  const {session,hud,engine,prompts}=h;
  Object.assign(engine.settings,{detail:'low',mobile:true,dynamicLights:0});
  const step=()=>session.debugTick(1/60);
  const park=point=>{
    const pose={x:point.x,z:point.z,heading:Math.PI/2};
    const restored=session.restoreWorldPosition({version:1,sceneId:point.sceneId,mode:'vehicle',
      player:{...pose,y:.06},vehicle:{...pose,id:'family-sedan'},seatId:'driver'});
    assert.ok(restored.restored);
    step();
    for(let n=0;n<90&&!session.debugDriveState().canDrive;n++)step();
    assert.equal(session.debugDriveState().canDrive,true);
  };
  const touch=()=>{hud.touchState.interact=true;step();hud.touchState.interact=false;step();};
  try{
    park(job.pickup);
    const before=saved.profile.cash;
    assert.equal(session.phoneAction('cityCall',{kind:'accept',id:offer.id}).ok,true);
    assert.equal(session.phoneAction('cityCall',{kind:'route',id:offer.id}).ok,true);
    assert.equal(session.debugPose().navigation.target,'side-hustle:vip-chauffeur:pickup');
    assert.equal(session.phoneAction('cityCall',{kind:'complete',id:offer.id}).ok,false);
    assert.equal(saved.profile.cash,before);
    assert.match(prompts.at(-1),/pick up the VIP/);
    touch();
    assert.equal(saved.world.sideHustles.active.id,job.id);
    assert.equal(saved.profile.cash,before);
    park(job.destination);
    assert.match(prompts.at(-1),/drop off the VIP/);
    touch();
    assert.equal(saved.profile.cash,before+job.pay+offer.pay);
    assert.equal(readProceduralStories(saved).history[0].status,'completed');
    touch();
    assert.equal(saved.profile.cash,before+job.pay+offer.pay);
  }finally{
    session.destroy();dom.restore();
  }
});

test('Chester offers rotate on the existing clock, keep one active dispatch, and only the correct local outcome pays',()=>{
  let save=completed();
  let day=1;
  for(;day<301;day+=3)if(proceduralStoryBoard(save,{day,scope:'chester'}).offer?.site==='chester-courthouse')break;
  const context={...ctx(day),scope:'chester'};
  const job=proceduralStoryBoard(save,context).offer;
  assert.equal(job?.id.split(':')[2],'cypher-courthouse');
  assert.notEqual(proceduralStoryBoard(save,{day}).offer?.site,'chester-courthouse');
  assert.equal(applyProceduralStory(save,'accept',{id:job.id},ctx(day)).ok,false,'No stale out-of-town offer ID');
  const brief=applyProceduralStory(save,'brief',{id:job.id},context);
  assert.ok(brief.ok);
  assert.equal(proceduralStoryBoard(brief.save,context).briefed,true);
  assert.equal(proceduralStoryBoard(brief.save,ctx(day)).briefed,false);
  const paidBefore=brief.save.profile.cash;
  const start=applyProceduralStory(brief.save,'accept',{id:job.id},context);
  assert.ok(start.ok);
  save=JSON.parse(JSON.stringify(start.save));
  assert.equal(proceduralStoryBoard(save,ctx(day)).active.id,job.id);
  assert.equal(settleProceduralStory(save,{family:'cypher',site:'chester',success:true,key:'park-win'},context).ok,false);
  assert.equal(settleProceduralStory(save,{family:'cypher',site:'chester-courthouse',success:false,key:'county-loss'},context).ok,false);
  const proof={family:'cypher',site:'chester-courthouse',success:true,key:'county-win'};
  const paid=settleProceduralStory(save,proof,context);
  assert.equal(paid.ok,true);
  assert.equal(paid.save.profile.cash,paidBefore+paid.pay);
  assert.equal(settleProceduralStory(paid.save,proof,context).ok,false);
  assert.equal(proceduralStoryBoard(paid.save,context).offer,null);
  assert.equal(proceduralStoryBoard(paid.save,{day:day+3,scope:'chester'}).offer?.id.split(':')[2],'grudge-chester');
});
