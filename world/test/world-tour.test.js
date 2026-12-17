
import {test} from 'node:test';
import assert from 'node:assert/strict';
import { applyWorldTour, readWorldTour, worldTourView, TOUR_HUBS, TOUR_SPOTS, CLT_SCENE,
  HUB_SCENE, TOUR_TILES_DEFAULT } from '../src/world/world-tour.js';
import { readWorldPosition } from '../src/world/world-position.js';

const home={version:1,sceneId:'scene-family-home',mode:'foot',
  player:{x:-3,y:0,z:5,heading:2},vehicle:{id:'family-sedan',x:12,z:10,heading:0},seatId:null};
const career = (id='Jordan')=>({profile:{id,cash:600},progress:{xp:8},world:{position:home,entry:{mode:'life'},garage:{activeVehicleId:'family-sedan'}}});
const actor=(scene,player)=>({scene,player,position:home,mode:'foot'});
const reserve=(save,hub='tokyo',flight='commercial')=>applyWorldTour(save,'book',{ hub,flight },actor(home.sceneId,home.player));
function step(save,stage,scene,key){
 const r=applyWorldTour(save,'interact',{},actor(scene,TOUR_SPOTS[key]));
 assert.equal(r.ok,true,stage); assert.equal(r.save.world.tour.stage,stage);
 return r;
}

test('both travel classes keep a per-career offline itinerary through CLT, venue and pickup',()=>{
  for(const flight of ['commercial','charter']) {
   const start=career(), other=career('Guest');
   let result=reserve(start,'tokyo',flight);
   assert.equal(result.ok,true);
   assert.equal(result.save.world.tour.flight,flight);
   assert.equal(applyWorldTour(result.save,'book',{hub:'miami',flight},actor(home.sceneId,home.player)).ok,false);
   result=applyWorldTour(result.save,'ride-clt',{},actor(home.sceneId,home.player));
   assert.equal(result.position.sceneId,CLT_SCENE);
   assert.deepEqual(readWorldPosition({...result.save,world:{...result.save.world,position:result.position}}),result.position);
   result=step(result.save,'clt-check-in',CLT_SCENE,'cltDoors');
   result=step(result.save,'clt-gate',CLT_SCENE,'checkIn');
   const correct=flight==='commercial'?'commercialGate':'charterGate';
   const wrong=flight==='commercial'?'charterGate':'commercialGate';
   assert.equal(applyWorldTour(result.save,'interact',{},actor(CLT_SCENE,TOUR_SPOTS[wrong])).ok,false);
   result=step(result.save,'hub-curb',CLT_SCENE,correct);
   assert.equal(result.position.sceneId,HUB_SCENE);
   result=step(result.save,'hub-venue',HUB_SCENE,'venue');
   assert.equal(applyWorldTour(result.save,'schedule',{slot:'00:00'},actor(HUB_SCENE,TOUR_SPOTS.venue)).ok,false);
   result=applyWorldTour(result.save,'schedule',{slot:'evening'},actor(HUB_SCENE,TOUR_SPOTS.venue));
   assert.equal(result.save.world.tour.stage,'hub-scheduled');
   const loaded=JSON.parse(JSON.stringify(result.save));
   assert.equal(worldTourView(loaded,actor(HUB_SCENE,TOUR_SPOTS.venue)).soundcheck.label,'7:00 PM local');
   result=step(loaded,'hub-checked',HUB_SCENE,'stage');
   result=step(result.save,'clt-arrivals',HUB_SCENE,'hubGate');
   assert.equal(result.position.sceneId,CLT_SCENE);
   result=step(result.save,'clt-pickup',CLT_SCENE,'arrivals');
   result=step(result.save,'complete',CLT_SCENE,'pickup');
   assert.deepEqual(result.position,home);
   assert.equal(result.save.world.tour.completedCount,1);
   assert.equal(applyWorldTour(result.save,'interact',{},actor(CLT_SCENE,TOUR_SPOTS.pickup)).ok,false);
   assert.deepEqual(result.save.profile,start.profile);
   assert.deepEqual(result.save.progress,start.progress);
   assert.deepEqual(result.save.world.garage,start.world.garage);
   assert.deepEqual(result.save.world.entry,start.world.entry);
   assert.deepEqual(other,career('Guest'));
   assert.equal(readWorldTour(start),null);
  }
});

test('all eight authored hubs valid; terminal actions fail closed in the wrong places',()=>{
 assert.equal(TOUR_HUBS.length,8);
 assert.equal(new Set(TOUR_HUBS.map(h=>h.code)).size,8);
 assert.equal(new Set(TOUR_HUBS.map(h=>h.venue)).size,8);
 assert.equal(TOUR_TILES_DEFAULT,false);
 for (const hub of TOUR_HUBS) assert.equal(reserve(career(),hub.id).ok,true);
 assert.equal(reserve(career(),'constructor').ok,false);
 assert.equal(reserve(career(),'paris','teleport').ok,false);
 const result=reserve(career());
 assert.equal(applyWorldTour(result.save,'interact',{},actor(HUB_SCENE,TOUR_SPOTS.hubGate)).ok,false);
 assert.equal(applyWorldTour(result.save,'ride-clt',{}, {...actor(home.sceneId,home.player),busy:true}).ok,false);
 assert.equal(applyWorldTour(result.save,'ride-clt',{}, {...actor(home.sceneId,home.player),mode:'vehicle'}).ok,false);
 assert.equal(readWorldTour({world:{tour:{...result.save.world.tour,home:{...home,sceneId:'scene-injected'}}}}),null);
});

test('a tour can recover its exact stop without advancing that stop',()=>{
 const a=reserve(career()).save;
 const b=applyWorldTour(a,'ride-clt',{},actor(home.sceneId,home.player)).save;
 const c=applyWorldTour(b,'resume',{},actor(home.sceneId,home.player));
 assert.equal(c.ok,true); assert.deepEqual(c.save,b); assert.equal(c.position.sceneId,CLT_SCENE);
 assert.equal(applyWorldTour(b,'resume',{},actor(CLT_SCENE,TOUR_SPOTS.cltCurb)).ok,false);
});
