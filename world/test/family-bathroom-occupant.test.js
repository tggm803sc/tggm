import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {installDom} from './fixtures/headless-dom.js';
import {loadPlayerIdentity,createPlayerIdentityFigure,PLAYER_IDENTITY,PLAYER_IDENTITY_MOBILE,resetPlayerIdentityCache} from '../src/world/game/player-identity.js';
import {boneFor,AUTHORED_GROUPS} from '../src/world/game/driving-animation.js';
import {createLoveseatFit} from '../src/world/game/furniture-loveseat-fit.js';
import {furnitureSeatPose,beginFurnitureSeat,advanceFurnitureSeat,requestFurnitureStand} from '../src/world/game/furniture-seating.js';
import {FAMILY_TOILETS,createPrivateWashPose} from '../src/world/game/family-bathroom-routines.js';
const dom=installDom(),old={self:globalThis.self,createImageBitmap:globalThis.createImageBitmap,Image:globalThis.Image};
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:4,height:4,close(){}});
globalThis.Image=class{set src(v){this.width=1;this.height=1;queueMicrotask(()=>this.onload?.());}};
after(()=>{dom.restore();for(const [k,v] of Object.entries(old))if(v===undefined)delete globalThis[k];else globalThis[k]=v;resetPlayerIdentityCache();});
for(const [mobile,entry] of [[false,PLAYER_IDENTITY],[true,PLAYER_IDENTITY_MOBILE]])test(entry.file+' actual clothed cast fits both private toilet seats and restores wash pose',async()=>{
 resetPlayerIdentityCache();
 const bytes=await readFile(new URL('../src/world/assets/characters/'+entry.file,import.meta.url));
 const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const resource=await loadPlayerIdentity({mobile,loadImpl:async()=>gltf});
 for(const seat of FAMILY_TOILETS){
  const figure=createPlayerIdentityFigure({resource,role:'idle'}),root=figure.lod,origin={x:seat.approachX,y:seat.approachY,z:seat.approachZ,heading:seat.heading};
  root.position.set(origin.x,origin.y,origin.z);root.rotation.y=origin.heading;figure.mixer.update(0);root.updateMatrixWorld(true);
  const pelvis=boneFor(figure.model,AUTHORED_GROUPS.hips),standingY=pelvis.getWorldPosition(new THREE.Vector3()).y-root.position.y;
  const fit=createLoveseatFit({figure,root,seat,floorY:origin.y,privateToilet:true});assert.ok(fit);
  const state=advanceFurnitureSeat(beginFurnitureSeat(seat,origin),1),pose=furnitureSeatPose(state,standingY,fit.hipClearance);
  const forward=new THREE.Vector3(Math.sin(pose.heading),0,Math.cos(pose.heading));
  figure.setRole('sit',{fade:0});figure.mixer.update(0);
  root.position.set(pose.x,origin.y,pose.z).addScaledVector(forward,fit.forwardOffset);root.rotation.y=pose.heading;root.updateMatrixWorld(true);
  root.position.y+=pose.pelvisY-pelvis.getWorldPosition(new THREE.Vector3()).y;
  const legs=fit.apply(pose);assert.equal(legs.length,2);
  assert.ok(legs.every(l=>l.gap<.012),JSON.stringify(legs));
  const p=new THREE.Vector3();let floor=Infinity,screenPen=0,contact=0,n=0,seatBodyMin=Infinity;
  root.updateMatrixWorld(true);root.traverse(mesh=>{
   if(!mesh.isSkinnedMesh)return;mesh.skeleton.update();
   for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    mesh.getVertexPosition(i,p);p.applyMatrix4(mesh.matrixWorld);n++;floor=Math.min(floor,p.y);
    if(seat.id==='home-bath-toilet'&&p.x>=-8.65&&p.x<=-7.15&&p.y>=.12&&p.z>2.03)screenPen++;
    const x=p.x-seat.x,z=p.z-seat.z,r=Math.hypot(x/(seat.id==='home-bath-toilet'?.215:.31),z/(seat.id==='home-bath-toilet'?.225:.31));
    if(r<=1.05&&r>=.70&&p.y>seat.y-.03&&p.y<seat.y+.045)contact++;
    if(r<1&&p.y>seat.y-.18&&p.y<seat.y-.04)seatBodyMin=Math.min(seatBodyMin,p.y);
   }
  });
  assert.ok(n>1000);assert.ok(floor>=origin.y-.012&&floor<=origin.y+.035,JSON.stringify({floor,origin,seat:seat.id}));assert.equal(screenPen,0,'actual clothed seated body clears privacy screen');
  assert.ok(contact>0,JSON.stringify({seat:seat.id,contact,seatBodyMin}),'trouser surface must contact ceramic seat');
  fit.restore();figure.setRole('idle',{fade:0});figure.mixer.update(0);root.position.set(origin.x,origin.y,origin.z);root.rotation.y=origin.heading;root.updateMatrixWorld(true);
  assert.deepEqual(requestFurnitureStand(state).origin,origin);assert.equal(advanceFurnitureSeat(requestFurnitureStand(state),1),null);
  const wash=createPrivateWashPose(),arm=boneFor(figure.model,AUTHORED_GROUPS.upperArm[0]),base=arm.quaternion.clone();
  assert.equal(wash.apply(root,figure.model,.3),true);assert.ok(!arm.quaternion.equals(base));
  wash.restore();assert.ok(arm.quaternion.equals(base));assert.equal(wash.snapshot().active,false);
  figure.dispose();
 }
});
