import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeSedan } from '../src/world/game/sedan.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { updateVehicleLighting } from '../src/world/game/vehicle-lighting.js';
import { installDom } from './fixtures/headless-dom.js';

const dom = installDom();
after(() => dom.restore());
const horizon = vehicleConfig('family-sedan');
const draws = (root) => {
  let count = 0;
  root.traverse(mesh => { if (mesh.isMesh) count += 1; });
  return count;
};
function submittedVertices(root) {
  const vertices = [];
  root.updateMatrixWorld(true);
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.material.transparent) return;
    const pos = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index;
    for (let i = 0; i < (index?.count ?? pos.count); i += 1) {
      vertices.push(new THREE.Vector3().fromBufferAttribute(pos,index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld));
    }
  });
  return vertices;
}

function assertSameVertexMultiset(original, baked) {
  // Baking rounds Float32 once; a spatial bucket and its 26 neighbors match
  // equivalent vertices across quantization boundaries without losing counts.
  const epsilon = 2e-6;
  const grid = v => [v.x,v.y,v.z].map(n => Math.floor(n/epsilon));
  const pending = new Map();
  for (const v of original) {
    const key = grid(v).join(',');
    if (!pending.has(key)) pending.set(key,[]);
    pending.get(key).push(v);
  }
  assert.equal(baked.length,original.length);
  for (const v of baked) {
    const [x,y,z] = grid(v);
    let matched = false;
    for (let i=-1;i<=1&&!matched;i++) for (let j=-1;j<=1&&!matched;j++) for (let k=-1;k<=1&&!matched;k++) {
      const list = pending.get([x+i,y+j,z+k].join(','));
      const index = list?.findIndex(w => v.distanceToSquared(w) < epsilon ** 2) ?? -1;
      if (index < 0) continue;
      list[index] = list[list.length-1];
      list.pop();
      matched = true;
    }
    assert.ok(matched, 'Moved vertex: '+v.toArray().join(','));
  }
}

test('Horizon shell batches identical surfaces without deleting or moving triangles', () => {
  const before = makeSedan(horizon, { batchHorizon: false });
  const after = makeSedan(horizon);
  assert.ok(draws(before) - draws(after) >= 45);
  assertSameVertexMultiset(submittedVertices(before), submittedVertices(after));
  assert.ok(after.userData.motionRig.body.children.some(m=>m.name==='horizon-fixed-surface-batch'));
  assert.ok(!makeSedan().getObjectByName('horizon-fixed-surface-batch'));
});

test('Door, paint, glazing, lighting, named mount and rotating wheels stay independent', () => {
  const reference = makeSedan(horizon, { batchHorizon: false });
  const vehicle = makeSedan(horizon);
  const rig = vehicle.userData.motionRig;
  assert.ok(vehicle.userData.body.parent === vehicle.userData.doors.hood.group);
  assert.ok(vehicle.userData.doors.hood.group.parent === rig.body);
  assert.equal(vehicle.userData.body.material, vehicle.userData.paint);
  assert.deepEqual(vehicle.userData.body.position.toArray(), reference.userData.body.position.toArray());
  assert.equal(vehicle.getObjectByName('horizon-rear-quarter').material, vehicle.userData.paint);
  for (const [id,{group}] of Object.entries(vehicle.userData.doors)) {
    assert.ok(group.parent === rig.body, id);
    assert.equal(group.children.length,reference.userData.doors[id].group.children.length);
    if (/^(front|rear)-/.test(id)) assert.ok(group.children.some(m=>m.material?.transparent));
  }
  rig.wheels.forEach(({spin,steer},i)=>{
    assert.ok(spin.children.some(m=>m.name==='horizon-fixed-surface-batch'));
    assert.equal(spin.children.length,2);
    assert.equal(spin.parent,steer || vehicle);
    assert.deepEqual(spin.position.toArray(),reference.userData.motionRig.wheels[i].spin.position.toArray());
  });
  const {headlightLamps,brakeLights,reverseLamps,reverseMaterial} = vehicle.userData.lights;
  assert.deepEqual([headlightLamps.length,brakeLights.length,reverseLamps.length],[2,2,2]);
  updateVehicleLighting(vehicle,{brake:1,reverse:true});
  assert.ok(reverseMaterial.color.toArray().every(n=>n>1));
});


test('Horizon batches only fixed cabin surfaces and preserves every seat cushion and control mount', () => {
  const before = makeSedan(horizon, { batchHorizon: false });
  const after = makeSedan(horizon);
  const beforeCabin = before.getObjectByName('sedan-cockpit');
  const afterCabin = after.getObjectByName('sedan-cockpit');
  assert.equal(draws(beforeCabin) - draws(afterCabin), 19);
  assertSameVertexMultiset(submittedVertices(beforeCabin), submittedVertices(afterCabin));
  const seatNames = ['front-left', 'front-right', 'rear-left', 'rear-right'].map(id => 'sedan-seat-' + id);
  for (const name of seatNames) {
    const reference = before.getObjectByName(name);
    const seat = after.getObjectByName(name);
    assert.equal(seat.userData.cushion.parent, seat);
    assert.ok(after.userData.seatCushions.includes(seat.userData.cushion));
    assert.deepEqual(seat.userData.cushion.position.toArray(), reference.userData.cushion.position.toArray());
    assert.equal(seat.children.length, reference.children.length - 3);
  }
  const mountNames = ['sedan-steering-wheel', 'sedan-wheel-grip-left', 'sedan-wheel-grip-right',
    'sedan-brake-pedal', 'sedan-accelerator-pedal', 'sedan-toe-contact-brake', 'sedan-toe-contact-accelerator',
    'sedan-dome-light', 'sedan-rearview-mirror', 'sedan-gear-selector', 'horizon-status-screen'];
  for (const name of mountNames) {
    const reference = before.getObjectByName(name);
    const mount = after.getObjectByName(name);
    assert.ok(reference && mount, name);
    assert.equal(draws(mount), draws(reference), name);
    assert.deepEqual(mount.position.toArray(), reference.position.toArray(), name);
  }
  assert.ok(!makeSedan().getObjectByName('horizon-fixed-surface-batch'));
});
