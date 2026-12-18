import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildStudioCharacter} from '../src/world/game/character-2026.js';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {buildApartments} from '../src/world/game/apartment-scene.js';
import {refreshApartmentFurniture} from '../src/world/game/apartment-furniture.js';
import {FAMILY_BUILD_UNIT,emptyRoom,changeRoom} from '../src/world/life/furniture-room.js';
import {blockedByCapsule} from '../src/world/game/foot-physics.js';
import {createIndoorSeatingController,resolveIndoorSeatRoute} from '../src/world/game/indoor-npc-seating.js';

function cast(scene,{authored}={}){
 const root=new THREE.Group();
 return scene.npcs.map(data=>{
  let mesh=buildStudioCharacter({},{scale:.98,detail:'mobile'}),visual=null;
  if(data.id===authored){
   mesh=new THREE.Group();
   const bone=(id,parent,x,y,z)=>{const b=new THREE.Bone();b.name=id;b.position.set(x,y,z);parent.add(b);return b;};
   const hips=bone('Hips',mesh,0,.93,0);
   for(const [side,sign] of [['Left',-1],['Right',1]]){
    const h=bone(side+'UpLeg',hips,sign*.12,0,0),l=bone(side+'Leg',h,0,-.44,0);
    bone(side+'Foot',l,0,-.42,0);
   }
   visual={status:'authored',talking:false,update(_dt,talking){this.talking=talking;return true;}};
  }
  root.add(mesh);mesh.position.set(data.position.x,0,data.position.z);mesh.rotation.y=data.heading||0;
  return {data,mesh,baseY:0,visual};
 });
}
const run=(controller,sceneId,scene,npcs,seconds,opts,each=()=>{})=>{
 const delta=1/30;
 for(let f=0;f<seconds/delta;f++){
  controller.step(sceneId,scene,npcs,delta,{enabled:true,...opts});
  for(const npc of npcs)controller.present(npc,delta,f*delta,npc.data.id===opts?.talkingId);
  each(controller,npcs);
 }
};
test('wake-up and story lock preserve original anchors, then Mom sits and talks on the actual dining chair',()=>{
 const scene=buildFamilyHome({settings:{mobile:true}}),npcs=cast(scene,{authored:'denise-stackhouse'});
 const c=createIndoorSeatingController(),mom=npcs.find(n=>n.data.id==='denise-stackhouse');
 run(c,'scene-family-home',scene,npcs,8,{enabled:false});
 assert.deepEqual(c.snapshot(),[]);
 assert.equal(mom.mesh.position.x,mom.data.position.x);
 assert.equal(mom.mesh.position.z,mom.data.position.z);
 run(c,'scene-family-home',scene,npcs,10,{});
 const momSeat=c.snapshot().find(s=>s.id==='denise-stackhouse');
 assert.match(momSeat.seat,/^home-dining-/);assert.equal(momSeat.state,'seated');
 const chair=scene.furnitureSeats.find(s=>s.id===momSeat.seat);
 assert.equal(c.isReserved(chair.id),true);
 assert.ok(c.snapshot().some(s=>s.id==='ray-stackhouse'&&s.seat.startsWith('home-sofa-')&&s.state==='seated'));
 const poseBefore=mom.mesh.position.clone();
 run(c,'scene-family-home',scene,npcs,2,{hold:true,talkingId:mom.data.id});
 assert.equal(mom.visual.talking,true);
 assert.ok(mom.mesh.position.distanceTo(poseBefore)<1e-7);
 const hips=mom.mesh.getObjectByName('Hips').getWorldPosition(new THREE.Vector3());
 const knee=mom.mesh.getObjectByName('LeftLeg').getWorldPosition(new THREE.Vector3());
 assert.ok(Math.abs(hips.y-(chair.y+.08))<.02);
 assert.ok(Math.abs(knee.y-hips.y)<.04);
 assert.ok(Math.abs(knee.z-hips.z)>.4);
 run(c,'scene-family-home',scene,npcs,2,{enabled:false});
 assert.equal(c.isReserved(chair.id),false);
 assert.equal(mom.mesh.position.x,mom.data.position.x);
});
test('Nia can use an actually bought seat without forcing others along overlapping routes',()=>{
 const scene=buildFamilyHome({settings:{mobile:true}}),npcs=cast(scene);
 const raw={...emptyRoom(FAMILY_BUILD_UNIT),items:[{id:'dad-armchair',catalogId:'tgg-build-recliner',x:-2.5,z:6.2,rotation:180}]};
 const buy=changeRoom({profile:{cash:1200}},raw,{unit:FAMILY_BUILD_UNIT,colliders:scene.colliders});
 assert.ok(buy.ok,buy.reason);
 refreshApartmentFurniture(scene,buy.save,undefined,FAMILY_BUILD_UNIT);
 const c=createIndoorSeatingController();
 run(c,'scene-family-home',scene,npcs,19,{player:{x:0,z:-.8}});
 const result=c.snapshot();
 assert.ok(result.some(row=>row.id==='nia-stackhouse'&&row.seat.startsWith('bought:dad-armchair:')&&row.state==='seated'),JSON.stringify(result));
 assert.equal(new Set(result.map(row=>row.seat)).size,result.length);
 for(const row of result){
  const npcsRig=npcs.find(n=>n.data.id===row.id).mesh.userData.rig;
  assert.ok(npcsRig.legs[0].rotation.x<-.9);
 }
});
test('apartment laundry neighbor can use a real bench without moving the leasing or private-unit anchors',()=>{
 const scene=buildApartments({settings:{mobile:true}}),npcs=cast(scene),c=createIndoorSeatingController();
 run(c,'scene-apartments',scene,npcs,15,{});
 assert.ok(c.snapshot().some(s=>s.id==='marcus-vance'&&s.seat.startsWith('laundry-bench-')&&s.state==='seated'));
 for(const id of ['darius-cole','nia-brooks','tasha-monroe']){
  const npc=npcs.find(n=>n.data.id===id);
  assert.equal(npc.mesh.position.x,npc.data.position.x);assert.equal(npc.mesh.position.z,npc.data.position.z);
 }
});
test('pathfinding uses swept real colliders and returns no route through a closed doorway',()=>{
 const rooms=[{minX:-3,maxX:3,minZ:-3,maxZ:3}];
 const blocker={minX:-.22,maxX:.22,minZ:-.34,maxZ:.34,tag:'table'};
 const origin={x:-2,z:0},goal={x:2,z:0},route=resolveIndoorSeatRoute(origin,goal,rooms,[blocker]);
 assert.ok(route?.length>1);
 const waypoints=[origin,...route];
 for(let i=1;i<waypoints.length;i++)for(let j=0;j<=15;j++){
  const a=waypoints[i-1],b=waypoints[i],w=j/15;
  assert.equal(!!blockedByCapsule([blocker],a.x+(b.x-a.x)*w,a.z+(b.z-a.z)*w,0,{radius:.31,height:1.76}),false);
 }
 const closed={...blocker,tag:'door',minZ:-3,maxZ:3};
 assert.equal(resolveIndoorSeatRoute(origin,goal,rooms,[closed]),null);
});

test('morning Denise goes to the real cooktop, works her arms, then takes an actual dining seat',()=>{
 const scene=buildFamilyHome({settings:{mobile:true}}),npcs=cast(scene),c=createIndoorSeatingController();
 const mom=npcs.find(n=>n.data.id==='denise-stackhouse');
 let cooked=false,mentioned=false,ate=false,elbowA=null,elbowMin=Infinity,elbowMax=-Infinity;
 const options={hour:8.4,televisionAvailable:true};
 run(c,'scene-family-home',scene,npcs,45,options,()=>{
  const state=c.snapshot().find(s=>s.id===mom.data.id);
  if(state?.state==='cook'){
   cooked=true;
   assert.ok(Math.hypot(mom.mesh.position.x-7.44,mom.mesh.position.z-5.80)<.015);
   const elbow=mom.mesh.userData.rig.elbows[1].rotation.x;
   elbowA??=elbow;elbowMin=Math.min(elbowMin,elbow);elbowMax=Math.max(elbowMax,elbow);
   mentioned=scene.root.getObjectByName('chester-family-cooking-steam')?.visible===true;
   assert.equal(state.seat,null,'counter routine is not furniture seating');
  }
  if(cooked&&state?.state==='seated'&&state.seat.startsWith('home-dining-'))ate=true;
 });
 assert.ok(cooked&&mentioned&&ate,JSON.stringify(c.snapshot()));
 assert.ok(elbowA!==null&&elbowMax-elbowMin>.30,'real forearm motion plays at the range');
 c.reset();
 assert.ok(!scene.root.getObjectByName('chester-family-cooking-steam'),'scene reset removes the presentation effect');
});

test('sofa TV routine lights the actual screen, acknowledges a nearby player and gives manual TV priority',()=>{
 const scene=buildFamilyHome({settings:{mobile:true}}),npcs=cast(scene),c=createIndoorSeatingController();
 const ray=npcs.find(n=>n.data.id==='ray-stackhouse');
 const screen=scene.root.getObjectByName('family-television-screen');
 const target=screen.material.emissive??screen.material.color;
 const color=target.clone(),strength=screen.material.emissiveIntensity;
 run(c,'scene-family-home',scene,npcs,9,{hour:13,televisionAvailable:true});
 const state=c.snapshot().find(s=>s.id===ray.data.id);
 assert.equal(state.routine,'watch-tv');assert.equal(state.state,'seated');
 const seat=scene.furnitureSeats.find(s=>s.id===state.seat);
 assert.ok(!target.equals(color));
 const aged=ray.mesh.userData.rig.headGroup.rotation.y;
 run(c,'scene-family-home',scene,npcs,1,{hour:13,televisionAvailable:true,player:{x:seat.x+.95,z:seat.z+.95}});
 assert.ok(c.snapshot().find(s=>s.id===ray.data.id).reacting);
 assert.ok(Math.abs(ray.mesh.userData.rig.headGroup.rotation.y-aged)>.22,'Ray turns his head without rotating off the sofa');
 const further={x:seat.x+2.34,z:seat.z+.64};
 run(c,'scene-family-home',scene,npcs,.3,{hour:13,televisionAvailable:true,player:further});
 assert.equal(c.snapshot().find(s=>s.id===ray.data.id).reacting,false);
 run(c,'scene-family-home',scene,npcs,.3,{hour:13,televisionAvailable:true,player:further,furnitureActivity:true});
 assert.equal(c.snapshot().find(s=>s.id===ray.data.id).reacting,true,'a recent activated furnishing earns a brief same-room glance');

 run(c,'scene-family-home',scene,npcs,1,{hour:13,televisionAvailable:true,manualTv:true});
 assert.ok(target.equals(color));assert.equal(screen.material.emissiveIntensity,strength);
 run(c,'scene-family-home',scene,npcs,.3,{hour:13,televisionAvailable:true});
 const userTint=new THREE.Color('#6383ac');
 target.copy(userTint);
 run(c,'scene-family-home',scene,npcs,.3,{hour:13,televisionAvailable:true,manualTv:true});
 assert.ok(target.equals(userTint),'a manual television input owns the resulting color');

});

test('Ray and Denise can each take a real breakfast chair, eat, and clear the serving',()=>{
 const scene=buildFamilyHome({settings:{mobile:true}}),npcs=cast(scene),c=createIndoorSeatingController();
 const finished=new Set(), eating=new Set();
 run(c,'scene-family-home',scene,npcs,50,{day:1,hour:8.4},()=>{
  for(const row of c.snapshot()){
   if(row.meal?.active&&row.meal.bite>0){
    assert.match(row.seat,/^home-dining-/);
    eating.add(row.id);
   }
   if(row.meal?.cleared)finished.add(row.id);
  }
 });
 assert.deepEqual([...eating].sort(),['denise-stackhouse','ray-stackhouse']);
 assert.deepEqual([...finished].sort(),['denise-stackhouse','ray-stackhouse']);
 c.reset();
 assert.equal(scene.root.getObjectByName('chester-active-meal'),undefined);
});
