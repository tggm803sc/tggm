import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createReturnToCityStage, sampleReturnToCity } from '../src/return-to-city-stage.js';

test('bus stops first and opens distinct door panels before the curb beat', () => {
  const start=sampleReturnToCity(0,0);
  const pullingIn=sampleReturnToCity(0,1.8);
  const parked=sampleReturnToCity(0,4);
  assert.ok(start.busX < pullingIn.busX && pullingIn.busX < parked.busX);
  assert.equal(start.open,0);
  assert.equal(pullingIn.open,0);
  assert.equal(parked.open,1);
  assert.equal(parked.ready,true);
  assert.equal(parked.local.visible,false);
  assert.ok(parked.camera.position[2]<-1.3,'lens can see the actual curb-side door');
  const step=sampleReturnToCity(1,.94);
  const curb=sampleReturnToCity(1,3);
  assert.equal(step.local.visible,true);
  assert.ok(step.local.y>.5 && step.local.y<.86);
  assert.notEqual(step.local.stride,0);
  assert.equal(curb.local.y,.5);
  assert.equal(curb.local.z,-3.82);
});

test('city reveal uses a new camera; anonymous passer leaves before Tariq approaches Local', () => {
  const reveal=sampleReturnToCity(2,0), endReveal=sampleReturnToCity(2,4);
  assert.notDeepEqual(reveal.camera,endReveal.camera);
  assert.ok(!reveal.oldFace.visible && !reveal.tariq.visible);
  const pass=sampleReturnToCity(3,0), crossed=sampleReturnToCity(3,4);
  assert.equal(pass.oldFace.visible,true);
  assert.ok(pass.oldFace.x<pass.local.x && crossed.oldFace.x>crossed.local.x);
  assert.ok(!crossed.tariq.visible);
  const approach=sampleReturnToCity(4,0), talk=sampleReturnToCity(4,4);
  assert.equal(talk.oldFace.visible,false);
  assert.equal(talk.tariq.visible,true);
  assert.ok(talk.tariq.x<approach.tariq.x && talk.tariq.x>talk.local.x);
  assert.equal(talk.local.visible,true);
  assert.ok(talk.camera.position[2]<-1.3,'the two-shot is outside the bus body');
});

test('stage can be sampled in any order and reduced motion freezes meaningful poses', () => {
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera();
  const stage=createReturnToCityStage();
  scene.add(stage.group);
  const root=stage.group;
  const bus=root.getObjectByName('city-bus');
  const acrossFirst=sampleReturnToCity(1,0,{reducedMotion:true});
  stage.apply(camera,1,0,{reducedMotion:true});
  assert.equal(acrossFirst.ready,true);
  assert.equal(acrossFirst.local.stride,0);
  assert.equal(root.getObjectByName('local-body').position.y,.5);
  const open=bus.getObjectByName('bus-door-front-panel').position.x;
  const rightOpen=bus.getObjectByName('bus-door-rear-panel').position.x;
  stage.apply(camera,0,0);
  assert.ok(bus.getObjectByName('bus-door-front-panel').position.x>open);
  assert.ok(bus.getObjectByName('bus-door-rear-panel').position.x<rightOpen);
  assert.equal(root.getObjectByName('local-body').visible,false);
  assert.equal(root.getObjectByName('tariq-blocking').visible,false);
  stage.apply(camera,3,0,{reducedMotion:true});
  assert.equal(root.getObjectByName('passing-silhouette').visible,true);
  assert.ok(camera.position.toArray().every(Number.isFinite));
  stage.dispose();
  stage.dispose();
  assert.equal(scene.children.length,0);
  assert.equal(stage.apply(camera,2,1),null);
});

test('the handoff camera holds both faces in the low landscape viewport', () => {
  const camera=new THREE.PerspectiveCamera(62,640/410,.2,1100);
  const stage=createReturnToCityStage();
  stage.apply(camera,4,4);
  stage.group.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  for(const name of ['local-body','tariq-blocking']){
    const actor=stage.group.getObjectByName(name);
    const face=actor.localToWorld(new THREE.Vector3(0,1.73,.035)).project(camera);
    assert.ok(Math.abs(face.x)<.90, `${name} inside left/right viewport: ${face.x}`);
    assert.ok(face.y>.04&&face.y<.95, `${name} clear of the lower caption card: ${face.y}`);
  }
  stage.dispose();
});
