import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { moveCapsule } from '../src/world/game/foot-physics.js';

const scene=buildApartments({settings:{dynamicLights:0,detail:'low'}});
scene.root.updateMatrixWorld(true);
const bounds=(name)=>{
 const mesh=scene.root.getObjectByName(name);
 assert.ok(mesh,'missing '+name);
 const old=mesh.userData.mergedBounds;
 if(old)return old;
 const b=new Box3().setFromObject(mesh);
 assert.ok(!b.isEmpty(),name+' must have geometry');
 return {minX:b.min.x,maxX:b.max.x,minY:b.min.y,maxY:b.max.y,minZ:b.min.z,maxZ:b.max.z};
};
const close=(a,b)=>assert.ok(Math.abs(a-b)<.005,`${a} does not meet ${b}`);
const edge=name=>bounds('apartment-edge-'+name);

test('the protected west driveway retains the existing 30×10 lot and safe sign verge',()=>{
 const apron=edge('west-apron'), lot=bounds('parking');
 close(lot.maxX-lot.minX,30);close(lot.maxZ-lot.minZ,10);
 close(apron.minX,-22);close(apron.maxX,lot.minX);
 assert.ok(apron.minZ<22 && apron.maxZ>26 && apron.maxY<.05);
 const sign=scene.colliders.find(b=>b.tag==='apartment-edge-sign');
 close((sign.minX+sign.maxX)/2,-16.4);
 close((sign.minZ+sign.maxZ)/2,30.1);
 assert.ok(sign.minZ>29 && edge('lot-sign-back').minZ>28.7);
 for(const name of ['resident-crossing-stripe','bay-boundary','stall-class-0','stall-class-1']){
  assert.ok(edge(name).maxY<.065,name+' must be paint-height');
 }
});

test('a continuous flush path connects the resident crossing to the existing front threshold',()=>{
 const court=edge('courtyard-walk'), bend=edge('walk-to-porch'), porch=edge('front-walk');
 close(court.maxZ,17);close(court.minZ,bend.maxZ);
 assert.ok(porch.maxZ>bend.minZ && porch.minX<bend.maxX);
 close(porch.minZ,-2.6);assert.ok(court.maxY<.065);
 // Reuse the canonical route points and walk in both directions.
 const path=[[-6,24],[-10,22],[-10,16],[-10,10],[-12,4],[-12,-2.2],[-12,-8],[-4,-12],[-1.2,-12.1]];
 for(const points of [path,[...path].reverse()]){
  let [x,z]=points[0];
  for(const [tx,tz] of points.slice(1)){
   const q=moveCapsule({x,y:0,z},tx-x,tz-z,scene.colliders);
   assert.equal(q.blocked,false,`approach obstruction at ${tx},${tz}`);
   assert.ok(Math.hypot(q.x-tx,q.z-tz)<.02);
   x=q.x;z=q.z;
  }
 }
});

test('courtyard sign and string lights use their existing structure without adding dynamic lights',()=>{
 const back=edge('pergola-east-sign-mullion'), sign=edge('walk-leasing-sign');
 assert.ok(sign.minY>2.0 && sign.minX>back.maxX);
 assert.ok(edge('pergola-string-carrier').minY>edge('string-bulb').maxY);
 let lights=0;
 scene.root.traverse(n=>{if(n.isLight)lights++;});
 assert.equal(lights,0);
});

test('west side bike parking is an open four-loop rack within the old guard footprint',()=>{
 const rack=scene.root.getObjectByName('apartment-exterior-bike-rack');
 assert.equal(rack.isInstancedMesh,true);
 assert.equal(rack.count,4);
 const b=bounds(rack.name);
 const guard=scene.colliders.find(c=>c.minX===-17.35&&c.maxZ===21.7);
 for(const axis of ['X','Z']){
  assert.ok(b['min'+axis]>guard['min'+axis] && b['max'+axis]<guard['max'+axis]);
 }
 assert.ok(b.maxY<guard.maxY);
});
