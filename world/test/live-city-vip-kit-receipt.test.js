import assert from 'node:assert/strict';
import test from 'node:test';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { LIVE_CITY_EVENTS, createLiveCityDirector, liveCityEventLayout, settleLiveCityEvent } from '../src/world/live-city-events.js';

const sceneId='scene-neighborhood';
const event=LIVE_CITY_EVENTS.find(row=>row.id==='vip-kit');
const seed=()=>createCareerSave({profile:{id:'vip-kit-contract-qa',careerId:'producer',name:'VIP Kit QA',cash:1436,reputation:13,xp:10}}).save;

test('original VIP Kit Assist requires both verified physical actions, within its unchanged timer and scene',()=>{
  const initial=seed(),proof={id:event.id,sceneId,profileId:initial.profile.id,success:true,seconds:12,count:2};
  assert.equal(event.cash,25);assert.equal(event.rep,2);assert.equal(event.time,23);
  for(const patch of [{count:1},{count:3},{success:false},{seconds:23.01},{seconds:0},{profileId:'other-player'},{sceneId:'scene-corridor'}]){
    const rejected=settleLiveCityEvent(initial,{...proof,...patch},100);
    assert.equal(rejected.ok,false,JSON.stringify(patch));
  }
  const result=settleLiveCityEvent(initial,proof,101);
  assert.equal(result.ok,true);assert.equal(result.save.profile.cash,1461);assert.equal(result.save.profile.reputation,15);
  assert.equal(result.save.profile.xp,initial.profile.xp);assert.deepEqual(result.receipt,{id:'vip-kit',sceneId,count:2,seconds:12,cash:25,rep:2,at:101});
  assert.deepEqual(result.save.world.garage,initial.world.garage);assert.deepEqual(result.save.world.story,initial.world.story);
  const store=new Map(),storage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  assert.equal(writeSave(result.save,storage).ok,true);
  const restored=loadSave(result.save.slot,storage).save;
  assert.deepEqual(restored.world.liveCityEvents.receipts['vip-kit'],result.receipt);
  const duplicate=settleLiveCityEvent(restored,proof,102);
  assert.equal(duplicate.ok,true);assert.equal(duplicate.already,true);assert.equal(duplicate.save,restored);
  assert.equal(duplicate.save.profile.cash,1461);assert.equal(duplicate.save.profile.reputation,15);
});

test('unchanged director expires an offer and cancels collected kit without settling; next real handoff is one receipt',()=>{
  const initial=seed(),outcomes=[],notices=[];
  const director=createLiveCityDirector({onSettle:p=>{outcomes.push(p);return settleLiveCityEvent(initial,p,101);},onNotice:n=>notices.push(n)});
  const layout=liveCityEventLayout(sceneId,'vip-kit');
  const base={eligible:true,profileId:initial.profile.id,sceneId,position:layout.start,grounded:true,onFoot:true,canPlace:()=>true,earned:['park-cypher','rival-relay','camera-pop']};
  let ctx=base;
  const step=seconds=>{for(let i=0;i<Math.ceil(seconds/.25);i++)director.tick(.25,ctx);return director.view(ctx);};
  assert.equal(step(60).id,'vip-kit');assert.equal(step(28),null);assert.equal(outcomes.length,0);
  assert.equal(step(60).id,'vip-kit');assert.equal(director.act('accept',ctx),true);
  ctx={...base,position:layout.points[0]};assert.equal(director.act('interact',ctx),true);
  assert.equal(director.act('cancel',ctx),true);assert.equal(outcomes.length,0);
  ctx=base;assert.equal(step(60).id,'vip-kit');assert.equal(director.act('accept',ctx),true);
  ctx={...base,position:layout.points[0]};step(2);assert.equal(director.act('interact',ctx),true);
  ctx={...base,position:layout.points[1]};step(3);assert.equal(director.act('interact',ctx),true);
  assert.equal(outcomes.length,1);assert.equal(outcomes[0].count,2);assert.equal(outcomes[0].success,true);
});