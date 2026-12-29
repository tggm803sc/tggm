import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {installDom} from './fixtures/headless-dom.js';
import {loadPlayerIdentity,createPlayerIdentityFigure,PLAYER_IDENTITY,PLAYER_IDENTITY_MOBILE,resetPlayerIdentityCache} from '../src/world/game/player-identity.js';
import {boneFor,AUTHORED_GROUPS} from '../src/world/game/driving-animation.js';
import {createLoveseatFit,standOwnsFurnitureUse,measureLoveseatOccupant} from '../src/world/game/furniture-loveseat-fit.js';
import {furnitureSeatPose,beginFurnitureSeat,advanceFurnitureSeat,requestFurnitureStand} from '../src/world/game/furniture-seating.js';
import {furnitureSlots,FAMILY_BUILD_UNIT,footprint,PRO_ROOM_FORMAT} from '../src/world/life/furniture-room.js';
import {seatedFurnitureActions} from '../src/world/game/furniture-seat-context.js';
const dom=installDom(),old={self:globalThis.self,createImageBitmap:globalThis.createImageBitmap,Image:globalThis.Image};
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:4,height:4,close(){}});
globalThis.Image=class{set src(v){this.width=1;this.height=1;queueMicrotask(()=>this.onload?.());}};
after(()=>{dom.restore();for(const [k,v] of Object.entries(old))if(v===undefined)delete globalThis[k];else globalThis[k]=v;resetPlayerIdentityCache();});
const catalogId='tgg-studio-808-rear-loveseat';
test('native loveseat keeps ACT for stand; ordinary seating still permits explicit nearby talk',()=>{
 const room={unit:FAMILY_BUILD_UNIT,format:PRO_ROOM_FORMAT,items:[{id:'couch',catalogId,x:-4,z:4.76,rotation:90}]};
 const seat=furnitureSlots(room)[1],person={id:'dad',name:'Dad',x:seat.x+.5,z:seat.z,visible:true};
 assert.ok(standOwnsFurnitureUse(seat));assert.deepEqual(seatedFurnitureActions({seat,room,people:[person],permissions:{talk:true}}),[]);
 const ordinary={...seat,context:null};
 assert.deepEqual(seatedFurnitureActions({seat:ordinary,room,people:[person],permissions:{talk:true}}).map(v=>v.kind),['talk']);
 assert.equal(createLoveseatFit({seat,figure:null}),null);
});
for(const [mobile,entry] of [[false,PLAYER_IDENTITY],[true,PLAYER_IDENTITY_MOBILE]])test(entry.file+' actual skinned occupant clears base, cushion and floor at both rotated seats',async()=>{
 resetPlayerIdentityCache();
 const bytes=await readFile(new URL('../src/world/assets/characters/'+entry.file,import.meta.url));
 const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const resource=await loadPlayerIdentity({mobile,loadImpl:async()=>gltf});
 for(const rotation of [0,90,180,270]){
   const item={id:'couch',catalogId,x:-4,z:4.76,rotation},room={unit:FAMILY_BUILD_UNIT,format:PRO_ROOM_FORMAT,items:[item]};
   for(const seat of furnitureSlots(room)){
    const figure=createPlayerIdentityFigure({resource,role:'idle'}),root=figure.lod,origin={x:seat.approachX,y:.03,z:seat.approachZ,heading:seat.heading+Math.PI};
    root.position.set(origin.x,origin.y,origin.z);root.rotation.y=origin.heading;figure.mixer.update(0);root.updateMatrixWorld(true);
    const pelvis=boneFor(figure.model,AUTHORED_GROUPS.hips);
    const standingY=pelvis.getWorldPosition(new THREE.Vector3()).y-root.position.y;
    const fit=createLoveseatFit({figure,root,seat,floorY:origin.y});assert.ok(fit);
    const state=advanceFurnitureSeat(beginFurnitureSeat(seat,origin),1),pose=furnitureSeatPose(state,standingY,fit.hipClearance);
    const forward=new THREE.Vector3(Math.sin(pose.heading),0,Math.cos(pose.heading));
    figure.setRole('sit',{fade:0});figure.mixer.update(0);
    root.position.set(pose.x,origin.y,pose.z).addScaledVector(forward,fit.forwardOffset);root.rotation.y=pose.heading;root.updateMatrixWorld(true);
    root.position.y+=pose.pelvisY-pelvis.getWorldPosition(new THREE.Vector3()).y;
    let legs=fit.apply(pose);assert.equal(legs.length,2);
    for(const leg of legs)assert.ok(leg.gap<.012,`ankle contact gap ${leg.gap}`);
    const metrics=measureLoveseatOccupant(root,seat,origin.y);
    assert.ok(metrics.vertices>1000);
    assert.ok(metrics.floor>=origin.y-.012&&metrics.floor<=origin.y+.035,JSON.stringify(metrics));
    assert.equal(metrics.base,0,JSON.stringify(metrics));
    assert.equal(metrics.deep,0,JSON.stringify(metrics));
    assert.equal(metrics.armDeep,0,JSON.stringify(metrics));assert.equal(metrics.backDeep,0,JSON.stringify(metrics));
    assert.ok(metrics.contact>0,'actual trouser surface touches the .56m cushion');
    // Each repeated sample restores prior fit before the animation layer,
    // and the ordinary stand restores the original capsule location.
    fit.restore();figure.mixer.update(0);legs=fit.apply(pose);assert.ok(legs.every(l=>l.gap<.012));fit.restore();
    figure.setRole('idle',{fade:0});figure.mixer.update(0);root.position.set(origin.x,origin.y,origin.z);root.rotation.y=origin.heading;root.updateMatrixWorld(true);
    assert.deepEqual(requestFurnitureStand(state).origin,origin);assert.equal(advanceFurnitureSeat(requestFurnitureStand(state),1),null);
    assert.equal(root.position.x,origin.x);assert.equal(root.position.z,origin.z);
    figure.dispose();
   }
 }
});
