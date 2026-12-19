import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { ROCK_HILL_CROSS_POINTE as site } from '../src/world/game/rock-hill-cross-pointe.js';
import { buildSurfaceIndex,groundAt,stepFoot } from '../src/world/game/foot-physics.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { createCareerSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { activeVehicleId,garageVehicles } from '../src/world/garage.js';
import { CHESTER_FUEL_BAY,chesterFuelQuote,completeChesterRefuel,commitChesterRefuel } from '../src/world/life/chester-fuel-bay.js';
import { nearbyRoadsideFood,buyRoadsideFood,PALMETTO_GROCERIES } from '../src/world/life/roadside-food.js';

const scene=buildCorridor({settings:{mobile:true,detail:'low'}});
const {bay,parking,counter}=site;
const surfaces=buildSurfaceIndex(scene.grounds);
const own=scene.colliders.filter(c=>c.tag?.startsWith(site.id+'-'));
const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
const create=()=>skipMovingDay(createCareerSave({profile:{id:'cross-pointe-qa',name:'QA',careerId:'artist',cash:300},now:10}).save,11).save;
test('Cross Pointe is a paved branch from the turnaround, never an obstruction on it',()=>{
  assert.ok(scene.map.buildings.some(b=>b.label===site.label));
  assert.ok(scene.map.roads.some(r=>r.label==='dave-lyle local turnaround'));
  assert.ok(scene.map.buildings.some(b=>b.label==='Rock Hill Fire Museum'));
  assert.equal(scene.chesterFuelBay.id,bay.id);
  assert.ok(own.every(a=>!scene.colliders.some(b=>!own.includes(b)&&overlap(a,b))));
  for(let x=site.from.x;x>=bay.x;x-=.2){
    const q=resolveVehicleFootprint({x,z:parking.z,heading:-Math.PI/2,speed:2},scene.colliders,{radius:1.05,halfLength:2.35});
    assert.ok(Math.hypot(q.x-x,q.z-parking.z)<.01,JSON.stringify({x,q}));
    assert.ok(groundAt(surfaces,x,parking.z)?.top>.04,'pavement at '+x);
  }
});
test('a shopper can follow the protected aisle into the shop and buy stock',()=>{
  let p={x:parking.x,y:.073,z:parking.z-1.8,grounded:true,vy:0};
  for(let i=0;i<310;i++){
    p=stepFoot(p,{dirX:0,dirZ:-1,speed:2.4},{surfaces,colliders:scene.colliders,bounds:scene.bounds},1/60);
    assert.ok(!p.blocked&&p.grounded,JSON.stringify(p));
    assert.ok(groundAt(surfaces,p.x,p.z)?.top>.04,JSON.stringify(p));
  }
  assert.ok(Math.hypot(p.x-counter.x,p.z-counter.z)<.20,JSON.stringify(p));
  const near=nearbyRoadsideFood(scene.roadsideFood,{mode:'foot',position:p,hour:10});
  assert.equal(near?.menu.id,PALMETTO_GROCERIES.id);
  const old=create(),paid=buyRoadsideFood(old,PALMETTO_GROCERIES.id,near,12);
  assert.equal(paid.ok,true);
  assert.equal(paid.save.profile.cash,old.profile.cash-PALMETTO_GROCERIES.price);
  assert.equal(paid.save.world.life.chesterGroceries[PALMETTO_GROCERIES.inventoryId],1);
});
test('the corridor tank checkout accepts only this marked bay and cannot replay the quote',()=>{
  const save=create();
  const ctx={bay,sceneId:'scene-corridor',hour:10,freeRoam:true,onDriverSeat:true,
    vehicleId:activeVehicleId(save),x:bay.x,z:bay.z,heading:-Math.PI/2,speed:0,halfWidth:.99,halfLength:2.4};
  const quote=chesterFuelQuote(save,ctx);
  assert.ok(quote.ok,quote.reason);
  for(const change of [{sceneId:'scene-neighborhood'},{unsafe:true},{heading:0},{bay:CHESTER_FUEL_BAY,x:CHESTER_FUEL_BAY.x,z:CHESTER_FUEL_BAY.z},{speed:.41},{z:bay.z+.9}]){
    assert.equal(completeChesterRefuel(save,quote,{...ctx,...change}).ok,false,JSON.stringify(change));
  }
  const failed=commitChesterRefuel(save,quote,ctx,()=>({ok:false}));
  assert.strictEqual(failed.save,save);
  const paid=completeChesterRefuel(save,quote,ctx,13);
  assert.ok(paid.ok);
  assert.equal(paid.save.profile.cash,save.profile.cash-quote.cost);
  assert.equal(garageVehicles(paid.save).find(v=>v.id===ctx.vehicleId).fuel,100);
  assert.equal(completeChesterRefuel(paid.save,quote,ctx,14).ok,false);
});
