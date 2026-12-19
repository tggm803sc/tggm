import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildInterior } from '../src/world/game/interiors.js';
import { auditEnvironment } from '../src/world/game/walkability-gate.js';
import { blockedByCapsule, buildSurfaceIndex, groundAt } from '../src/world/game/foot-physics.js';
import { venueById } from '../src/world/venues.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';

test('Pier 12 registry is flush to the existing deck, with solid rails and no registered water ground',()=>{
  const dom=installDom();
  try{
    const pier=venueById('pier-12');
    const room=buildInterior(pier);
    assert.equal(auditEnvironment('Pier 12',room).ok,true);
    room.root.updateMatrixWorld(true);
    const surfaces=buildSurfaceIndex(room.grounds);
    const ray=new THREE.Raycaster(new THREE.Vector3(pier.spawn.x,2,pier.spawn.z),new THREE.Vector3(0,-1,0));
    const expected=ray.intersectObject(room.root,true)[0]?.point.y;
    const actual=groundAt(surfaces,pier.spawn.x,pier.spawn.z,{feetY:0});
    assert.ok(expected>.1&&Math.abs(actual.top-expected)<.00001);
    assert.equal(actual.surface.surface,'wood');
    assert.equal(groundAt(surfaces,0,7.5,{feetY:actual.top})?.top,0);
    assert.equal(groundAt(surfaces,9,0),null);
    assert.equal(blockedByCapsule(room.colliders,7.1,0,actual.top)?.tag,'pier-rail');
    assert.ok(!blockedByCapsule(room.colliders,0,7.5,0));
  }finally{dom.restore();}
});

test('the normal foot solver lands on Pier timber and walks out through its existing door',()=>{
  const dom=installDom();
  const {profile}=createPlayerProfile({backgroundId:'graft',careerId:'artist',avatar:defaultAvatarConfig({name:'Pier ground QA'})});
  const {session,hud}=createHeadlessSession({dom,save:createCareerSave({profile}).save});
  const pier=venueById('pier-12');
  try{
    session.start('free-roam',{venueId:'pier-12'});
    session.skipCinematic();
    for(let i=0;i<8;i++)session.debugTick(.05);
    assert.equal(session.debugScene().venue,pier.id);
    assert.equal(session.debugPose().player.y,.11);
    hud.touchState.x=0;hud.touchState.y=1;
    for(let i=0;i<40&&session.debugScene().venue===pier.id;i++)session.debugTick(.05);
    assert.equal(session.debugScene().sceneId,'scene-district');
    assert.equal(session.debugPose().player.x,pier.entrance.x);
    assert.equal(session.debugPose().player.z,pier.entrance.z+2.2);
  }finally{session.destroy();dom.restore();}
});
