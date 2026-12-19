import test from 'node:test';
import assert from 'node:assert/strict';
import {createVehicleState,stepVehicle,vehicleSpec} from '../src/world/driving.js';
import {radarDrivingData} from '../src/world/ui/radar-hud.js';
import {groundedDriveSpeedProfile} from '../src/world/game/grounded-drive-speed-profile.js';

const spec=vehicleSpec('family-sedan');
const input={throttle:1,steer:0,brake:0};
const base={vehicleId:'family-sedan',keyboardForward:true,eligible:true,driveInput:input,shift:true,
  obstacles:[],footprint:{radius:1,halfLength:1.5}};
const city=createVehicleState({x:50,z:9.55,heading:Math.PI/2});
const highway=createVehicleState({x:10.6,z:550,heading:0,speed:27});

test('Main Street normal W reaches real 50 MPH, without capping SC-9 or other roads',()=>{
 const selected=groundedDriveSpeedProfile(spec,{...base,shift:false,sceneId:'scene-neighborhood',vehicle:city});
 assert.notEqual(selected,spec);
 assert.ok(selected.acceleration>spec.acceleration);
 const busy=groundedDriveSpeedProfile(spec,{...base,sceneId:'scene-neighborhood',vehicle:city,obstacles:[{minX:58,maxX:61,minZ:9,maxZ:10}]});
 assert.equal(busy.acceleration,spec.acceleration);
 let v=city;
 for(let n=0;n<450;n++)v=stepVehicle(v,input,1/60,selected);
 assert.equal(radarDrivingData(v.speed).mph,50);
 v={...city,x:33}; let measured=0, unmodified={...v};
 for(let n=0;n<360&&v.x<=75;n++){
  const real=groundedDriveSpeedProfile(spec,{...base,shift:false,sceneId:'scene-neighborhood',vehicle:v});
  v=stepVehicle(v,input,1/60,real); unmodified=stepVehicle(unmodified,input,1/60,spec);
  measured=Math.max(measured,radarDrivingData(v.speed).mph);
 }
 assert.ok(measured>=45&&measured<=55, 'measured through-lane speed '+measured);
 assert.ok(v.speed>unmodified.speed);
 console.log('city finite lane',measured,'mph; stock at same interval',radarDrivingData(unmodified.speed).mph,'mph.');
 for(const x of [14,99,182,213,909]){
   assert.equal(groundedDriveSpeedProfile(spec,{...base,sceneId:'scene-neighborhood',vehicle:{...city,x}}),spec);
 }
});

test('I-77 Shift gets the stock sedan above real 85 MPH within the checked through segment',()=>{
 let v=highway, peak=0;
 for(let n=0;n<600&&v.z<=770;n++){
  const selected=groundedDriveSpeedProfile(spec,{...base,sceneId:'scene-corridor',vehicle:v});
  v=stepVehicle(v,input,1/60,selected);
  peak=Math.max(peak,radarDrivingData(v.speed).mph);
 }
 assert.ok(peak>=85&&peak<=88, 'actual displayed speed '+peak);
 console.log('interstate through segment',peak,'mph.');
});

test('no boost for unknown or blocked lanes, turns, brake, reverse, mission, or different vehicles',()=>{
 const frame={...base,sceneId:'scene-corridor',vehicle:highway};
 for(const patch of [
   {shift:false},{keyboardForward:false},{eligible:false},{vehicleId:'sports-coupe'},
   {obstacles:null},{obstacles:[{minX:9,maxX:11,minZ:582,maxZ:586}]},
   {driveInput:{...input,steer:.2}},{driveInput:{...input,brake:.2}},
   {vehicle:{...highway,x:2.6}},{vehicle:{...highway,z:525}},
   {vehicle:{...highway,heading:.2}},{vehicle:{...highway,speed:-2}},
 ]){
   assert.equal(groundedDriveSpeedProfile(spec,{...frame,...patch}),spec);
 }
});
