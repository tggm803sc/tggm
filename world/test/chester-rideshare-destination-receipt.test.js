import assert from 'node:assert/strict';
import test from 'node:test';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { planCurbTrips, rideshareFare } from '../src/world/game/rideshare-route.js';
import { readRide, settleCabinFare } from '../src/world/tgg-ride.js';

const priorEvents=Object.freeze({
  'vip-kit':{id:'vip-kit',sceneId:'scene-neighborhood',count:2,seconds:10.99,cash:25,rep:2,at:1798355458850},
  'rival-relay':{id:'rival-relay',sceneId:'scene-neighborhood',count:3,seconds:11.94,cash:26,rep:3,at:1798356731514},
});
test('existing local curb planner quotes a full named Hardware stop and original five-credit sedan fare',()=>{
  // This is an isolated planner contract only; actual ground/traffic are checked in the hosted controller test.
  const [trip]=planCurbTrips({origin:{x:-27.03,z:17.46},roads:[{from:{x:-170,z:12},to:{x:170,z:12},width:9,label:'Main Street'}],
    places:[{x:-42,z:17.8,label:'Eastside Hardware'}],canStand:()=>true,canDrive:()=>true});
  assert.equal(trip.label,'Eastside Hardware');assert.equal(trip.metres,15);assert.equal(rideshareFare(trip.metres,'sedan'),5);
  assert.ok(Math.hypot(trip.pickup.walk.x+27.03,trip.pickup.walk.z-17.15)<1e-8);
  assert.ok(Math.hypot(trip.dropoff.walk.x+42,trip.dropoff.walk.z-17.15)<1e-8);
});
test('only original completed drop-off debits a fictional fare once; previous earned event receipts survive',()=>{
  const raw=createCareerSave({profile:{id:'chester-ride-destination-contract-qa',name:'Ride Destination QA',careerId:'producer',cash:1487,reputation:18,xp:10}}).save;
  const initial={...raw,world:{...raw.world,liveCityEvents:{receipts:priorEvents}}};
  const proof={id:'cabin-destination-contract-qa',phase:'dropped-off',fromId:'curb:scene-neighborhood',toId:'dropoff:scene-neighborhood',
    fromName:'Pickup curb',toName:'Eastside Hardware',classId:'sedan',className:'TGG Ride Sedan',metres:15,minutes:.1,fare:5,day:2};
  for(const phase of ['dispatch','waiting','boarding','aboard','alighting','cancelled']){
    const result=settleCabinFare(initial,{...proof,phase},100);assert.equal(result.ok,false,phase);
  }
  assert.equal(readRide(initial).history.length,0);
  const result=settleCabinFare(initial,proof,101);
  assert.equal(result.ok,true);assert.equal(result.charged,true);
  assert.deepEqual(result.save.profile,{...initial.profile,cash:1482});
  assert.deepEqual(result.save.progress,initial.progress);assert.deepEqual(result.save.world.garage,initial.world.garage);
  assert.deepEqual(result.save.world.story,initial.world.story);assert.deepEqual(result.save.world.liveCityEvents,initial.world.liveCityEvents);
  const store=new Map(),storage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  assert.equal(writeSave(result.save,storage).ok,true);
  const restored=loadSave(result.save.slot,storage).save;
  assert.equal(readRide(restored).passenger.toName,'Eastside Hardware');assert.deepEqual(readRide(restored).passenger,result.trip);
  assert.equal(readRide(restored).history.filter(row=>row.id===proof.id).length,1);
  const duplicate=settleCabinFare(restored,proof,102);assert.equal(duplicate.ok,true);assert.equal(duplicate.charged,false);assert.equal(duplicate.save,restored);
  assert.equal(duplicate.save.profile.cash,1482);assert.equal(duplicate.save.profile.reputation,18);
});