import test from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleState, resolveVehicleFootprint, stepVehicle, vehicleSpec } from '../src/world/driving.js';
import { VEHICLE_TYPES } from '../src/world/game/vehicle-config.js';
import { gameplayPad, PAD } from '../src/world/game/controller.js';
import { canStreetDrift, createStreetDriveState, streetTravelUpperBound, streetVehicleProfile } from '../src/world/game/vehicle-street-handling.js';

const near=(a,b,tolerance=1e-8)=>assert(Math.abs(a-b)<=tolerance,`${a} vs ${b}`);
const classes=Object.values(VEHICLE_TYPES);
const frames=(n,fn)=>{for(let i=0;i<n;i++)fn(i);};
const plain=({street,...state})=>state;
test('street-capable driver retains exact stock routing, parking and braking if assists are not used',()=>{
 for(const id of classes){
  const spec=vehicleSpec(id),profile=streetVehicleProfile(id);
  let stock=createVehicleState(),street=createVehicleState();
  frames(210,n=>{
   const input=n<70?{throttle:1,steer:.4}:n<130?{brake:1,steer:-.25}:n<180?{throttle:-.5,steer:.30}:{steer:1};
   stock=stepVehicle(stock,input,1/60,spec);
   street=stepVehicle(street,{...input,street:{profile}},1/60,spec);
   assert.deepEqual(plain(street),stock,id);
  });
 }
});
test('deliberate forward drift lags the nose, preserves bounded slip, and cleanly recovers',()=>{
 for(const id of classes){
  const spec=vehicleSpec(id),profile=streetVehicleProfile(id);
  let start=createVehicleState({speed:13,heading:.2}),car=start,plainCar=start;
  assert.equal(canStreetDrift(createVehicleState({speed:2}),{steer:.7,throttle:1},profile),false);
  assert.equal(canStreetDrift(start,{steer:.03,throttle:1},profile),false);
  assert.equal(canStreetDrift(start,{steer:.7,throttle:1},profile),true);
  let lowestSlip=0;
  frames(50,()=>{
   const old=car;
   car=stepVehicle(car,{throttle:.69,steer:.68,street:{profile,drift:true}},1/60,spec);
   plainCar=stepVehicle(plainCar,{throttle:.69,steer:.68},1/60,spec);
   const path=Math.atan2(car.x-old.x,car.z-old.z);
   near(Math.atan2(Math.sin(path-car.heading),Math.cos(path-car.heading)),car.street.slip);
   assert(Math.abs(car.street.slip)<=profile.slipLimit,id);
   assert(Math.abs(car.heading-old.heading)<.22,'No spin on a normal street input');
   lowestSlip=Math.min(lowestSlip,car.street.slip);
  });
  assert(lowestSlip<-.075,id+' must really slide');
  assert(car.heading>plainCar.heading,'Nose rotates quicker while drift is intentionally held');
  assert.notEqual(car.x,plainCar.x);
  frames(70,()=>{car=stepVehicle(car,{throttle:.25,street:{profile}},1/60,spec);});
  assert.equal(car.street.drift,0,id);
  assert.equal(car.street.slip,0,id);
 }
});
test('Shift boost adds finite, class-tuned acceleration; braking, reverse and holding boost cannot refill it',()=>{
 for(const id of classes){
  const profile=streetVehicleProfile(id),spec=vehicleSpec(id);
  let stock=createVehicleState({speed:12}),car=stock;
  frames(22,()=>{
   stock=stepVehicle(stock,{throttle:1},1/60,spec);
   car=stepVehicle(car,{throttle:1,street:{profile,boost:true}},1/60,spec);
  });
  assert(car.speed>stock.speed+1,id);
  assert(car.street.boosting);
  assert(car.street.charge<profile.boostSeconds);
  const braked=stepVehicle(car,{throttle:1,brake:1,street:{profile,boost:true}},1/60,spec);
  assert.equal(braked.street.boosting,false);
  near(braked.street.charge,car.street.charge);
  frames(240,()=>{car=stepVehicle(car,{throttle:1,street:{profile,boost:true}},1/60,spec);});
  assert.equal(car.street.boosting,false);
  near(car.street.charge,0);
  frames(300,()=>{car=stepVehicle({...car,speed:0},{throttle:-1,street:{profile,boost:true}},1/60,spec);});
  near(car.street.charge,0);
  assert(car.speed<0);
  frames(480,()=>{car=stepVehicle({...car,speed:0},{street:{profile}},1/60,spec);});
  assert(car.street.charge>0&&car.street.charge<=profile.boostSeconds);
 }
});
test('overspeed sheds smoothly on release and drift collision damps lateral correction',()=>{
 const spec=vehicleSpec('sports-coupe'),profile=streetVehicleProfile('sports-coupe');
 const fast=createVehicleState({speed:spec.maxSpeed+3,street:{...createStreetDriveState(profile),overboost:true}});
 const next=stepVehicle(fast,{throttle:1,street:{profile}},1/60,spec);
 assert(next.speed>spec.maxSpeed);
 assert(fast.speed-next.speed<.1);
 const worn={...spec,maxSpeed:18};
 assert.equal(stepVehicle({...fast,street:createStreetDriveState(profile)},{throttle:1,street:{profile}},1/60,worn).speed,18,
  'A stock cap never inherits overspeed from a damaged/limited vehicle.');

 const before=createVehicleState({heading:0,x:.50,z:0,speed:14,street:{...createStreetDriveState(profile),drift:.9,slip:.28}});
 const hit=resolveVehicleFootprint(before,[{minX:1.1,maxX:3,minZ:-5,maxZ:5}],{radius:.96,halfLength:1.1});
 assert(hit.impact>0,'sideslip into the wall should count as collision even with nose parallel');
 assert(hit.x<=.15&&hit.street.slip<before.street.slip*.25&&hit.street.drift<.3);
 const envelope=streetTravelUpperBound(fast,spec,.1,profile);
 const faster=stepVehicle(fast,{throttle:1,street:{profile,boost:true}},.1,spec);
 assert(Math.hypot(faster.x-fast.x,faster.z-fast.z)<=envelope);
});
test('downhill-size frame still bounds drift yaw, and boost drain follows wall time instead of ticks',()=>{
 for(const id of classes){
  const spec=vehicleSpec(id),profile=streetVehicleProfile(id);
  let slow=createVehicleState({speed:13}),fast=slow;
  frames(36,()=>{fast=stepVehicle(fast,{throttle:1,street:{profile,boost:true}},1/60,spec);});
  frames(6,()=>{slow=stepVehicle(slow,{throttle:1,street:{profile,boost:true}},.1,spec);});
  near(fast.street.charge,slow.street.charge);
  const initial=createVehicleState({speed:spec.maxSpeed,steer:spec.maxSteer});
  const turning=stepVehicle(initial,{throttle:1,steer:1,street:{profile,boost:true,drift:true}},.1,spec);
  assert.equal(turning.street.boosting,false,id+' cannot stack assist modes');
  assert(Math.abs(turning.heading-initial.heading)<=.3150001,id+' has bounded turn rate even on a large tick.');
 }
});
test('standard pad RB exposes boost independently of handbrake, sprint, brake and gas',()=>{
 const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
 buttons[PAD.RB]={pressed:true,value:1}; buttons[PAD.RT]={pressed:true,value:.7};
 const sampled=gameplayPad({buttons});
 assert.equal(sampled.boost,true);
 assert.equal(sampled.accelerate,.7);assert.equal(sampled.handbrake,false);assert.equal(sampled.sprint,false);
 assert.equal(sampled.brake,0);
 assert.equal(gameplayPad(null).boost,false);
});
