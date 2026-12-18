import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildChesterSpringsteenVillage,CHESTER_SPRINGSTEEN } from '../src/world/game/chester-springsteen-village.js';
import { buildSurfaceIndex, stepFoot } from '../src/world/game/foot-physics.js';
import { infillOverlapsRoad } from '../src/world/geo/chester-downtown-infill.js';
const city=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
const village=buildChesterSpringsteenVillage();
const colliders=city.colliders.filter(c=>!c.tag?.startsWith('chester-springsteen-'));
const overlaps=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
const reserved=[
  {minX:-246,maxX:-219,minZ:36,maxZ:53},
  {minX:-218,maxX:-174.5,minZ:43,maxZ:65},
  {minX:296,maxX:313,minZ:-35,maxZ:-7},
];
test('mill cottages remain clear of mapped Chester lanes, railroad, depot and campus',()=>{
  assert.equal(village.buildings.length,7);
  for(const b of [...village.grounds,...village.colliders]){
    assert.ok(!reserved.some(r=>overlaps(b,r)),b.tag+' overlaps later work');
    assert.ok(!colliders.some(c=>overlaps(b,c)),b.tag+' conflicts with existing building');
    assert.ok(!city.map.roads.filter(r=>r.from&&r.to&&!r.via).some(r=>infillOverlapsRoad(b,r)),b.tag+' overlaps travel lane');
    assert.ok(b.minZ>49);
  }
  assert.ok(village.root.children.filter(m=>m.isInstancedMesh).length<=18);
});
test('Saluda sidewalk, block marker and model cottage support walking both ways',()=>{
  const surfaces=buildSurfaceIndex([...city.grounds,...village.grounds]);
  const geometry={surfaces,colliders:[...colliders,...village.colliders],bounds:city.bounds};
  const c=CHESTER_SPRINGSTEEN;
  let foot={...c.sidewalk,grounded:true,vy:0};
  const route=[c.marker,{x:c.house.x,z:74.4},c.house.entry,c.house.exhibit,c.house.entry,{x:c.house.x,z:74.4}];
  for(const target of route){
    for(let step=0;step<3400;step++){
      const dx=target.x-foot.x,dz=target.z-foot.z,m=Math.hypot(dx,dz);
      if(m<.10)break;
      foot=stepFoot(foot,{dirX:dx/m,dirZ:dz/m,speed:2.4},geometry,1/60);
    }
    assert.ok(Math.hypot(foot.x-target.x,foot.z-target.z)<.11,JSON.stringify({foot,target}));
    if(target===c.house.exhibit)assert.ok(Math.abs(foot.y-.16)<.025);
  }
});
