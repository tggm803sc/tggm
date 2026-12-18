import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { cypherCrowdPose,mountCypherCrowd } from '../src/act2-cypher-crowd.js';

test('a lively bar moves the 3D crowd farther, but Reduced Motion stays still',()=>{
  const quiet=cypherCrowdPose(0,.18,0),loud=cypherCrowdPose(0,.18,100);
  assert.ok(loud.bounce>quiet.bounce+.1);
  assert.deepEqual(cypherCrowdPose(3,12,100,{reduced:true}),{step:0,turn:0,bounce:0});
});
test('the temporary plaza uses one batched set, 4 Mobile Low actors and the actual world camera',()=>{
  const root=new THREE.Group(),camera=new THREE.PerspectiveCamera();
  const marker=new THREE.Group(),sign=new THREE.Group();
  marker.name='act2-cypher-chester';sign.name='act2-cypher-sign';marker.add(sign);root.add(marker);
  const stage=mountCypherCrowd({root,spot:{id:'chester',x:54,z:20.8},mobile:true,ground:()=>.08});
  assert.equal(stage.snapshot().count,4);
  assert.equal(sign.visible,false);
  assert.ok(stage.snapshot().meshCount<=8);
  assert.ok(root.getObjectByName('cypher-street-plaza-live-crowd').children.every(x=>x.isInstancedMesh));
  stage.react({playerMeters:{crowd:90},stage:'player'});
  assert.ok(stage.update(camera,.10));
  assert.ok(stage.snapshot().level>0);
  assert.ok(stage.snapshot().bounce>0);
  assert.ok(camera.position.distanceTo(new THREE.Vector3(54,.08,20.8))>3);
  stage.close();
  assert.equal(root.children.length,1);
  assert.equal(sign.visible,true);
  assert.equal(stage.update(camera,.10),false);
});
