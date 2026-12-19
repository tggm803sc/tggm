import assert from 'node:assert/strict';
import test from 'node:test';
import { ACT4_CHAPTERS } from '../src/world/act4-missions.js';
import { ACT4_CAREER_CHAPTERS, ACT4_CAREER_XP_GATE } from '../src/world/act4-festival.js';
import { ACT4_ENDING_MISSION_ID, ENDING_POSITIONS, endingRecord } from '../src/world/act4-offer.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { awardCareerXp } from '../src/world/careers.js';
import { applyDecision, day4Mission } from '../src/world/day4-missions.js';
import { missionById } from '../src/world/data/story.js';
import { act4DecisionOptions, checkpointPayload, createMissionRun, dispatchMissionEvent,
  restoreMissionRun } from '../src/world/mission-state.js';
import { missionAvailable, orderedMissions, startMission } from '../src/world/progression.js';
import { applyMissionResult, createCareerSave, loadSave, writeSave } from '../src/world/save.js';

const FESTIVAL = 'm4-04-meridian-festival';
const FINALE = 'm4-28-last-twenty';
const HEARING = 'm4-08-three-minutes';
const SIGNATURE = 'm3-04-signature';

function begin(careerId, {signature=true}={}) {
  const {profile}=createPlayerProfile({backgroundId:'graft',careerId,now:1,
    avatar:defaultAvatarConfig({name:'Act 4 QA'})});
  const save=createCareerSave({profile,now:2}).save;
  const order=orderedMissions();
  const gate=order.findIndex(mission=>mission.id===SIGNATURE);
  return {...save,progress:{...save.progress,missionsCompleted:order.slice(0,gate+1).map(mission=>mission.id)},
    world:{...save.world,story:{decisions:{},flags:signature?{'signature-own':true}:{}}}};
}

function browserStorage() {
  const map=new Map();
  return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
}

function roundtrip(save,storage) {
  const written=writeSave(save,storage);
  assert.ok(written.ok,written.message);
  const loaded=loadSave(written.save.slot,storage);
  assert.ok(loaded.ok);
  return loaded.save;
}

function play(save,missionId,{choiceByObjective,storage}={}) {
  const launch=startMission(save,missionId);
  assert.ok(launch.ok,`${missionId}: ${launch.reason||launch.message||'not ready'}`);
  const def=day4Mission(missionId);
  let {run}=createMissionRun({missionId,now:3});
  assert.equal(endingRecord(save)?.position?.flag!=null,Boolean(save.world.story.flags['catalog-crown']||
    save.world.story.flags['catalog-masters']||save.world.story.flags['catalog-ade']||save.world.story.flags['catalog-collective']));
  const choicesSeen=new Set();
  for (const beat of def.beats) {
    const options=beat.branch?.options;
    if(options){
      assert.deepEqual(act4DecisionOptions(run),options);
      for(const option of options){
        assert.ok(!choicesSeen.has(option.id),'decision IDs belong to only one beat within a single mission');
        choicesSeen.add(option.id);
      }
      const skipped=dispatchMissionEvent(run,{type:beat.event});
      assert.equal(skipped.ok,false);
      assert.equal(skipped.run,run,'a choice cancellation leaves the active beat untouched');
      const picked=choiceByObjective?.[beat.objectiveId]??options[0].id;
      const illegal=dispatchMissionEvent(run,{type:'choose',choiceId:'wrong answer'});
      assert.equal(illegal.ok,false);
      const answered=dispatchMissionEvent(run,{type:'choose',choiceId:picked});
      assert.ok(answered.ok,answered.reason);
      run=answered.run;
      save=applyDecision(save,missionId,picked,{at:4});
      assert.ok(save);
      // This is a save/normalizer round trip for the earned choice plus a
      // legacy-shape mission checkpoint. It is not a gameplay browser replay.
      if(storage)save=roundtrip(save,storage);
      run=restoreMissionRun(checkpointPayload(run),{now:5}).run;
    }else{
      assert.equal(act4DecisionOptions(run),null);
      const firstChoice=def.beats.find(candidate=>candidate.branch)?.branch.options[0].id;
      if(firstChoice)assert.equal(dispatchMissionEvent(run,{type:'choose',choiceId:firstChoice}).ok,false);
    }
    const event=dispatchMissionEvent(run,{type:beat.event,at:6});
    assert.ok(event.ok,event.reason);
    run=event.run;
  }
  assert.equal(run.status,'complete',missionId);
  const finished=applyMissionResult(save,{missionId,rewards:run.rewards});
  assert.ok(finished.ok);
  return storage?roundtrip(finished.save,storage):finished.save;
}

test('Act 4 festival answers are objective-local; a legacy answered checkpoint still advances',()=>{
  let {run}=createMissionRun({missionId:FESTIVAL});
  const beats=day4Mission(FESTIVAL).beats;
  assert.equal(beats.length,3);
  const [screen,clause,gate]=beats;
  const clauseAnswer=clause.branch.options[0].id;
  const stolen=dispatchMissionEvent(run,{type:'choose',choiceId:clauseAnswer});
  assert.equal(stolen.ok,false);
  run=dispatchMissionEvent(run,{type:'choose',choiceId:screen.branch.options[0].id}).run;
  run=dispatchMissionEvent(run,{type:screen.event}).run;
  assert.equal(dispatchMissionEvent(run,{type:clause.event}).ok,false);
  run=dispatchMissionEvent(run,{type:'choose',choiceId:clauseAnswer}).run;
  run=restoreMissionRun(checkpointPayload(run)).run;
  assert.equal(dispatchMissionEvent(run,{type:clause.event}).ok,true);
  run=dispatchMissionEvent(run,{type:clause.event}).run;
  assert.equal(dispatchMissionEvent(run,{type:gate.event}).ok,false);
});

test('Pier 12 cannot become complete without an explicit current catalog answer',()=>{
  let {run}=createMissionRun({missionId:ACT4_ENDING_MISSION_ID});
  const [arrive,tally,sign]=day4Mission(ACT4_ENDING_MISSION_ID).beats;
  assert.equal(dispatchMissionEvent(run,{type:'choose',choiceId:'catalog-masters'}).ok,false);
  run=dispatchMissionEvent(run,{type:arrive.event}).run;
  run=dispatchMissionEvent(run,{type:tally.event}).run;
  assert.equal(dispatchMissionEvent(run,{type:sign.event}).ok,false);
  const choice=dispatchMissionEvent(run,{type:'choose',choiceId:'catalog-masters'});
  assert.ok(choice.ok);
  assert.equal(dispatchMissionEvent(choice.run,{type:sign.event}).complete,true);
});

for(const [i,career] of ACT4_CAREER_CHAPTERS.entries())test(
  `one committed Act 4 campaign: ${career.careerId} room, ${i%2?'optional Flats':'Flats skipped'}, and canonical Pier 12 consequence`,()=>{
    let save=begin(career.careerId), storage=browserStorage();
    const entry=ACT4_CHAPTERS[0].missionIds[0];
    assert.equal(missionAvailable(begin(career.careerId,{signature:false}),missionById(entry)).available,false);
    assert.equal(missionAvailable(save,missionById(ACT4_CHAPTERS[1].missionIds[0])).available,false);
    for(const chapter of ACT4_CHAPTERS.slice(0,2)){
      for(const mission of chapter.missionIds)save=play(save,mission,{storage});
    }
    assert.ok(ACT4_CHAPTERS[1].missionIds.includes(HEARING));
    assert.ok(save.world.story.decisions[HEARING],'Marisol’s hearing answer is part of the same save');
    save=play(save,FESTIVAL,{storage});
    for(const key of ['screen','clause','gate'])
      assert.ok(save.world.story.decisions[`${FESTIVAL}#${key}`],`festival records its ${key} page`);
    assert.equal(missionAvailable(save,missionById(career.missionId)).available,false,'career choice alone is not career progress');
    save=awardCareerXp(save,ACT4_CAREER_XP_GATE,{at:7}); // staged already-earned day jobs, not a browser claim
    assert.equal(missionAvailable(save,missionById(FINALE)).available,false,'must first play the actual career room');
    for(const alternative of ACT4_CAREER_CHAPTERS.filter(entry=>entry!==career))
      assert.equal(missionAvailable(save,missionById(alternative.missionId)).available,false);
    save=play(save,career.missionId,{storage});
    save=play(save,FINALE,{storage});
    assert.equal(save.world.story.flags['festival-stake'],true);
    if(i%2)for(const mission of ACT4_CHAPTERS[3].missionIds)save=play(save,mission,{storage});
    const endingChoices=Object.keys(ENDING_POSITIONS);
    const ending=endingChoices[i%endingChoices.length];
    for(const mission of ACT4_CHAPTERS[4].missionIds){
      save=play(save,mission,{storage,choiceByObjective:mission===ACT4_ENDING_MISSION_ID?{'a45-pier-sentence':ending}:null});
    }
    const finished=endingRecord(save);
    assert.equal(finished.position.flag,ending);
    assert.equal(finished.career.id,career.careerId);
    assert.equal(finished.rows.some(row=>/Dre/i.test(row)),Boolean(i%2),'an unplayed Flats chain is never invented in the coda');
    const snapshot={cash:save.profile.cash,xp:save.profile.xp,rep:save.profile.reputation};
    const replaced=endingChoices[(i+1)%endingChoices.length];
    const replay=play(save,ACT4_ENDING_MISSION_ID,{storage,choiceByObjective:{'a45-pier-sentence':replaced}});
    assert.equal(endingRecord(replay).position.flag,replaced);
    assert.equal(replay.world.story.flags[ending],undefined);
    assert.equal(replay.world.story.decisions[ACT4_ENDING_MISSION_ID].paid,false);
    assert.deepEqual({cash:replay.profile.cash,xp:replay.profile.xp,rep:replay.profile.reputation},snapshot);
  });

test('native Pier 12 scene can dismiss and reopen its final choice without advancing or paying',async()=>{
  const {installDom}=await import('./fixtures/headless-dom.js');
  const {createHeadlessSession}=await import('./fixtures/world-session.js');
  const dom=installDom();
  let save=begin('artist');
  for(const chapter of ACT4_CHAPTERS.slice(0,2))
    for(const mission of chapter.missionIds)save=play(save,mission);
  save=play(save,FESTIVAL);
  save=awardCareerXp(save,ACT4_CAREER_XP_GATE);
  save=play(save,ACT4_CAREER_CHAPTERS[0].missionId);
  save=play(save,FINALE);
  for(const mission of ACT4_CHAPTERS[4].missionIds.slice(0,-1))save=play(save,mission);
  const answers=[null,null,null,'catalog-masters'];
  const h=createHeadlessSession({dom,save,answers,callbacks:{
    onMissionDecision({missionId,choiceId}){save=applyDecision(save,missionId,choiceId);return save;},
    onMissionComplete({missionId,rewards}){save=applyMissionResult(save,{missionId,rewards}).save;return save;},
  }});
  const {session,hud,prompts,dialogues}=h;
  const step=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(.05);};
  const stand=(speaker,expected)=>{
    const row=session.debugNpcs().find(npc=>npc.id===speaker);
    assert.ok(row,speaker);
    // Stage only the approach; the actual scene still gates and shows the prompt.
    session.debugTeleport(row.x,row.z+1.1,Math.PI);
    step(3);assert.match(prompts.at(-1),expected);
  };
  const act=async()=>{
    hud.touchState.interact=true;step();
    hud.touchState.interact=false;
    await new Promise(resolve=>setImmediate(resolve));step(2);
  };
  try{
    const started=session.start(ACT4_ENDING_MISSION_ID);
    assert.notEqual(started?.blocked,true);
    session.skipCinematic();
    assert.equal(session.debugScene().venue,day4Mission(ACT4_ENDING_MISSION_ID).venueId);
    step();
    stand('harlan-voss',/meet Voss/i);await act();
    stand('maya-osei',/hear what you are holding/i);await act();
    stand('harlan-voss',/say the sentence/i);await act();
    const canceledState={cash:save.profile.cash,xp:save.profile.xp,rep:save.profile.reputation};
    assert.equal(endingRecord(save),null);
    assert.ok(!save.progress.missionsCompleted.includes(ACT4_ENDING_MISSION_ID));
    assert.match(prompts.at(-1),/say the sentence/i);
    assert.ok(dialogues.at(-1).branch.options.some(option=>option.id==='catalog-masters'));
    await act();
    assert.equal(endingRecord(save)?.position.flag,'catalog-masters');
    assert.equal(save.progress.missionsCompleted.filter(id=>id===ACT4_ENDING_MISSION_ID).length,1);
    assert.ok(save.profile.cash>=canceledState.cash);
  }finally{session.destroy();dom.restore();}
});
