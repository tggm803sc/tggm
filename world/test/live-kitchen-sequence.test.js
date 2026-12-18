import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4 } from 'three';
import {
 CHESTER_COOKING_STATIONS as stations, COOKING_PHASES, cookingChairSlide,
 cancelKitchenSequence, fixtureWorldPoint, kitchenSequenceView, planKitchenWalk,
 startKitchenSequence, tickKitchenSequence,
} from '../src/world/game/live-kitchen-sequence.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { availableFurnitureSeat, HOME_DINING_SEATS } from '../src/world/game/furniture-seating.js';
import { chesterCookStatus, finishChesterCooking } from '../src/world/life/home-cooking.js';

test('full sequence waits for real arrivals, seating and eating; phases run in order',()=>{
 let state=startKitchenSequence();
 for(let i=0;i<160;i++)state=tickKitchenSequence(state,.25);
 assert.equal(state.phase,'to-fridge');
 for(const phase of COOKING_PHASES.slice(0,-1)){
  assert.equal(state.phase,phase);
  if(phase.startsWith('to-')){
   state=tickKitchenSequence(state,.25);
   assert.equal(state.phase,phase);
   state=tickKitchenSequence(state,.25,{arrived:true});
  }else if(phase==='sit'){
   state=tickKitchenSequence(state,.25,{eaten:true});
   assert.equal(state.phase,phase);
   state=tickKitchenSequence(state,.25,{seated:true});
  }else if(phase==='eat'){
   for(let i=0;i<24;i++)state=tickKitchenSequence(state,.25);
   assert.equal(state.phase,'eat');
   state=tickKitchenSequence(state,.25,{eaten:true});
  }else for(let i=0;state.phase===phase&&i<50;i++)state=tickKitchenSequence(state,.25);
 }
 assert.deepEqual(state.history,COOKING_PHASES);
 assert.equal(kitchenSequenceView(state).complete,true);
 assert.equal(kitchenSequenceView(state).active,false);
});

test('fast and cancelled takes never skip travel, attach a receipt or restart',()=>{
 let state=startKitchenSequence({fast:true,recipe:'unknown'});
 assert.equal(state.recipe,'eggs');
 assert.equal(tickKitchenSequence(state,100).phase,'to-fridge');
 state=tickKitchenSequence(state,.1,{arrived:true});
 assert.equal(tickKitchenSequence(state,.1).phase,'fridge-reach');
 state=cancelKitchenSequence(state,'Moved away');
 assert.equal(kitchenSequenceView(state).reason,'Moved away');
 assert.equal(tickKitchenSequence(state,100,{arrived:true,eaten:true}),state);
});

test('Chester floor routes pass actual kitchen/table colliders in both save frames',()=>{
 const home=buildFamilyHome({settings:{mobile:true},includeThresholdView:false});
 for(const offset of [0,-17]){
  const shifted=home.colliders.map(c=>({...c,minZ:c.minZ+offset,maxZ:c.maxZ+offset}));
  const area=stations.routes.map(p=>fixtureWorldPoint(p,offset));
  const fridge=fixtureWorldPoint(stations.fridge,offset), counter=fixtureWorldPoint(stations.counter,offset);
  const stove=fixtureWorldPoint(stations.stove,offset), sink=fixtureWorldPoint(stations.sink,offset);
  const raw=HOME_DINING_SEATS.at(-1);
  const seat={...raw,z:raw.z+offset,approachZ:raw.approachZ+offset};
  const table={x:seat.approachX,z:seat.approachZ,y:0};
  assert.ok(planKitchenWalk(fridge,counter,area,shifted).length>1,'route skirts the solid table');
  assert.ok(planKitchenWalk(counter,stove,area,shifted).length>=1);
  assert.ok(planKitchenWalk(stove,table,area,shifted).length>=1);
  assert.ok(availableFurnitureSeat([seat],table,shifted));
  assert.ok(planKitchenWalk(table,sink,area,shifted).length>=1);
  assert.equal(planKitchenWalk(table,sink,area,[...shifted,{minX:5,maxX:9,minZ:5.5+offset,maxZ:6+offset}]),null);
 }
});

test('only a completed cleanup grants a once-a-day in-game hunger effect, not cash, XP or opening changes',()=>{
 const base={profile:{cash:800,xp:14},world:{entry:{stage:'city',movingDay:{done:[]}},life:{activities:{stats:{hunger:22}}}}};
 const aborted=finishChesterCooking(base,{day:1,recipe:'eggs',cleaned:false});
 assert.equal(aborted.ok,false);assert.equal(aborted.save,base);
 const result=finishChesterCooking(base,{day:1,recipe:'eggs',cleaned:true,at:18});
 assert.equal(result.ok,true);assert.equal(result.save.world.life.activities.stats.hunger,50);
 assert.deepEqual(result.save.profile,base.profile);assert.deepEqual(result.save.world.entry,base.world.entry);
 assert.equal(result.save.world.life.homeCooking['chester-family-home'].day,1);
 assert.equal(finishChesterCooking(result.save,{day:1,recipe:'bacon',cleaned:true}).ok,false);
 assert.equal(chesterCookStatus({ ...base,world:{...base.world,entry:{stage:'family-home'}} },{day:2}).ok,false);
 assert.equal(chesterCookStatus(result.save,{day:2}).ok,true);
});

test('Mobile Low can pull a real Chester chair without adding one draw per seat',()=>{
 const home=buildFamilyHome({settings:{mobile:true,detail:'low',quality:'low',dynamicLights:0}});
 const chairs=home.root.getObjectByName('chester-dining-chair-instances');
 const seat=home.root.getObjectByName(HOME_DINING_SEATS[0].id);
 assert.ok(chairs?.isInstancedMesh&&chairs.count===3&&seat.userData.mealMovable);
 const before=new Matrix4(), after=new Matrix4();
 chairs.getMatrixAt(0,before);
 seat.position.z-=cookingChairSlide(.5);
 chairs.onBeforeRender(); chairs.getMatrixAt(0,after);
 assert.ok(Math.abs((before.elements[14]-after.elements[14])-.18)<1e-5);
 assert.ok(home.batching.after<=185);
 assert.equal(cookingChairSlide(0),0);
 assert.ok(cookingChairSlide(1)<.00001);
});
