import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {createActiveFitBike} from '../src/world/game/active-fit-bike.js';
test('rental bike is compact, grounded, and steers and rolls independently',()=>{
  const bike=createActiveFitBike();
  const box=new Box3().setFromObject(bike.root),dims=box.getSize(new Vector3());
  assert.ok(Math.abs(box.min.y)<.01);
  assert.ok(dims.x<.65&&dims.y<1.15&&dims.z<2);
  const front=bike.root.getObjectByName('bike-front-wheel');
  const rear=bike.root.getObjectByName('bike-rear-wheel');
  bike.update({x:8,y:.1,z:12,heading:1.2,speed:4,steer:.3,delta:.1});
  assert.deepEqual(bike.root.position.toArray(),[8,.1,12]);
  assert.equal(bike.root.rotation.y,1.2);
  assert.equal(front.rotation.y,.3);
  assert.equal(rear.rotation.y,0);
  assert.equal(front.children[0].rotation.x,rear.children[0].rotation.x);
  assert.ok(front.children[0].rotation.x>1);
});

test('river aid station and two spectators are off the course and use two instance batches',async()=>{
  const {Group}=await import('three');
  const {mountActiveFitCourse}=await import('../src/world/game/active-fit-route.js');
  const root=new Group();
  const {group,grounds}=mountActiveFitCourse(root,'scene-corridor');
  assert.equal(grounds.length,4);
  assert.equal(group.getObjectByName('active-fit-spectator-heads').count,2);
  assert.ok(group.getObjectByName('active-fit-aid-station').count>=9);
  assert.equal(group.children.filter(n=>n.isInstancedMesh).length,3);
});
