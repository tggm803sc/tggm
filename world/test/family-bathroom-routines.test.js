import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {FAMILY_TOILETS,FAMILY_SHOWER_TRAYS,occupiesShowerTray,createPrivateBathroomRoutine} from '../src/world/game/family-bathroom-routines.js';
import {availableFurnitureSeat} from '../src/world/game/furniture-seating.js';
import {buildSurfaceIndex,groundAt,blockedByCapsule,stepFoot} from '../src/world/game/foot-physics.js';
import {createHomeDetailEffects,CHESTER_BATH_FIXTURES,bathControlAt} from '../src/world/game/home-detail-effects.js';
import {installDom} from './fixtures/headless-dom.js';
import {createHeadlessSession} from './fixtures/world-session.js';
import {createCareerSave} from '../src/world/save.js';
import {skipMovingDay} from '../src/world/entry.js';
import {finishBodyCare} from '../src/world/life/body-care.js';
import {readNeeds} from '../src/world/life/needs.js';
const dom=installDom();after(()=>dom.restore());
const settings={mobile:true,dynamicLights:0,detail:'low'};
const h=buildFamilyHome({settings,includeThresholdView:false});
const near=(a,b)=>assert.ok(Math.abs(a-b)<.018,JSON.stringify({a,b}));
function walk(p,x,z){
 const world={colliders:h.colliders,surfaces:buildSurfaceIndex(h.grounds),floorY:0};
 for(let n=0;n<240;n++){
  const dx=x-p.x,dz=z-p.z,gap=Math.hypot(dx,dz);
  if(gap<.012){for(let k=0;k<12;k++)p=stepFoot(p,{dirX:0,dirZ:0,speed:0},world,1/60);return p;}
  p=stepFoot(p,{dirX:dx/gap,dirZ:dz/gap,speed:Math.min(1.8,gap*40)},world,1/60);
 }throw Error('Normal capsule could not reach '+JSON.stringify({x,z,p}));
}
test('both actual tray entrances, raised foot surfaces and exits are walkable; privacy screens and toilet solids remain',()=>{
 assert.equal(h.batching.after,185);assert.equal(h.batching.batches,66);assert.ok(h.batching.geometryBytes<=1125648);
 let tris=0;h.root.traverse(n=>{if(n.isMesh)tris+=(n.geometry.index?.count??n.geometry.attributes.position.count)/3;});assert.ok(tris<=66500,tris);
 for(const seat of FAMILY_TOILETS){
  const p={x:seat.approachX,z:seat.approachZ,y:seat.approachY};
  assert.equal(availableFurnitureSeat(h.furnitureSeats,p,h.colliders)?.id,seat.id);
  assert.ok(blockedByCapsule(h.colliders,seat.x,seat.z,seat.approachY));
  assert.ok(h.root.getObjectByName(seat.id+'-open-bowl')?.isMesh);
 }
 let p={x:-6.72,z:2.60,y:.03,vy:0,grounded:true};p=walk(p,-7.81,2.60);
 near(p.y,.12);assert.ok(p.grounded&&occupiesShowerTray(CHESTER_BATH_FIXTURES[1],p));p=walk(p,-6.72,2.60);near(p.y,.03);
 let q={x:6.59,z:-8.64,y:0,vy:0,grounded:true};
 for(const [x,z] of [[6.59,-8.80],[7.12,-8.80],[7.52,-9.16],[7.52,-9.42]])q=walk(q,x,z);
 near(q.y,.085);assert.ok(q.grounded&&occupiesShowerTray(CHESTER_BATH_FIXTURES[3],q));
 for(const [x,z] of [[7.52,-9.16],[7.12,-8.80],[6.59,-8.80],[6.59,-8.64]])q=walk(q,x,z);
 near(q.y,0);
 assert.ok(blockedByCapsule(h.colliders,-7.9,2.05,.12));
 assert.ok(blockedByCapsule(h.colliders,8.015,-9.37,.085));
});
test('shower starts at controls but care only follows continuous real raised tray occupation; exit ends water',()=>{
 for(const t of FAMILY_SHOWER_TRAYS){
  const point=CHESTER_BATH_FIXTURES.find(f=>f.id===t.id),detail=createHomeDetailEffects(),root=new THREE.Group();
  assert.equal(bathControlAt(CHESTER_BATH_FIXTURES,{x:t.useX,z:t.useZ})?.id,t.id);
  assert.ok(detail.powerWater(root,point,{low:true}));
  for(let i=0;i<24;i++)assert.equal(detail.update(.25,{x:point.x,z:point.z,y:0}),null);
  assert.equal(detail.snapshot().water.wetElapsed,0);
  for(let i=0;i<4;i++)assert.equal(detail.update(.25,{x:t.useX,z:t.useZ,y:0}),null);
  const at={x:t.useX,z:t.useZ,y:t.top},events=[];
  for(let i=0;i<24;i++)events.push(detail.update(.25,at,{grounded:true}));
  assert.equal(events.filter(x=>x==='shower').length,1);
  assert.equal(detail.snapshot().water.entered,true);
  assert.equal(detail.snapshot().water.drops,12);assert.equal(detail.snapshot().water.steam,3);
  detail.update(.1,{x:point.x,z:point.z,y:0});assert.equal(detail.snapshot().water,null);assert.equal(root.children.length,0);
 }
});
test('one genuine private seated use, then stand, emits only one bounded original flush; cancellation never flushes',()=>{
 const routine=createPrivateBathroomRoutine(),scene={root:new THREE.Group()},seat=FAMILY_TOILETS[0];
 assert.ok(routine.begin(seat,scene));routine.tickSeat({seat,phase:'seated'},.2);
 assert.equal(routine.finishStanding(scene,{low:true}),false);assert.equal(routine.snapshot().completed,0);
 assert.ok(routine.begin(seat,scene));for(let i=0;i<8;i++)routine.tickSeat({seat,phase:'seated'},.25);
 assert.equal(routine.snapshot().use.ready,true);
 assert.ok(routine.finishStanding(scene,{low:true}));assert.equal(routine.snapshot().flush.drops,6);
 assert.equal(routine.finishStanding(scene,{low:true}),false);assert.equal(routine.snapshot().completed,1);
 for(let i=0;i<9;i++)routine.tick(scene,.25);assert.equal(scene.root.children.length,0);assert.equal(routine.snapshot().flush,null);
});
async function ready(session){for(let i=0;i<150&&session.playerIdentity.status==='loading';i++)await new Promise(resolve=>setImmediate(resolve));for(let i=0;i<4;i++)session.debugTick(1/60);}
const step=(s,n)=>{for(let i=0;i<n;i++)s.debugTick(1/60);};
function act(h){h.hud.touchState.interact=true;step(h.session,1);h.hud.touchState.interact=false;step(h.session,1);}
test('native ACT uses both private toilets, waits seated, stands and flushes once; no story or cash reward',async()=>{
 const career=skipMovingDay(createCareerSave({profile:{id:'bathroom-qa',name:'Jordan',cash:5000,careerId:'producer'},now:10}).save,11).save;
 const h=createHeadlessSession({dom,save:career,displayProfile:'mobile-low'});
 try{
  const {session,prompts}=h;session.start('free-roam');session.enterScene('scene-family-home');await ready(session);
  for(const [i,seat] of FAMILY_TOILETS.entries()){
   session.debugTeleport(seat.approachX,seat.approachZ,seat.heading);step(session,5);
   assert.match(prompts.at(-1),/sit on the toilet/);act(h);step(session,180);
   assert.equal(session.debugSeating().player?.seat,seat.id);assert.equal(session.debugSeating().player?.phase,'seated');
   assert.match(prompts.at(-1),/stand and flush/);act(h);step(session,45);
   assert.equal(session.debugSeating().player,null);assert.equal(session.debugHomeDetails().privateBathroom.completed,i+1);
   assert.equal(session.debugHomeDetails().privateBathroom.flush?.id,seat.id);
   step(session,150);assert.equal(session.debugHomeDetails().privateBathroom.flush,null);
  }
  assert.deepEqual(h.live().world.entry,career.world.entry);assert.equal(h.live().profile.cash,career.profile.cash);
 }finally{h.session.destroy();}
});
