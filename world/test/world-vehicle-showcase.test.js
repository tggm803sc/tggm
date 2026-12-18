import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { VEHICLE_IDS } from '../src/world/game/vehicle-config.js';
import { closeVehicleDoor, openVehicleDoor, updateVehicleDoors, vehicleDoorState } from '../src/world/game/vehicle-doors.js';
import { updateVehicleShowcase } from '../src/world/game/vehicle-showcase.js';
import { installDom } from './fixtures/headless-dom.js';

const dom=installDom();
after(()=>dom.restore());

function step(mesh,bass=0,enabled=true){
 for(let i=0;i<6;i++){
  updateVehicleDoors(mesh,.1);
  updateVehicleShowcase(mesh,{dt:.1,bass,enabled});
 }
}

test('production vehicle factory assembles real pitch-hinged cargo and engine panels',()=>{
 for(const id of VEHICLE_IDS){
  const mesh=buildVehicle(id);
  assert.ok(mesh);
  if(id==='motorcycle'||id==='vm-bike-sting'){
   assert.equal(openVehicleDoor(mesh,'trunk'),false);
   assert.equal(updateVehicleShowcase(mesh,{dt:.1,bass:1}),false);
   continue;
  }
  assert.ok(mesh.getObjectByName('cockpit-rim-stitch'),id);
  const rig=mesh.userData.showcase;
  const {hood,trunk}=mesh.userData.doors;
  assert.ok(hood?.group.children.length&&trunk?.group.children.length,id);
  assert.ok(rig.engine.getObjectByName('engine-short-block').isMesh,id);
  assert.equal(rig.engine.visible,false,id);
  assert.equal(rig.subwoofer.group.visible,false,id);
  assert.ok(openVehicleDoor(mesh,'hood'));
  assert.ok(openVehicleDoor(mesh,'trunk'));
  step(mesh,1);
  assert.equal(vehicleDoorState(mesh).hood.open,1,id);
  assert.equal(vehicleDoorState(mesh).trunk.open,1,id);
  assert.ok(Math.abs(hood.group.rotation.x)>.5&&hood.group.rotation.y===0,id);
  assert.ok(Math.abs(trunk.group.rotation.x)>.5&&trunk.group.rotation.y===0,id);
  mesh.updateWorldMatrix(true,true);
  const bounds=new THREE.Box3().setFromObject(rig.engine);
  assert.ok(bounds.min.y>0&&bounds.max.y<2.75,id);
  assert.ok(rig.engine.visible&&rig.subwoofer.group.visible,id);
  assert.equal(rig.subwoofer.cones.length,2,id);
  assert.ok(rig.subwoofer.cones.every(cone=>cone.position.z<rig.coneRest),id);
  step(mesh,40,false);
  assert.ok(rig.subwoofer.group.visible,id);
  assert.ok(rig.subwoofer.cones.every(cone=>cone.position.z===rig.coneRest),id);
  closeVehicleDoor(mesh,'hood');closeVehicleDoor(mesh,'trunk');
  step(mesh,NaN);
  assert.equal(vehicleDoorState(mesh).hood.open,0,id);
  assert.equal(vehicleDoorState(mesh).trunk.open,0,id);
  assert.ok(!rig.engine.visible&&!rig.subwoofer.group.visible,id);
  assert.ok(rig.subwoofer.cones.every(cone=>Number.isFinite(cone.position.z)),id);
 }
});

test('side doors still yaw without moving trunk or dashboard',()=>{
 const mesh=buildVehicle('performance-sedan');
 const {doors,dashboard}=mesh.userData;
 assert.equal(mesh.userData.doorCount,4);
 const before=dashboard.position.clone();
 assert.equal(openVehicleDoor(mesh,'front-left'),true);
 step(mesh);
 assert.notEqual(doors['front-left'].group.rotation.y,0);
 assert.equal(doors['front-left'].group.rotation.x,0);
 assert.equal(doors.trunk.group.rotation.x,0);
 assert.ok(dashboard.position.equals(before));
});
