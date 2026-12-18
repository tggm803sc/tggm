import test from 'node:test';
import assert from 'node:assert/strict';
import { planCurbTrips, rideshareFare, advanceCurbDistance } from '../src/world/game/rideshare-route.js';
import { settleCabinFare, readRide } from '../src/world/tgg-ride.js';

const road = { from:{x:0,z:0}, to:{x:80,z:0}, width:9,label:'Main Street' };
const ready = { origin:{x:20,z:-5.15},roads:[road],places:[{x:53,z:-7,label:'Diner'}],
  canStand:()=>true,canDrive:()=>true };
test('a phone trip has a driver-side lane, reachable passenger curb and safe early stops',()=>{
  const [trip]=planCurbTrips(ready);
  assert.equal(trip.label,'Diner');
  assert.deepEqual(trip.pickup.walk,ready.origin);
  assert.equal(trip.pickup.car.z,-3.05);
  assert.equal(trip.start.x,16.5);
  assert.equal(trip.dropoff.walk.x,53);
  assert.ok(trip.stops.length>0&&trip.stops.every(s=>s.walk.z===trip.pickup.walk.z));
});
test('routing refuses remote curb, blocked journey, missing pavement and unsafe walk',()=>{
  assert.deepEqual(planCurbTrips({...ready,origin:{x:20,z:42}}),[]);
  assert.deepEqual(planCurbTrips({...ready,canDrive:p=>p.x<28}),[]);
  assert.deepEqual(planCurbTrips({...ready,roads:[]}),[]);
  assert.deepEqual(planCurbTrips({...ready,canStand:()=>false}),[]);
});
test('rectangular authored downtown streets are accepted without shortcuts',()=>{
  const plan=planCurbTrips({...ready,roads:[{x:40,z:0,w:80,d:9,label:'Main Street'}]});
  assert.equal(plan[0].metres,33);
});
test('the distance integrator pauses at hazards and never moves past the curb',()=>{
  assert.equal(advanceCurbDistance(3,6,.1,10,true),3);
  assert.equal(advanceCurbDistance(5.9,6,.1,10,false),6);
  assert.equal(advanceCurbDistance(0,6,5,10,false),1);
});
test('receipt paid once, never on pickup/cancel, preserves driver board and cash cents',()=>{
  const board=[{id:'driver-fare'}];
  const save={ profile:{cash:20.75},world:{tggRide:{board,online:true,paid:50}} };
  const receipt={id:'cabin-a',phase:'dropped-off',fare:rideshareFare(33,'sedan'),toName:'Diner'};
  for(const phase of ['dispatch','waiting','aboard','cancelled']) assert.equal(settleCabinFare(save,{...receipt,phase}).ok,false);
  const p=settleCabinFare(save,receipt,7);
  assert.equal(p.save.profile.cash,15.75);
  assert.equal(save.profile.cash,20.75);
  assert.deepEqual(readRide(p.save).board,board);
  assert.equal(readRide(p.save).paid,50);
  assert.equal(settleCabinFare(p.save,receipt,8).charged,false);
  assert.equal(settleCabinFare({...save,profile:{cash:1}},receipt).ok,false);
  assert.equal(rideshareFare(33,'suv'),8);
  assert.equal(rideshareFare(33,'unknown'),null);
});
