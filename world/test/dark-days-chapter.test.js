import test from 'node:test';
import assert from 'node:assert/strict';
import { DARK_DAYS, applyDarkDays, darkDaysBoard, darkDaysScene } from '../src/world/story/dark-days.js';
import { threadFor, readPhone } from '../src/world/phone.js';

const makeSave=()=>({profile:{id:'test',name:'Jordan',cash:400,reputation:0}, progress:{},world:{}});
const base={ onFoot:true,reachable:true,inMission:false,day:2,hour:22,mayaAvailable:true };
function options(save, extra={}){return {...base,sceneId:darkDaysScene(save)?.target.sceneId,...extra};}
function act(save,method,id,extra={}){
  const reply=applyDarkDays(save,method,{id},options(save,extra),11);
  assert.ok(reply.ok,reply.reason);
  return reply.save;
}
function choose(save,id,extra){return act(save,'select',id,extra);}
function start(save,i){return act(save,'track',DARK_DAYS.missions[i].id);}
function chooseRoute(save,i,n=0){
  save=start(save,i);save=choose(save,darkDaysScene(save).options[0].id);
  return choose(save,darkDaysScene(save).options[n].id);
}
function finishEarly({other=false}={}){
  let save=choose(chooseRoute(makeSave(),0,other?1:0),'settle');
  save=chooseRoute(save,1,other?1:0);
  if(!other)save=choose(save,'handoff');
  save=choose(save,'settle');
  save=chooseRoute(save,2,other?1:0);
  for(const cue of darkDaysScene(save).branch.pattern)save=choose(save,''+cue);
  return save;
}

test('uses the exact six ordered source titles and canonical choice IDs',()=>{
  assert.deepEqual(DARK_DAYS.missions.map(m=>m.id),['digital-mindset','got-the-time','hurt-my-soul','what-is-l-u-v','heart-racing-demon-chasing','goals']);
  assert.deepEqual(DARK_DAYS.missions[5].hook.options.map(row=>row[0]),['book-studio','listening-party']);
  const blank=makeSave();
  assert.equal(applyDarkDays(blank,'track',{id:'goals'},base).ok,false);
  assert.equal(darkDaysBoard(blank).completed,0);
});

test('Digital Mindset requires actual presence and Maya, saves named mix; call and unlocked gig differ',()=>{
  const startSave=start(makeSave(),0);
  assert.equal(applyDarkDays(startSave,'select',{id:'raw'},options(startSave,{mayaAvailable:false})).ok,false);
  assert.equal(applyDarkDays(startSave,'select',{id:'raw'},options(startSave,{sceneId:'scene-district'})).ok,false);
  const raw=choose(startSave,'raw');
  assert.equal(raw.world.darkDays.studioTake.title,'Jordan · Digital Mindset');
  assert.equal(raw.world.darkDays.studioTake.cue,24);
  const a=choose(choose(raw,'old-spot'),'settle');
  const b=choose(choose(raw,'own-door'),'settle');
  assert.ok(threadFor(readPhone(a),'tariq-vaughn')?.unread);
  assert.ok(threadFor(readPhone(b),'maya-osei')?.unread);
  assert.notEqual(a.world.darkDays.receipts['digital-mindset'].branch.gig,b.world.darkDays.receipts['digital-mindset'].branch.gig);
  const booked=act(a,'gig','digital-mindset');
  assert.equal(darkDaysScene(booked).place,'chester-cypher');
  const worked=choose(booked,'finish-gig');
  assert.equal(applyDarkDays(worked,'gig',{id:'digital-mindset'},options(worked)).ok,false);
});

test('late freight is not paid; retry is real, and the crew option requires a second location',()=>{
  let save=choose(chooseRoute(makeSave(),0),'settle');
  save=chooseRoute(save,1);
  assert.equal(darkDaysScene(save).place,'meridian-diner');
  assert.equal(applyDarkDays(save,'select',{id:'settle'},options(save,{sceneId:'scene-venue-studio-808'})).ok,false);
  const late=choose(save,'handoff',{day:3,hour:1});
  assert.equal(darkDaysScene(late).step,'hook');
  assert.equal(late.profile.cash,save.profile.cash);
  const retry=choose(late,'crew-first',{day:3,hour:1});
  const handed=choose(retry,'handoff',{day:3,hour:1.5});
  assert.equal(darkDaysScene(handed).place,'studio');
  assert.ok(choose(handed,'settle',{day:3,hour:2}).world.darkDays.receipts['got-the-time']);
});

test('both branches of all six, legitimate meals/overnight cues, clean route and real budget settle once',()=>{
  for(const other of [false,true]){
    let save=chooseRoute(finishEarly({other}),3,other?1:0);
    if(other){
      assert.equal(applyDarkDays(save,'select',{id:'0'},options(save,{hour:14})).ok,false);
      for(const cue of darkDaysScene(save).branch.pattern)save=choose(save,''+cue);
    }else{
      assert.equal(applyDarkDays(save,'select',{id:'settle'},options(save)).ok,false);
      save={...save,world:{...save.world,life:{family:{mealDay:2}}}};
      save=choose(save,'settle');
    }
    save=chooseRoute(save,4,other?1:0);
    assert.equal(darkDaysScene(save).branch.route,other?'i77-north':'undertow');
    assert.equal(applyDarkDays(save,'drive-complete',{},options(save)).ok,false);
    save=act(save,'drive-complete',undefined,{driveVerified:true,onFoot:false});
    save=chooseRoute(save,5,other?1:0);
    const cost=darkDaysScene(save).branch.cost;
    const noFunds={...save,profile:{...save.profile,cash:5}};
    assert.equal(applyDarkDays(noFunds,'select',{id:'settle'},options(noFunds)).ok,false);
    const resumed=JSON.parse(JSON.stringify(save));
    const finished=choose(resumed,'settle');
    assert.equal(finished.profile.cash,save.profile.cash-cost);
    assert.equal(darkDaysBoard(finished).completed,6);
    assert.equal(finished.world.darkDays.nextAct,other?'audience-first':'record-first');
    assert.equal(applyDarkDays(finished,'select',{id:'settle'},base).ok,false);
    const gig=act(finished,'gig','goals');
    assert.equal(darkDaysScene(gig).place,other?'the-current':'studio');
    const played=choose(gig,other?'keep-notes':'keep-master');
    assert.ok(played.world.darkDays.receipts.goals.followUp);
  }
});
