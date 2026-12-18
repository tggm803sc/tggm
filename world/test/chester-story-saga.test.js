import test from 'node:test';
import assert from 'node:assert/strict';
import { CHESTER_SAGA, CHESTER_SAGA_OPENING, CHESTER_SAGA_SEQUEL, CHESTER_SAGA_FINALE, applyChesterSaga, chesterSagaView, sagaPoint, sagaNotesForCue } from '../src/world/chester-story-saga.js';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { CHESTER_CAREER_STAGES, chesterCareerPoint } from '../src/world/chester-career-route.js';
import { CHESTER_HOUSE_SETBACK } from '../src/world/life/chester-property-layout.js';

const seed=()=>createCareerSave({profile:{id:'chester-saga-unit',name:'Jordan',cash:120,careerId:'producer'}}).save;
const contexts=step=>{
  const sceneId=['street','family'].includes(step.site.frame)?'scene-family-home':step.site.frame;
  return {sceneId,position:sagaPoint(step.site,sceneId),onFoot:true,grounded:true,free:true};
};
const steps=CHESTER_SAGA.flatMap(row=>row.steps);
const request=(save,step)=>({id:step.id,choice:step.answer,profileId:save.profile.id});
const settle=(save,step)=>applyChesterSaga(save,request(save,step),contexts(step));

test('all twenty episodes serialize on the ordinary career path; checkout charges once and no existing loop state changes',()=>{
  let save=seed();
  save.world.chesterCareerRoute={receipts:{sample:{id:'sample'}}};
  save.world.crewHangout={contactId:'maya-osei'};
  const {progress,garage,chesterCareerRoute,crewHangout}= {...save.world,progress:save.progress};
  for(const [i,step] of steps.entries()){
    const result=settle(save,step);
    assert.equal(result.ok,true,result.reason);
    const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
    assert.equal(writeSave(result.save,storage).ok,true);
    save=loadSave(result.save.slot,storage).save;
    assert.equal(chesterSagaView(save,'scene-family-home').checkpoint,i+1);
    assert.equal(settle(save,step).ok,false,'Stale button cannot charge or replay the checkpoint');
    assert.equal(save.profile.cash,i>=1?80:120);
  }
  const view=chesterSagaView(save,'scene-family-home');
  assert.equal(view.completed,20); assert.equal(view.next,null); assert.equal(view.notes.length,27);
  assert.deepEqual(save.progress,progress);assert.deepEqual(save.world.garage,garage);
  assert.deepEqual(save.world.chesterCareerRoute,chesterCareerRoute);assert.deepEqual(save.world.crewHangout,crewHangout);
  assert.equal(sagaNotesForCue(2).length,4);
});

test('strict native site, fresh career, order, reach, grounding, free roam and charge guards',()=>{
  const save=seed(), first=steps[0], ctx=contexts(first),req=request(save,first);
  for(const wrong of [{...ctx,sceneId:'scene-district'},{...ctx,grounded:false},{...ctx,free:false},
    {...ctx,onFoot:false},{...ctx,position:{x:ctx.position.x+2,z:ctx.position.z}}]){
    assert.equal(applyChesterSaga(save,req,wrong).save,save);
  }
  assert.equal(applyChesterSaga(save,{...req,profileId:'another-save'},ctx).ok,false);
  assert.equal(settle(save,steps[1]).ok,false);
  const started=settle(save,first).save;
  const low={...started,profile:{...started.profile,cash:39}};
  assert.equal(settle(low,steps[1]).save,low);
  const atDesk=settle(started,steps[1]).save;
  assert.equal(applyChesterSaga(atDesk,{...request(atDesk,steps[2]),choice:'hat'},contexts(steps[2])).save,atDesk);
  const damaged={...atDesk,world:{...atDesk.world,chesterStorySaga:{version:1,receipts:[{id:'park-playback',choice:'finish-take',cost:0}]}}};
  assert.equal(chesterSagaView(damaged,ctx.sceneId).checkpoint,0);
});

test('Chester world frames project once and unlike interiors never accept the same proof',()=>{
  for(const step of steps.filter(step=>['street','family'].includes(step.site.frame))){
    const lot=sagaPoint(step.site,'scene-family-home'),street=sagaPoint(step.site,'scene-neighborhood');
    assert.equal(lot.x,street.x);
    assert.ok(Math.abs(lot.z-street.z-CHESTER_HOUSE_SETBACK)<1e-8);
    assert.equal(sagaPoint(step.site,'scene-district'),null);
  }
  assert.equal(sagaPoint(steps[1].site,'scene-neighborhood'),null);
  assert.equal(sagaPoint(steps[1].site,'scene-chester-second-spin').x,-2.55);
});

test('each native Chester episode marker stands on real geometry without forcing collision depenetration',async()=>{
  const {buildConnectedChester}=await import('../src/world/game/connected-chester.js');
  const {buildChesterArchitectureInterior}=await import('../src/world/game/chester-architecture-interiors.js');
  const {buildSurfaceIndex,groundAt,stepFoot}=await import('../src/world/game/foot-physics.js');
  const {installDom}=await import('./fixtures/headless-dom.js');
  const dom=installDom();
  try{for(const id of ['scene-family-home','scene-neighborhood','scene-chester-second-spin','scene-chester-studio-808-annex']){
    const scene=id.startsWith('scene-chester-')?buildChesterArchitectureInterior(id,{}):
      buildConnectedChester({settings:{mobile:true,detail:'low',dynamicLights:0},streetFrame:id==='scene-neighborhood'});
    const surfaces=buildSurfaceIndex(scene.grounds);
    for(const row of steps){
      const point=sagaPoint(row.site,id);
      if(!point)continue;
      const {x,z}=point,ground=groundAt(surfaces,x,z,{feetY:Infinity});
      assert.ok(ground?.top!=null,`${row.id} ground in ${id}`);
      const check=stepFoot({x,y:ground.top,z,grounded:true},{dirX:0,dirZ:0,speed:0},
        {surfaces,colliders:scene.colliders,floorY:0});
      assert.equal(check.depenetrated,false,`${row.id} walkable in ${id}`);
    }
  }}finally{dom.restore();}
});

test('saga square and park prompts do not shadow the existing Local Set prompts',()=>{
  for(const [saga,route] of [['square-listen','square-show'],['park-playback','court-relay'],['park-a-b','court-relay'],['saluda-invite','saluda-board'],['square-legacy','square-show'],['square-close-ledger','square-show'],['saluda-open-chair','saluda-board']]){
    const story=sagaPoint(steps.find(step=>step.id===saga).site,'scene-neighborhood');
    const original=chesterCareerPoint(CHESTER_CAREER_STAGES.find(step=>step.id===route).site,'scene-neighborhood');
    assert.ok(Math.hypot(story.x-original.x,story.z-original.z)>story.radius+original.radius);
  }
});

test('original v1 Episodes 01–06 receipts unlock Episode 07 without migrating or rewriting the opening',()=>{
  let old=seed();
  assert.equal(settle(old,steps[8]).ok,false,'Sequel remains locked');
  for(const step of CHESTER_SAGA_OPENING.flatMap(ep=>ep.steps))old=settle(old,step).save;
  const prefix=structuredClone(old.world.chesterStorySaga);
  assert.equal(prefix.version,1);
  assert.equal(chesterSagaView(old,'scene-family-home').completed,6);
  assert.equal(chesterSagaView(old,'scene-family-home').next.id,'annex-level');
  for(const step of steps.slice(prefix.receipts.length))old=settle(old,step).save;
  assert.deepEqual(old.world.chesterStorySaga.receipts.slice(0,8),prefix.receipts);
  assert.equal(old.profile.cash,80);
});

test('the Episode 14 hook reads the original v1 receipts verbatim and the finale adds no next projects, cash, or releases',()=>{
  let old=seed();
  const earlier=[...CHESTER_SAGA_OPENING,...CHESTER_SAGA_SEQUEL].flatMap(ep=>ep.steps);
  const finale=CHESTER_SAGA_FINALE.flatMap(ep=>ep.steps);
  assert.equal(settle(old,finale[0]).ok,false);
  for(const step of earlier)old=settle(old,step).save;
  const receipt=structuredClone(old.world.chesterStorySaga);
  const {profile,progress,releases}=old;
  assert.equal(receipt.version,1);
  assert.equal(chesterSagaView(old,'scene-family-home').completed,14);
  assert.equal(chesterSagaView(old,'scene-family-home').next.id,'spin-loan-card');
  for(const step of finale)old=settle(old,step).save;
  assert.deepEqual(old.world.chesterStorySaga.receipts.slice(0,receipt.receipts.length),receipt.receipts);
  assert.deepEqual(old.profile,profile);
  assert.deepEqual(old.progress,progress);
  assert.deepEqual(old.releases,releases);
  assert.equal(chesterSagaView(old,'scene-family-home').next,null);
  assert.ok(sagaNotesForCue(4).at(-1)>sagaNotesForCue(3).at(-1),'Final reference has a separate longer pause');
});
