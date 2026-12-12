import fs from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {createSkinnedBedWake} from '../src/world/game/skinned-bed-wake.js';
import {buildGeneratedClips,identityScale,PLAYER_IDENTITY} from '../src/world/game/player-identity.js';
const pos=()=>new THREE.Vector3(), quat=()=>new THREE.Quaternion();
const round=n=>Math.round(n*1000)/1000;
// Strip only textures; the exact committed geometry, skin weights, skeleton
// and authored animation buffers still pass through the production GLTFLoader.
function plainGLB(bytes){
 const n=bytes.readUInt32LE(12);const json=JSON.parse(bytes.subarray(20,20+n));
 delete json.images; delete json.textures; delete json.samplers; delete json.materials;
 for(const x of json.meshes)for(const p of x.primitives)delete p.material;
 const text=Buffer.from(JSON.stringify(json));const padded=(text.length+3)&~3;
 const bin=bytes.subarray(20+n);const out=Buffer.alloc(20+padded+bin.length,0x20);
 bytes.copy(out,0,0,20);out.writeUInt32LE(out.length,8);out.writeUInt32LE(padded,12);text.copy(out,20);bin.copy(out,20+padded);
 return out.buffer.slice(out.byteOffset,out.byteOffset+out.length);
}
for(const file of ['casual-man-mobile.glb','casual-man-rigged.glb'])test(file+' actual mattress, pelvis and shoe contacts',async(t)=>{
 const bytes=await fs.readFile(new URL('../src/world/assets/characters/identity/'+file,import.meta.url));
 const gltf=await new GLTFLoader().parseAsync(plainGLB(bytes),'');
 const figure=gltf.scene;
 figure.updateMatrixWorld(true);figure.traverse(b=>{if(b.isSkinnedMesh)b.skeleton.update();});
 figure.scale.setScalar(identityScale(figure));
 const names=new Map();
 figure.traverse(b=>{if(b.isBone)names.set(b.name.toLowerCase().replace(/^mixamorig[:_]?/,''),b);});
 const clips=new Map(gltf.animations.map(a=>[a.name,a]));
 const idle=buildGeneratedClips(figure,clips).get(PLAYER_IDENTITY.clipRoles.idle);
 if(idle){const mixer=new THREE.AnimationMixer(figure);mixer.clipAction(idle).play();mixer.update(0.12);}
 const root=new THREE.Group();root.add(figure);root.position.set(-6,.91,-4.39);root.rotation.x=-Math.PI/2;root.updateMatrixWorld(true);
 const saved=new Map();
 const align=(first,second,d)=>{
   root.updateMatrixWorld(true);
   const a=names.get(first),b=names.get(second);if(!a||!b)return;
   saved.set(a,a.quaternion.clone());
   const span=b.getWorldPosition(pos()).sub(a.getWorldPosition(pos())).normalize();
   const delta=quat().setFromUnitVectors(span,d.normalize());
   a.quaternion.copy(a.parent.getWorldQuaternion(quat()).invert().multiply(delta).multiply(a.getWorldQuaternion(quat())));
 };
 for(const [side,sign] of [['left',-1],['right',1]]){
  align(side+'upleg',side+'leg',new THREE.Vector3(sign*.025,0,1));
  align(side+'leg',side+'foot',new THREE.Vector3(0,0,1));
  align(side+'arm',side+'forearm',new THREE.Vector3(sign*.10,0,1));
  align(side+'forearm',side+'hand',new THREE.Vector3(0,0,1));
 }
 root.updateMatrixWorld(true);
 const initial=new THREE.Box3().setFromObject(figure,true);
 const mid=initial.getCenter(pos());
 root.position.x+=-6-mid.x;root.position.z+=-5.3-mid.z;root.position.y+=.79-initial.min.y;
 root.updateMatrixWorld(true);

 const wake=createSkinnedBedWake(root,figure,saved);
 assert.ok(wake,'approved skeleton has usable joints');
 const samples=[];
 for(const t of [0,.01,.03,.06,.1,.15,.2,.25,.3,.35,.4,.45,.5,.55,.6,.65,.7,.75,.8,.85,.9,.95,.98,1]){
   wake.pose(t);
   const hip=names.get('hips').getWorldPosition(pos());
   const head=names.get('head').getWorldPosition(pos());
   const knee=names.get('leftleg').getWorldPosition(pos());
   const toe=names.get('lefttoebase').getWorldPosition(pos());
   // Split the true deformed surface into bed footprint (x ±.68, z ≤−4.33)
   // and the isocontacts immediately below the pelvis or the other leg.
   let mattress=Infinity, seat=Infinity, toes=Infinity, lowest=Infinity;
   figure.traverse(m=>{
     if(!m.isSkinnedMesh)return;
     m.skeleton.update();
     const p=pos(),w=m.geometry.getAttribute('skinWeight'),idx=m.geometry.getAttribute('skinIndex');
     for(let i=0;i<m.geometry.attributes.position.count;i++){
       m.getVertexPosition(i,p).applyMatrix4(m.matrixWorld);
       lowest=Math.min(lowest,p.y);
       if(Math.abs(p.x+6)<.68 && p.z>=-6.27 && p.z<=-4.33)mattress=Math.min(mattress,p.y);
       let hipWeight=0;
       for(let j=0;j<4;j++){const c=['getX','getY','getZ','getW'][j];if(m.skeleton.bones[idx[c](i)]?.name.toLowerCase().endsWith('hips'))hipWeight+=w[c](i);}
       if(hipWeight>.45)seat=Math.min(seat,p.y);
       if(p.z>-4.33)toes=Math.min(toes,p.y);
     }
   });
   assert.ok(lowest>=-.016,`sole must not pass through the floor at ${t}: ${lowest}`);
   if(t<=.60)assert.ok(mattress>=.77,`skin in the mattress at ${t}: ${mattress}`);
   if(t>=.45&&t<=.55) {
     assert.ok(seat>=.785&&seat<=.825,`the pelvis should rest on the bedding, not float at ${t}: ${seat}`);
     assert.ok(head.y>1.5&&knee.z>-4.28,`sit up before lowering the unsupported shin at ${t}`);
   }
   if (t>=.8&&t<=.9)assert.ok(toes>=-.01&&toes<=.03,`foot plant after leaving mattress at ${t}: ${toes}`);
   if (t===0)assert.ok(Math.abs(mattress-.79)<.01&&head.z<-5.92,'back on mattress and head on pillow end');
   if ([0,.35,.5,.75,.85,1].includes(t))samples.push({t,hipY:round(hip.y),mattress:Number.isFinite(mattress)?round(mattress):null,
     pelvisSkin:round(seat),lowest:round(lowest),headZ:round(head.z),shoeZ:round(toe.z)});

 }
 const standing=root.position.clone();
 wake.pose(.33,true);
 assert.ok(root.position.distanceTo(standing)<1e-8,'Reduced Motion skips to the same standing pose');
 assert.ok(Math.abs(root.rotation.x)<1e-8,'standing is upright');
 assert.ok(root.position.distanceTo(new THREE.Vector3(-5.6,0,-3))<1e-8,'match existing handoff position');
 wake.pose(.55);
 const held=root.position.clone();
 wake.pose(.83);wake.pose(.55);
 assert.ok(root.position.distanceTo(held)<1e-8,'loop or seek does not compound any correction');
 wake.restore();
 for(const [bone,rotation] of saved)assert.ok(1-Math.abs(bone.quaternion.dot(rotation))<1e-6,'restore original bone rotations when cinematic ends');
 t.diagnostic(JSON.stringify(samples));
});
