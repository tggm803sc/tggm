import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave } from '../src/world/save.js';
import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { CHESTER_ARCH_RECORDS,CHESTER_ARCH_STUDIO,buildChesterArchitectureInterior } from '../src/world/game/chester-architecture-interiors.js';
import { blockedByCapsule,buildSurfaceIndex,groundAt,stepFoot } from '../src/world/game/foot-physics.js';

function walk(info,points) {
  const surfaces=buildSurfaceIndex(info.grounds);
  let feet={...points[0],y:0,vy:0,grounded:true};
  for(const p of points.slice(1)){
    for(let i=0;i<250 && Math.hypot(p.x-feet.x,p.z-feet.z)>.10;i++){
      const len=Math.hypot(p.x-feet.x,p.z-feet.z);
      feet=stepFoot(feet,{dirX:(p.x-feet.x)/len,dirZ:(p.z-feet.z)/len,speed:2.2},{surfaces,colliders:info.colliders},1/60);
    }
    assert.ok(Math.hypot(p.x-feet.x,p.z-feet.z)<.15,JSON.stringify({feet,p}));
  }
}
test('both independent Chester interiors have a grounded walk around their actual furniture',()=>{
  const dom=installDom();
  try{
    for(const id of [CHESTER_ARCH_RECORDS,CHESTER_ARCH_STUDIO]){
      const r=buildChesterArchitectureInterior(id,{mobile:true});
      const {door,activity}=r.chesterArchitectureInterior;
      const f=buildSurfaceIndex(r.grounds);
      for(const p of [r.spawn,door,activity]){
        assert.equal(groundAt(f,p.x,p.z,{feetY:0})?.top,0);
        assert.equal(blockedByCapsule(r.colliders,p.x,p.z,0),null);
      }
      const via=id===CHESTER_ARCH_STUDIO?[{x:2.55,z:1.95}]:[];
      walk(r,[r.spawn,...via,activity,...via,{x:r.spawn.x,z:r.spawn.z},door]);
    }
  }finally{dom.restore();}
});
test('actual Chester door interactions enter and return to each exact street checkpoint',()=>{
  const dom=installDom();
  const save=createCareerSave({profile:{id:'architecture',name:'Jordan',avatar:defaultAvatarConfig({name:'Jordan'}),careerId:'producer',cash:350}}).save;
  const {session,engine,prompts}=createHeadlessSession({dom,save,displayProfile:'mobile-low'});
  engine.settings.mobile=true;
  const tick=()=>{for(let i=0;i<7;i++)session.debugTick(1/60);};
  try{
    session.enterScene('scene-neighborhood');
    const {outside}= {outside:session.debugChesterArchitecture().outdoors};
    for(const [origin,scene] of [[outside.recordsDoor,CHESTER_ARCH_RECORDS],[outside.studioDoor,CHESTER_ARCH_STUDIO]]){
      session.debugTeleport(origin.x,origin.z,origin.heading);tick();
      assert.equal(session.debugPointBlocked(origin.x,origin.z),null);
      assert.ok(session.worldPosition());
      assert.match(prompts.at(-1),/Enter (Second Spin Records|Studio 808 Chester Annex)/);
      const checkpoint=session.worldPosition();
      session.tapInteract();tick();
      assert.equal(session.debugPose().scene,scene);
      assert.deepEqual(session.worldPosition(),checkpoint,'inside still saves to the original outdoor pose and car');
      const {door}=session.debugChesterArchitecture().interior;
      session.debugTeleport(door.x,door.z,0);tick();
      assert.match(prompts.at(-1),/Return to Chester street/);
      session.tapInteract();tick();
      assert.equal(session.debugPose().scene,'scene-neighborhood');
      assert.ok(Math.abs(session.debugPose().player.x-origin.x)<.1);
      assert.ok(Math.abs(session.debugPose().player.z-origin.z)<.1);
    }
  }finally{session.destroy();dom.restore();}
});
