import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { blockedByCapsule, moveCapsule } from '../src/world/game/foot-physics.js';
import { SOUTH_LIVING_WINDOW, SOUTH_FAMILY_FRAME, LIVING_PLANT } from '../src/world/game/home-living-finish.js';

const options = {settings:{mobile:true,detail:'low',dynamicLights:0}};

test('living window and drapes stand outside the front door trim', () => {
  const h = buildFamilyHome(options);
  const w = h.root.getObjectByName('family-south-living-window');
  assert.ok(w);
  assert.equal(w.position.x,SOUTH_LIVING_WINDOW.x);
  assert.equal(w.position.z,SOUTH_LIVING_WINDOW.z);
  const rightEdge = w.position.x + Math.max(SOUTH_LIVING_WINDOW.width/2, SOUTH_LIVING_WINDOW.curtainOffset + 0.34/2);
  assert.ok(rightEdge < -1.02, 'window and curtains end before the door casing and opening');
  const walk = moveCapsule({x:0,y:0,z:5.8},0,1.6,h.colliders);
  assert.ok(!walk.blocked && walk.z>7.3, 'front door capsule still clears');
});

test('the frame is flush to a continuous wall, not inside the dining doorway', () => {
  const h = buildFamilyHome(options);
  h.root.updateMatrixWorld(true);
  const frame = h.root.getObjectByName('family-dining-wall-frame');
  assert.ok(frame?.isMesh);
  const bounds = new THREE.Box3().setFromObject(frame);
  const backing = h.colliders.find(c => c.tag==='wall' && c.minX<=bounds.min.x && c.maxX>=bounds.max.x
    && Math.abs(c.minZ-bounds.max.z)<0.002);
  assert.ok(backing, 'entire rear of the frame meets a real wall');
  assert.ok(Math.abs(bounds.max.z-(SOUTH_FAMILY_FRAME.z+SOUTH_FAMILY_FRAME.depth/2))<0.00001);
  assert.ok(!moveCapsule({x:2.32,y:0,z:5.58},1.4,0,h.colliders).blocked,'dining doorway stays open');
});

test('plant sits on the floor: connected tinted foliage and a solid pot with a clear walk lane', () => {
  const h = buildFamilyHome(options);
  h.root.updateMatrixWorld(true);
  const mesh = h.root.getObjectByName('family-living-plant');
  const bounds = new THREE.Box3().setFromObject(mesh);
  assert.ok(mesh?.isMesh && mesh.material.vertexColors);
  assert.ok(mesh.geometry.getAttribute('color').count > 350);
  assert.ok(Math.abs(bounds.min.y) < 0.00001 && bounds.max.y > 1.12);
  assert.equal(blockedByCapsule(h.colliders,LIVING_PLANT.x,LIVING_PLANT.z,0)?.tag,'living-potted-plant');
  assert.ok(!moveCapsule({x:1.7,y:0,z:5.72},1.15,0,h.colliders).blocked,'living-to-kitchen walkway clear');
  assert.ok(h.batching.after <= 185, `static mobile budget exceeded: ${h.batching.after}`);
});

test('kitchen bin is tucked against the counter wall and dining picture has visible artwork', () => {
  const home = buildFamilyHome({ settings: { mobile: true, detail: 'low', dynamicLights: 0 } });
  const body = home.root.getObjectByName('family-kitchen-trashcan');
  const lid = home.root.getObjectByName('family-kitchen-trashcan-lid');
  const art = home.root.getObjectByName('family-dining-wall-picture');
  assert.ok(body?.isMesh && lid?.isMesh);
  assert.equal(body.position.y, 0.27, 'bin sits on the kitchen floor');
  const bin = home.colliders.find(c => c.tag === 'family-kitchen-trashcan');
  assert.ok(bin && bin.minX > 8.42 && bin.maxX < 9 && bin.minZ > 5.5 && bin.maxZ < 6.175,
    'bin is tucked beyond the circulation lane, just before the counter');
  assert.ok(art?.userData.tggMerged && art.userData.mergedBounds, 'art is a real surface in the picture batch');
  const atlas = home.root.getObjectByName(art.userData.mergedInto);
  assert.equal(atlas?.material?.name, 'residential-atlas-picture');
  assert.ok(art.position.z < SOUTH_FAMILY_FRAME.z - SOUTH_FAMILY_FRAME.depth/2, 'art faces into the room');
});
