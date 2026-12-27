import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {createHash} from 'node:crypto';
import {buildChesterBypass as before} from '../src/world/game/chester-bypass-baseline.qa.js';
import {buildChesterBypass as candidate} from '../src/world/game/chester-bypass.js';
const plaqueName='chester-kicks-original-sneaker-plaque';
const hash=a=>a?createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex'):null;
function signature(root){
 const nodes=[];root.traverse(n=>{
  if(n.name===plaqueName)return;
  const g=n.geometry,m=n.material;
  nodes.push({name:n.name,type:n.type,position:n.position.toArray(),rotation:n.rotation.toArray(),scale:n.scale.toArray(),count:n.count,
    geometry:g?{type:g.type,position:hash(g.attributes.position.array),normal:hash(g.attributes.normal?.array),index:hash(g.index?.array),uv:hash(g.attributes.uv?.array),color:hash(g.attributes.color?.array)}:null,
    material:m?{type:m.type,color:m.color?.getHexString(),map:m.map?.name??null,roughness:m.roughness}:null});
 });return nodes;
}
for(const mobile of [true,false])test('one mounted original plaque only; unchanged original architecture, actual service and routes '+mobile,()=>{
 // Use the established chester-bypass.test.js road-material fixture in both builds.
 const a=before(new THREE.MeshStandardMaterial(),{mobile}),b=candidate(new THREE.MeshStandardMaterial(),{mobile});
 for(const field of ['grounds','colliders','roads','buildings','landmarks','roadsideFood'])assert.deepEqual(b[field],a[field],field);
 assert.deepEqual(b.snapshot(),a.snapshot());assert.deepEqual(b.obstacleBoxes(),a.obstacleBoxes());
 assert.deepEqual(signature(b.root),signature(a.root),'all original rendered geometry and transforms exact');
 const plaques=[];b.root.traverse(n=>{if(n.name===plaqueName)plaques.push(n);});
 assert.equal(plaques.length,1);const plaque=plaques[0];assert.ok(plaque.isMesh);
 assert.ok(plaque.material.vertexColors);assert.equal(plaque.material.map,null);
 assert.deepEqual(plaque.position.toArray(),[821.2,1.72,21.5]);
 assert.equal(plaque.geometry.attributes.position.count/3,100);assert.equal(plaque.geometry.groups.length,0);
 assert.equal(plaque.geometry.attributes.color.count,plaque.geometry.attributes.position.count);
 const unique=new Set();const c=plaque.geometry.attributes.color;
 for(let i=0;i<c.count;i++)unique.add([c.getX(i),c.getY(i),c.getZ(i)].join(':'));
 assert.equal(unique.size,3,'original upper, sole and lace colors');
 const box=new THREE.Box3().setFromObject(plaque);
 assert.ok(Math.abs(box.min.z-21.50)<1e-6,'plaque rear actually touches original wall');
 assert.ok(box.max.z<=21.571&&box.max.x<823-.66-.42&&box.min.x>820.15,'door opening and approach unchanged');
 const doorstep=b.landmarks.find(l=>l.id==='chester-kicks').entrance;assert.deepEqual(doorstep,{x:823,z:22.65,radius:1.28});
 const route=[[803,27.5],[803,28.2],[813,28.2],[823,28.2],[823,22.65],[823,28.2],[813,28.2],[803,28.2],[803,27.5]];
 for(let i=1;i<route.length;i++)for(let j=0;j<=50;j++){
  const f=j/50,x=route[i-1][0]+(route[i][0]-route[i-1][0])*f,z=route[i-1][1]+(route[i][1]-route[i-1][1])*f;
  assert.ok(x+.42<box.min.x||x-.42>box.max.x||z+.42<box.min.z||z-.42>box.max.z,'existing normal service route capsule clears plaque');
 }
 const meshCount=root=>{let n=0;root.traverse(x=>{if(x.isMesh)n++;});return n;};
 assert.equal(meshCount(b.root),meshCount(a.root)+1);
});
