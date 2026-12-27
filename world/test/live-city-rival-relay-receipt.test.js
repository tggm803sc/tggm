import assert from 'node:assert/strict';
import test from 'node:test';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { LIVE_CITY_EVENTS, createLiveCityDirector, liveCityEventLayout, settleLiveCityEvent } from '../src/world/live-city-events.js';

const sceneId='scene-neighborhood';
const event=LIVE_CITY_EVENTS.find(row=>row.id==='rival-relay');
const priorVIP=Object.freeze({id:'vip-kit',sceneId,count:2,seconds:10.99,cash:25,rep:2,at:1798355458850});
function seed(){
  const save=createCareerSave({profile:{id:'rival-relay-contract-qa',careerId:'producer',name:'Rival Relay QA',cash:1461,reputation:15,xp:10}}).save;
  return {...save,world:{...save.world,liveCityEvents:{receipts:{'vip-kit':priorVIP}}}};
}

test('original Rival Footwork receipt requires three verified crossings within unchanged timer; retains existing VIP and settles only once',()=>{
  const initial=seed(),proof={id:event.id,sceneId,profileId:initial.profile.id,success:true,seconds:14.8,count:3};
  assert.equal(event.cash,26);assert.equal(event.rep,3);assert.equal(event.time,19);
  for(const patch of [{count:2},{count:4},{success:false},{seconds:19.01},{seconds:0},{profileId:'other-player'},{sceneId:'scene-corridor'}]){
    const rejected=settleLiveCityEvent(initial,{...proof,...patch},100);
    assert.equal(rejected.ok,false,JSON.stringify(patch));
  }
  const result=settleLiveCityEvent(initial,proof,101);
  assert.equal(result.ok,true);assert.equal(result.save.profile.cash,1487);assert.equal(result.save.profile.reputation,18);
  assert.equal(result.save.profile.xp,initial.profile.xp);assert.deepEqual(result.receipt,{id:'rival-relay',sceneId,count:3,seconds:14.8,cash:26,rep:3,at:101});
  assert.deepEqual(result.save.world.liveCityEvents.receipts['vip-kit'],priorVIP);
  assert.deepEqual(result.save.world.garage,initial.world.garage);assert.deepEqual(result.save.world.story,initial.world.story);
  const store=new Map(),storage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  assert.equal(writeSave(result.save,storage).ok,true);
  const restored=loadSave(result.save.slot,storage).save;
  assert.deepEqual(restored.world.liveCityEvents.receipts,result.save.world.liveCityEvents.receipts);
  const duplicate=settleLiveCityEvent(restored,proof,102);
  assert.equal(duplicate.ok,true);assert.equal(duplicate.already,true);assert.equal(duplicate.save,restored);
  assert.equal(duplicate.save.profile.cash,1487);assert.equal(duplicate.save.profile.reputation,18);
});

test('unchanged director does not count a wrong or stationary checkpoint, cancels without settlement, and completes only ordered moving crossings',()=>{
  const initial=seed(),outcomes=[];
  const director=createLiveCityDirector({onSettle:p=>{outcomes.push(p);return settleLiveCityEvent(initial,p,101);}});
  const layout=liveCityEventLayout(sceneId,'rival-relay');
  const base={eligible:true,profileId:initial.profile.id,sceneId,position:layout.start,grounded:true,onFoot:true,walked:true,canPlace:()=>true,earned:['park-cypher','camera-pop','vip-kit']};
  let ctx=base;
  const step=seconds=>{for(let i=0;i<Math.ceil(seconds/.25);i++)director.tick(.25,ctx);return director.view(ctx);};
  assert.equal(step(60).id,'rival-relay');assert.equal(director.act('accept',ctx),true);
  ctx={...base,position:layout.points[1]};assert.equal(step(1).progress,0);
  ctx={...base,position:layout.points[0],walked:false};assert.equal(step(1).progress,0);
  assert.equal(director.act('cancel',ctx),true);assert.equal(outcomes.length,0);
  ctx=base;assert.equal(step(60).id,'rival-relay');assert.equal(director.act('accept',ctx),true);
  ctx={...base,position:layout.points[0]};assert.equal(step(3).progress,1);
  ctx={...base,position:layout.points[2]};assert.equal(step(1).progress,1);
  ctx={...base,position:layout.points[1]};assert.equal(step(4).progress,2);
  ctx={...base,position:layout.points[2]};assert.equal(step(4),null);
  assert.equal(outcomes.length,1);assert.equal(outcomes[0].count,3);assert.equal(outcomes[0].success,true);
});