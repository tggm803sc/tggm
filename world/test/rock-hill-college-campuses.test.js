import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { ROCK_HILL_COLLEGES as colleges } from '../src/world/game/rock-hill-college-campuses.js';
import { buildSurfaceIndex,stepFoot } from '../src/world/game/foot-physics.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
const scene=buildCorridor({settings:{mobile:true,detail:'low',dynamicLights:0}});
const overlap=(a,b)=>a.minX<b.maxX&&b.minX<a.maxX&&a.minZ<b.maxZ&&b.minZ<a.maxZ;
const solids=scene.colliders.filter(x=>x.tag!=='traffic');
const added=solids.filter(x=>/^(winthrop-|york-tech-|campus-)/.test(x.tag));
const existing=solids.filter(x=>!added.includes(x));
test('the campus turnout connects near Exit 82 while leaving the ramp, fuel stop and Old Town intact',()=>{
  assert.ok(added.length>=10);
  for(const box of added)assert.ok(!existing.some(a=>overlap(a,box)),box.tag);
  assert.deepEqual(scene.map.roads.find(x=>x.label===colleges.road.label),colleges.road);
  assert.equal(scene.map.roads.filter(x=>x.label==='Rock Hill Fuel & Go').length,5);
  assert.ok(scene.map.zones.some(x=>x.label==='Fountain Park'));
  for(let i=0;i<56;i++){
    const x=-27.8-i;
    for(const dir of [-1,1]){
      const z=560+dir*1.15, result=resolveVehicleFootprint({x,z,heading:dir*Math.PI/2,speed:5},solids,{radius:1.1,halfLength:1.4});
      assert.ok(Math.hypot(x-result.x,z-result.z)<.015,JSON.stringify({x,z}));
    }
  }
});
test('both public campus lobbies are walkable from the marked crossing and connected sidewalks',()=>{
  const geo={bounds:scene.bounds,surfaces:buildSurfaceIndex(scene.grounds),colliders:solids};
  const route=[{x:-62,z:555.8},{x:-73,z:555.8},{x:-73,z:549.2},{x:-73,z:555.8},{x:-62,z:555.8},
    {x:-62,z:564.4},{x:-55,z:564.4},{x:-55,z:572.1},{x:-55,z:564.4},{x:-62,z:564.4}];
  let foot={x:-62,z:560,y:.072,grounded:true,vy:0};
  for(const p of route){
    for(let i=0;i<680;i++){
      const dx=p.x-foot.x,dz=p.z-foot.z,d=Math.hypot(dx,dz);
      if(d<.095)break;
      foot=stepFoot(foot,{dirX:dx/d,dirZ:dz/d,speed:2.45},geo,1/60);
    }
    assert.ok(Math.hypot(p.x-foot.x,p.z-foot.z)<.115,JSON.stringify({p,foot}));
    if(p.z===549.2||p.z===572.1)assert.ok(Math.abs(foot.y-.115)<.024);
  }
  assert.ok(scene.map.buildings.some(b=>b.label===colleges.york.label));
  assert.ok(scene.map.buildings.some(b=>b.label===colleges.winthrop.label));
});
