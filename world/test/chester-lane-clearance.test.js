import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { buildChesterTraffic } from '../src/world/game/chester-traffic.js';
import { STREETS } from '../src/world/life/neighborhood.js';
import { familyToChester } from '../src/world/life/chester-property-layout.js';

test('night buses and cars keep actual body bounds out of the deeper Stackhouse porch, yard and driveway',()=>{
 const fleet=buildChesterTraffic(new Group());
 const main=STREETS.find(row=>row.id==='main');
 const curb=main.from.z-main.width/2;
 const property={minX:-10,maxX:15,minZ:familyToChester({z:7}).z,maxZ:curb};
 let samples=0,bus=false;
 for(let i=0;i<1400;i++){
  const vehicle={x:12.2,z:curb-1.5,heading:0,speed:0,halfWidth:1,halfLength:2.2};
  fleet.update(.05,{player:{x:0,z:curb-1.5},vehicle,night:true});
  for(const body of fleet.obstacleBoxes()){
   if(body.maxX<property.minX||body.minX>property.maxX)continue;
   assert.ok(body.maxZ<=property.minZ||body.minZ>=curb-.02,`Traffic body crossed private curb: ${JSON.stringify(body)}`);
   samples++;
  }
  bus ||=fleet.snapshot().some(vehicle=>vehicle.kind==='bus'&&vehicle.x>=property.minX&&vehicle.x<=property.maxX);
 }
 assert(samples>20&&bus,'regular traffic and the 77X both passed the property');
});
