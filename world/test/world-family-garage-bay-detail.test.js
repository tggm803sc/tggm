import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GARAGE_OVERHEAD, fullTravel, panelTrack, buildOverheadPanels } from '../src/world/game/garage-overhead.mjs';
import { buildFamilyGarageBayDetail } from '../src/world/game/family-garage-bay-detail.js';

test('shared rails follow the real sectional motion and never introduce a second panel', () => {
 const {root,colliders}=buildFamilyGarageBayDetail();
 assert.equal(root.children.length,2);
 assert.deepEqual(colliders,[]);
 assert.equal(root.getObjectByName('garage-overhead-sectional-panels'),undefined);
 const rail=root.getObjectByName('garage-track-rails-rail');
 const p=rail.geometry.getAttribute('position');
 const door=buildOverheadPanels();
 const transform=new THREE.Matrix4();
 const yMin=GARAGE_OVERHEAD.height-.12;
 for(let i=0;i<p.count;i++) {
  assert.ok(p.getX(i) < GARAGE_OVERHEAD.minX || p.getX(i) > GARAGE_OVERHEAD.maxX);
  if(p.getZ(i)<GARAGE_OVERHEAD.sillZ-GARAGE_OVERHEAD.trackRadius-.13){
   assert.ok(p.getY(i) > yMin,'horizontal supports stay over the open headroom');
  }
 }
 door.setLift(fullTravel(GARAGE_OVERHEAD));
 const t=new THREE.Vector3();
 for(let i=0;i<door.mesh.count;i++){
  door.mesh.getMatrixAt(i,transform);
  t.setFromMatrixPosition(transform);
  const expected=panelTrack(fullTravel(GARAGE_OVERHEAD)+(i+.5)*GARAGE_OVERHEAD.height/GARAGE_OVERHEAD.sections);
  assert.ok(Math.abs(expected.y-t.y)<1e-5 && Math.abs(expected.z-t.z)<1e-5);
 }
});

test('town garage has visible batched storage and warm fixtures without new lights or car-path obstructions', () => {
 const {root,colliders}=buildFamilyGarageBayDetail({town:true});
 assert.ok(root.children.length>=15 && root.children.length<=26);
 assert.ok(root.children.every(child=>child.isMesh));
 for(const name of ['garage-tool-bench','garage-hanging-hand-tools','garage-storage-shelving','garage-rolling-tool-chest']){
  assert.ok(root.children.some(mesh=>mesh.name.startsWith(name)));
 }
 const ray= new THREE.Raycaster(new THREE.Vector3(12,1.2,6.5),new THREE.Vector3(0,0,-1),0,7.4);
 root.updateMatrixWorld(true);
 assert.deepEqual(ray.intersectObject(root,true),[]);
 assert.equal(colliders.length,3);
 for(const c of colliders){
  const hitsBay=c.minX<13.6&&c.maxX>10.4&&c.minZ<5.6&&c.maxZ>-.9;
  assert.equal(hitsBay,false,c.tag+' must stay out of the car envelope');
 }
 const fixture=root.getObjectByName('garage-warm-fixture-light');
 assert.equal(fixture.material.emissiveIntensity,1.20);
 assert.ok(fixture.material.emissive.r>fixture.material.emissive.b);
 const fixtureBounds=new THREE.Box3().setFromObject(fixture);
 assert.ok(fixtureBounds.max.z<5.6,'fixture stays inside the garage');
});
