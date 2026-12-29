import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFamilyHome,homeRoomAt,HOME_ROOMS} from '../src/world/game/family-home.js';
import {buildConnectedChester} from '../src/world/game/connected-chester.js';
import {FAMILY_SISTER_ROOM,FAMILY_SISTER_PASSAGE,FAMILY_FINISHED_FLOOR_Y,CHESTER_HOUSE_SETBACK} from '../src/world/life/chester-property-layout.js';
import {blockedByCapsule,moveCapsule} from '../src/world/game/foot-physics.js';
import { SISTER_TV } from '../src/world/game/home-detail-effects.js';
import * as THREE from 'three';
import {availableFurnitureSeat,beginFurnitureSeat,advanceFurnitureSeat,requestFurnitureStand} from '../src/world/game/furniture-seating.js';
test('sister’s separate bedroom connects through the existing north hall and has solid furniture',()=>{
 const home=buildFamilyHome({settings:{mobile:true,dynamicLights:0},includeThresholdView:false});
 assert.equal(HOME_ROOMS.length,10);
 assert.equal(homeRoomAt(-2,-8.5)?.id,FAMILY_SISTER_ROOM.id);
 const door=home.doors.find(d=>d.id==='chester-sister-bedroom');
 assert.equal(door.width,FAMILY_SISTER_PASSAGE.width);
 assert.equal(door.group.position.z,FAMILY_SISTER_PASSAGE.z);
 for(const n of ['floor-sister-bedroom','sister-bedroom-bed','sister-bedroom-wardrobe','sister-bedroom-dresser'])assert.ok(home.root.getObjectByName(n),n);
 const hall={x:-2,y:FAMILY_FINISHED_FLOOR_Y,z:-5.7};
 assert.equal(moveCapsule(hall,0,-2.8,home.colliders).blocked,false);
 assert.equal(moveCapsule({...hall,z:-8.5},0,2.8,home.colliders).blocked,false);
 assert.equal(blockedByCapsule(home.colliders,-3.7,-9.9,.03)?.tag,'sister-bed');
 assert.ok(home.weatherExclusions.some(v=>v.tag==='sister-bedroom'||v.id==='sister-bedroom'));
 const seat=home.furnitureSeats.find(s=>s.id==='home-sister-vanity');
 const player={x:seat.approachX,z:seat.approachZ,y:.03,heading:seat.heading};
 assert.equal(availableFurnitureSeat([seat],player,home.colliders)?.id,seat.id);
 const seated=advanceFurnitureSeat(beginFurnitureSeat(seat,player),1);
 assert.equal(seated.phase,'seated');assert.equal(advanceFurnitureSeat(requestFurnitureStand(seated),1),null);
 assert.ok(home.batching.after<=185,home.batching.after);
});
test('every standard finished room shares metre-scaled original relief maps without changing AO',()=>{
 const h=buildFamilyHome({settings:{dynamicLights:0},includeThresholdView:false});
 for(const room of HOME_ROOMS.filter(r=>!['garage','parents-ensuite'].includes(r.id))){
  const floor=h.root.getObjectByName('floor-'+room.id),m=floor.material;
  assert.ok(m.map&&m.normalMap&&m.roughnessMap&&m.aoMap,room.id);
  assert.ok(m.normalMap.image.data.some((v,i)=>i%4===0&&v!==128));
  assert.equal(m.normalMap.image.width,256);
  assert.equal(m.aoMap.channel,1);
 }
});
test('connected Chester retains the room and door in both world frames',()=>{
 for(const streetFrame of [false,true]){
  const c=buildConnectedChester({streetFrame,settings:{mobile:true,dynamicLights:0}});
  const dz=streetFrame?-CHESTER_HOUSE_SETBACK:0;
  assert.ok(c.home.rooms.some(r=>r.id==='sister-bedroom'));
  assert.ok(c.doors.some(d=>d.id==='chester-sister-bedroom'&&Math.abs(d.hingeZ-(-7.15+dz))<.0001));
  assert.equal(blockedByCapsule(c.colliders,-3.7,-9.9+dz,.03)?.tag,'sister-bed');
  assert.ok(!blockedByCapsule(c.colliders,-2,-8.5+dz,.03));
 }
});


test('sister TV is a real screen flush-mounted on the clear east wall without altering paths or the mobile draw count',()=>{
 const home=buildFamilyHome({settings:{mobile:true,dynamicLights:0},includeThresholdView:false});
 const tv=home.root.getObjectByName(SISTER_TV.name), living=home.root.getObjectByName('family-television-screen');
 assert.ok(tv?.isMesh&&living?.isMesh);assert.notEqual(tv.material,living.material);
 const frame=home.root.getObjectByName('sister-bedroom-tv-frame');
 const bounds=frame.userData.mergedBounds;
 assert.ok(bounds&&home.colliders.some(c=>c.tag==='wall'&&Math.abs(c.minX-bounds.maxX)<.001&&c.minZ<=bounds.minZ&&c.maxZ>=bounds.maxZ));
 assert.ok(Math.abs(tv.position.x-bounds.minX)<.01 && tv.position.z===SISTER_TV.screenZ);
 const mirror=home.root.getObjectByName('sister-bedroom-mirror-glass');
 assert.ok(mirror?.isMesh&&mirror.material.isMeshStandardMaterial&&!mirror.material.map);
 assert.equal(mirror.position.z,-8.53);assert.ok(new THREE.Box3().setFromObject(mirror).getSize(new THREE.Vector3()).y>new THREE.Box3().setFromObject(mirror).getSize(new THREE.Vector3()).z);
 let screenCount=0;home.root.traverse(n=>{if(n.name===SISTER_TV.name)screenCount++;});assert.equal(screenCount,1);
 assert.ok(Math.abs(tv.position.z-home.colliders.find(c=>c.tag==='sister-dresser').minZ-.61)<.001,'TV is centered over dresser');
 assert.ok(!availableFurnitureSeat(home.furnitureSeats,{x:SISTER_TV.x,z:SISTER_TV.z,y:.03},home.colliders));
 assert.ok(new THREE.Vector3(0,0,1).applyQuaternion(tv.quaternion).x<-.99);
 assert.ok(!blockedByCapsule(home.colliders,SISTER_TV.x,SISTER_TV.z,.03));
 assert.equal(moveCapsule({x:-2,y:.03,z:-5.7},0,-2.8,home.colliders).blocked,false);
 assert.equal(home.batching.after,185); assert.equal(home.batching.batches,66);
 assert.ok(home.batching.geometryBytes<=1125648);
 let triangles=0;home.root.traverse(node=>{if(node.isMesh)triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3;});
 assert.ok(triangles<=66574); // Original #1402 budget; the compact table offsets the 14 TV triangles.
});
