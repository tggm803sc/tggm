import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildChesterCarmelChurch, CHESTER_CARMEL } from '../src/world/game/chester-carmel-church.js';
import { buildSurfaceIndex, stepFoot } from '../src/world/game/foot-physics.js';
import { infillOverlapsRoad } from '../src/world/geo/chester-downtown-infill.js';

const city=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
const v=buildChesterCarmelChurch();
const older=city.colliders.filter(c=>!c.tag?.startsWith('chester-carmel-'));
const overlaps=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
test('Carmel church stays off actual mapped traffic and the Walnut rail',()=>{
  for(const b of [...v.grounds,...v.colliders]){
    for(const c of older)assert.ok(!overlaps(b,c),b.tag+' conflicts with '+c.tag);
    for(const r of city.map.roads.filter(r=>r.from&&r.to&&!r.via))
      assert.ok(!infillOverlapsRoad(b,r),b.tag+' on '+r.label);
    assert.ok(b.minZ>44, 'structure on Walnut rail approach');
  }
  assert.equal(v.colliders.filter(c=>c.tag.endsWith('-tower')).length,2);
  assert.ok(v.root.children.filter(m=>m.isInstancedMesh).length<=10);
});
test('runtime foot physics reaches the history exhibit from Saluda and walks out',()=>{
  const surfaces=buildSurfaceIndex([...city.grounds,...v.grounds]);
  const colliders=[...older,...v.colliders];
  for(const oz of [-.45,0,.45]){
    const z=CHESTER_CARMEL.exhibit.z+oz;
    let foot={x:-174.9,z,y:.1,grounded:true,vy:0};
    for(let i=0;i<1100&&foot.x>CHESTER_CARMEL.exhibit.x;i++)
      foot=stepFoot(foot,{dirX:-1,dirZ:0,speed:2.2},{surfaces,colliders,bounds:city.bounds},1/60);
    assert.ok(Math.abs(foot.x-CHESTER_CARMEL.exhibit.x)<.1,'interior path blocked at '+foot.x);
    assert.ok(Math.abs(foot.y-.12)<.02,'missing interior floor');
    for(let i=0;i<1100&&foot.x<-174.9;i++)
      foot=stepFoot(foot,{dirX:1,dirZ:0,speed:2.2},{surfaces,colliders,bounds:city.bounds},1/60);
    assert.ok(foot.x>=-174.9,'exit blocked at '+foot.x);
  }
  assert.equal(v.places[0].id,CHESTER_CARMEL.id);
  assert.match(v.places[0].text,/1924/);
});
