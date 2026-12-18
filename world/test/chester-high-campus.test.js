import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { CHESTER_HIGH_CAMPUS as school } from '../src/world/game/chester-high-campus.js';
import { buildSurfaceIndex, stepFoot } from '../src/world/game/foot-physics.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';

const city=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
const collision=city.colliders;
const grounds=buildSurfaceIndex(city.grounds);
const overlap=(a,b)=>a.minX<b.maxX&&b.minX<a.maxX&&a.minZ<b.maxZ&&b.minZ<a.maxZ;
test('school and stadium have separate footprints and do not block the through road or the nearby market',()=>{
  const added=collision.filter(o=>o.tag?.startsWith('chester-high-'));
  assert.ok(added.length>10);
  for(const a of added)assert.ok(!collision.some(b=>!b.tag?.startsWith('chester-high-')&&overlap(a,b)),a.tag);
  assert.equal(city.map.roads.find(x=>x.label===school.road.label).from.z,school.road.from.z);
  assert.equal(city.map.buildings.filter(x=>x.label==='Chester High School').length,1);
  assert.ok(city.map.buildings.some(x=>x.label==='Cyclone Field · Friday Night Football'));
  for(let z=school.approach.z;z<school.road.to.z;z+=.3){
    const out=resolveVehicleFootprint({x:school.x,z,heading:0,speed:4},collision,{radius:1,halfLength:1.25});
    assert.ok(Math.hypot(out.x-school.x,out.z-z)<.02,JSON.stringify({out,z}));
  }
});
test('walk from the campus approach to the school lobby and the separate football field',()=>{
  let foot={...school.approach,y:.06,grounded:true,vy:0};
  const route=[{x:782,z:98.3},{x:781.75,z:101.65},{x:781.75,z:106.6},{x:781.75,z:99.75},
    {x:794.7,z:99.75},{x:794.7,z:116.7},school.entry,{x:784.8,z:130.3}];
  for(const p of route){
    for(let i=0;i<1100;i++){
      const dx=p.x-foot.x,dz=p.z-foot.z,d=Math.hypot(dx,dz);
      if(d<.09)break;
      foot=stepFoot(foot,{dirX:dx/d,dirZ:dz/d,speed:2.5},{surfaces:grounds,colliders:collision,bounds:city.bounds},1/60);
    }
    assert.ok(Math.hypot(p.x-foot.x,p.z-foot.z)<.11,JSON.stringify({p,foot}));
  }
  assert.equal(city.eastChesterPlaces.find(row=>row.id===school.id).action,'Read the Chester High campus board');
});
