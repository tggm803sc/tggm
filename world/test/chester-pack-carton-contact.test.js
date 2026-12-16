import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { blockedByCapsule, moveCapsule } from '../src/world/game/foot-physics.js';

const options = { settings: { mobile:true, detail:'low', dynamicLights:0 } };
const close = (actual, expected) => assert.ok(Math.abs(actual-expected)<1e-6, `${actual} != ${expected}`);

test('the visible upper bedroom carton owns a single non-rendering pack target on its east face', () => {
  const { root } = buildFamilyHome(options);
  const carton = root.getObjectByName('chester-bedroom-upper-moving-carton');
  const marker = root.getObjectByName('chester-bedroom-pack-carton-contact');
  assert.ok(carton?.isMesh && carton.visible);
  assert.equal(marker?.parent,carton,'target must remain attached through the family-home batch pass');
  assert.equal(marker.userData.tggContactRole,'pack');
  assert.equal(marker.isMesh,undefined,'marker must not introduce rendering geometry');
  let packTargets=0;
  root.traverse(node=>{ if(node.userData.tggContactRole==='pack') packTargets++; });
  assert.equal(packTargets,1);

  carton.geometry.computeBoundingBox();
  const {min,max}=carton.geometry.boundingBox;
  close(marker.position.x,max.x);
  close(max.y-marker.position.y,0.05);
  assert.ok(marker.position.z>min.z && marker.position.z<max.z);
  const point=marker.getWorldPosition(new THREE.Vector3());
  close(point.x,-6.65); close(point.y,.95); close(point.z,-1.68);

  // Inspection-only motion: prove the point follows its own model, without
  // implying cartons move or a player's palm has contacted anything in Play.
  carton.position.add(new THREE.Vector3(.2,.3,.4));
  carton.rotation.y=.52;
  const followed=marker.getWorldPosition(new THREE.Vector3());
  assert.ok(followed.distanceTo(point)>.25);
  assert.ok(followed.distanceTo(carton.localToWorld(marker.position.clone()))<1e-8);
});

test('the existing Pack approach, anchor and three bedroom carton blockers stay intact', () => {
  const { homeAnchors, colliders, batching } = buildFamilyHome(options);
  const pack = homeAnchors.find(anchor=>anchor.id==='pack');
  assert.deepEqual({x:pack.x,z:pack.z,radius:pack.radius},{x:-6,z:-.9,radius:1.5});
  const from={x:-5.15,y:0,z:-1.68};
  const stand=moveCapsule(from,-1.02,0,colliders);
  assert.ok(!stand.blocked);
  assert.ok(!blockedByCapsule(colliders,stand.x,stand.z,0));
  close(stand.x,-6.17);
  assert.ok(Math.hypot(stand.x-pack.x,stand.z-pack.z)<pack.radius);
  const originals=colliders.filter(c=>c.tag==='box'&&c.minX < -7);
  assert.equal(originals.length,3);
  for(const c of originals) { close(c.minX,-7.35); close(c.maxX,-6.65); }
  assert.equal(blockedByCapsule(colliders,-6.6,-1.68,0)?.tag,'box');
  assert.ok(batching.after<=185,'preserve the existing mobile mesh budget');
});
