import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {createHash} from 'node:crypto';
import {buildChesterBypass as before} from '../src/world/game/chester-bypass-baseline.qa.js';
import {buildChesterBypass as candidate} from '../src/world/game/chester-bypass.js';
const poleName='chester-barbershop-original-pole';
const hash=a=>a?createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex'):null;
function signature(root){
 const nodes=[];root.traverse(n=>{
  if(n.name===poleName)return;
  const g=n.geometry,m=n.material;
  nodes.push({name:n.name,type:n.type,position:n.position.toArray(),rotation:n.rotation.toArray(),scale:n.scale.toArray(),count:n.count,
    geometry:g?{type:g.type,position:hash(g.attributes.position.array),normal:hash(g.attributes.normal?.array),index:hash(g.index?.array),uv:hash(g.attributes.uv?.array),color:hash(g.attributes.color?.array)}:null,
    material:m?{type:m.type,color:m.color?.getHexString(),map:m.map?.name??null,roughness:m.roughness}:null});
 });return nodes;
}
for(const mobile of [true,false])test('one mounted original pole only; unchanged original architecture, actual service and routes '+mobile,()=>{
 // Use the established chester-bypass.test.js road-material fixture in both builds.
 const a=before(new THREE.MeshStandardMaterial(),{mobile}),b=candidate(new THREE.MeshStandardMaterial(),{mobile});
 for(const field of ['grounds','colliders','roads','buildings','landmarks','roadsideFood'])assert.deepEqual(b[field],a[field],field);
 assert.deepEqual(b.snapshot(),a.snapshot());assert.deepEqual(b.obstacleBoxes(),a.obstacleBoxes());
 assert.deepEqual(signature(b.root),signature(a.root),'all original rendered geometry and transforms exact');
 const poles=[];b.root.traverse(n=>{if(n.name===poleName)poles.push(n);});
 assert.equal(poles.length,1);const pole=poles[0];assert.ok(pole.isMesh);
 assert.ok(pole.material.vertexColors);assert.equal(pole.material.map,null);
 assert.deepEqual(pole.position.toArray(),[801.25,1.8,21.68]);
 assert.equal(pole.geometry.attributes.position.count/3,288);assert.equal(pole.geometry.groups.length,0);
 assert.equal(pole.geometry.attributes.color.count,pole.geometry.attributes.position.count);
 const unique=new Set();const c=pole.geometry.attributes.color;
 for(let i=0;i<c.count;i++)unique.add([c.getX(i),c.getY(i),c.getZ(i)].join(':'));
 assert.equal(unique.size,4,'original three stripe colors and existing dark trim cap');
 const box=new THREE.Box3().setFromObject(pole);
 assert.ok(Math.abs(box.min.z-21.50)<1e-6,'mounted bracket actually touches original wall');
 assert.ok(box.max.z<=21.821&&box.max.x<803-.66-.42,'door opening and approach unchanged');
 const doorstep=b.landmarks.find(l=>l.id==='chester-barbershop').entrance;assert.deepEqual(doorstep,{x:803,z:22.65,radius:1.28});
 const route=[[803,27.5],[805.2,24],[803,22.65],[803,27.5]];
 for(let i=1;i<route.length;i++)for(let j=0;j<=50;j++){
  const f=j/50,x=route[i-1][0]+(route[i][0]-route[i-1][0])*f,z=route[i-1][1]+(route[i][1]-route[i-1][1])*f;
  assert.ok(x+.42<box.min.x||x-.42>box.max.x||z+.42<box.min.z||z-.42>box.max.z,'existing normal service route capsule clears pole');
 }
 const meshCount=root=>{let n=0;root.traverse(x=>{if(x.isMesh)n++;});return n;};
 assert.equal(meshCount(b.root),meshCount(a.root)+1);
});
