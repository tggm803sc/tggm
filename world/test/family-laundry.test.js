import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { FAMILY_LAUNDRY_MACHINES } from '../src/world/game/family-laundry.js';
import { blockedByCapsule, moveCapsule } from '../src/world/game/foot-physics.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile,defaultAvatarConfig } from '../src/world/avatar-config.js';
import { skipMovingDay } from '../src/world/entry.js';

test('family laundry rotates existing two drum windows; cycles, pause, manual stop, completion and reset are independent',()=>{
 const h=buildFamilyHome({settings:{dynamicLights:0,mobile:true,detail:'low'},includeThresholdView:false}),laundry=h.familyLaundry;
 assert.equal(h.batching.after,185);
 // Combined authored TV/mirror, radio shelf, and rear facade remove the
 // duplicate shed sheets and hidden siding faces. Pin the new exact lower
 // whole-scene budget; the laundry controller still owns the same two windows.
 assert.equal(h.batching.before,1111);
 assert.equal(h.batching.geometryBytes,1117584);
 assert.ok(h.batching.geometryBytes<=1122336);
 const washer=h.root.getObjectByName('laundry-washer-window'),dryer=h.root.getObjectByName('laundry-dryer-window');
 assert.ok(washer.isMesh&&dryer.isMesh);
 assert.equal(washer.material.map,dryer.material.map);
 assert.equal(washer.material.map.image.width,64);assert.equal(washer.material.map.image.data.length,64*64*4);
 assert.equal(washer.material.map.image.height,64);
 assert.equal(washer.material.emissiveIntensity,0);
 assert.equal(laundry.interactionAt(4.2,-2.05).id,'washer');
 assert.equal(laundry.interactionAt(5.1,-2.05).id,'dryer');
 assert.equal(laundry.interactionAt(6.6,-.1),null);
 assert.equal(laundry.toggle('missing'),false);
 laundry.toggle('washer');
 laundry.update(.25);
 assert.equal(laundry.snapshot()[0].status,'running');
 assert.ok(washer.rotation.z>0&&washer.material.emissiveIntensity>0);
 assert.equal(dryer.rotation.z,0);
 const before=laundry.snapshot();
 laundry.update(.25,{paused:true});
 assert.deepEqual(laundry.snapshot(),before);
 laundry.toggle('dryer');
 laundry.update(.25);
 assert.ok(dryer.rotation.z>0);
 laundry.toggle('washer');
 assert.equal(laundry.snapshot()[0].status,'idle');assert.equal(washer.rotation.z,0);
 assert.equal(laundry.snapshot()[1].status,'running');
 for(let i=0;i<50;i++)laundry.update(.25);
 assert.equal(laundry.snapshot()[1].status,'done');assert.match(laundry.interactionAt(5.1,-2.05).prompt,/cycle complete/i);
 laundry.toggle('dryer');laundry.update(.25,{reducedMotion:true});
 assert.equal(dryer.rotation.z,0);assert.ok(dryer.material.emissiveIntensity>0);
 laundry.reset();
 assert.ok(laundry.snapshot().every(s=>s.status==='idle'&&s.remaining===0&&s.angle===0));
 assert.equal(washer.material.emissiveIntensity,0);assert.equal(dryer.material.emissiveIntensity,0);
 assert.deepEqual(h.colliders.find(c=>c.tag==='washer'),{minX:4.2-.325,maxX:4.2+.325,minZ:-2.96-.325,maxZ:-2.96+.325,tag:'washer'});
 assert.deepEqual(h.colliders.find(c=>c.tag==='dryer'),{minX:5.1-.325,maxX:5.1+.325,minZ:-2.96-.325,maxZ:-2.96+.325,tag:'dryer'});
 for(const machine of FAMILY_LAUNDRY_MACHINES)assert.equal(blockedByCapsule(h.colliders,machine.x,machine.z,0,{radius:.3,height:1.7}),null);
});

test('family laundry entry and appliance approaches have existing clear capsule routes',()=>{
 const h=buildFamilyHome({settings:{dynamicLights:0,mobile:true,detail:'low'},includeThresholdView:false});
 // The existing 1.2m opening between kitchen and utility remains untouched.
 let p={x:6.6,y:0,z:1.25};
 for(const [x,z] of [[6.6,-1.95],[5.1,-2.05],[4.2,-2.05],[6.6,-2.05],[6.6,1.25]]){
  const result=moveCapsule(p,x-p.x,z-p.z,h.colliders);
  assert.ok(!result.blocked&&Math.hypot(result.x-x,result.z-z)<.035,JSON.stringify({x,z,result}));
  p={x:result.x,y:0,z:result.z};
 }
});

test('actual family session uses ordinary Action for washer and dryer without modifying career or apartment state',async()=>{
 const dom=installDom();
 const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Family laundry test'}),backgroundId:'graft',careerId:'producer',now:10});
 const save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
 const saved=JSON.stringify(save);
 const {session,hud,prompts}=createHeadlessSession({dom,save});
 const step=(n=1)=>{for(let i=0;i<n;i++)session.debugTick(.05);};
 const act=()=>{hud.touchState.interact=true;step();hud.touchState.interact=false;step(3);};
 try{
  session.start('free-roam');
  session.enterScene('scene-family-home',{spawn:{x:4.2,z:-2.05,heading:Math.PI/2}});
  session.skipCinematic();
  for(let i=0;session.playerIdentity.status==='loading'&&i<80;i++)await new Promise(resolve=>setImmediate(resolve));
  step(8);assert.match(prompts.at(-1),/start washer/i);
  act();assert.equal(session.debugFamilyLaundry()[0].status,'running');
  assert.match(prompts.at(-1),/stop washer/i);
  act();assert.equal(session.debugFamilyLaundry()[0].status,'idle');
  act();assert.equal(session.debugFamilyLaundry()[0].status,'running');
  // Walk from the washer to the dryer with the same normal touch movement
  // path, no pose mutation after initial test-scene setup.
  hud.touchState.y=-1;step(6);hud.touchState.y=0;
  // Use the actual prompt to choose a machine, not the controller itself.
  for(let i=0;i<20&&!/start dryer/i.test(prompts.at(-1));i++){
    hud.touchState.y=-.55;step();hud.touchState.y=0;
  }
  step(3);
  assert.match(prompts.at(-1),/start dryer/i,JSON.stringify(session.debugPose()));
  act();assert.equal(session.debugFamilyLaundry()[1].status,'running');
  assert.equal(session.debugFamilyLaundry()[0].status,'running');
  assert.equal(JSON.stringify(save),saved);
  session.enterScene('scene-family-home',{spawn:{x:4.2,z:-2.05,heading:Math.PI/2}});
  assert.ok(session.debugFamilyLaundry().every(m=>m.status==='idle'));
  assert.equal(JSON.stringify(save),saved);
 }finally{session.destroy();dom.restore();}
});
