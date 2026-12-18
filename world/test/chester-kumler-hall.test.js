import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { blockedByCapsule, buildSurfaceIndex, groundAt, stepFoot } from '../src/world/game/foot-physics.js';
import { CHESTER_KUMLER_DOOR, buildChesterKumlerExterior, buildChesterKumlerInterior } from '../src/world/game/chester-kumler-hall.js';

function walk(grounds,colliders,points){
  const surfaces=buildSurfaceIndex(grounds);
  let feet={...points[0],y:groundAt(surfaces,points[0].x,points[0].z,{feetY:.12})?.top??0,vy:0,grounded:true};
  for(const p of points.slice(1)){
    for(let i=0;i<350&&Math.hypot(p.x-feet.x,p.z-feet.z)>.1;i++){
      const len=Math.hypot(p.x-feet.x,p.z-feet.z);
      feet=stepFoot(feet,{dirX:(p.x-feet.x)/len,dirZ:(p.z-feet.z)/len,speed:2.2},{surfaces,colliders},1/60);
    }
    assert.ok(Math.hypot(p.x-feet.x,p.z-feet.z)<.13,JSON.stringify({feet,p}));
    assert.ok(feet.grounded,JSON.stringify(feet));
  }
}
const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;

test('Kumler Hall sits north of SC-9 and keeps a physical walkable porch approach',()=>{
  const st=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
  const hall=buildChesterKumlerExterior();
  const grounds=[...st.grounds,...hall.grounds], colliders=[...st.colliders,...hall.colliders];
  for(const a of hall.colliders)assert.ok(!st.colliders.some(b=>!b.tag?.startsWith("kumler-")&&overlap(a,b)),a.tag);
  assert.equal(blockedByCapsule(colliders,CHESTER_KUMLER_DOOR.x,CHESTER_KUMLER_DOOR.z,.12),null);
  walk(grounds,colliders,[{x:304,z:-7.75},{x:304,z:-9.5},{x:304,z:-12.6},CHESTER_KUMLER_DOOR]);
  const bbox=new Box3().setFromObject(hall.root);assert.ok(bbox.max.y>10.1&&bbox.max.y<12.1);
  assert.match(hall.root.getObjectByName('chester-kumler-entry-sign').userData.inscription,/1916/);
  let count=0;hall.root.traverse(o=>{if(o.isMesh)count++;});assert.ok(count<=12,count);
});

test('live foot physics reaches both interpretive rooms and returns to the entry',()=>{
  const hall=buildChesterKumlerInterior();
  const {door,stories}=hall.chesterKumlerInterior;
  for(const s of [hall.spawn,door,...stories]){
    assert.equal(blockedByCapsule(hall.colliders,s.x,s.z,0),null);
  }
  const junction={x:0,z:-.50};
  walk(hall.grounds,hall.colliders,[hall.spawn,junction,{x:3.1,z:-.5},stories[0],{x:3.1,z:-.5},junction,
    {x:-3.1,z:-.5},stories[1],{x:-3.1,z:-.5},junction,hall.spawn,door]);
  let count=0;hall.root.traverse(o=>{if(o.isMesh)count++;});assert.ok(count<=17,count);
});
