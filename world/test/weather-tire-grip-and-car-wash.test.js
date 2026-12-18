import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createVehicleState, resolveVehicleFootprint, stepVehicle, VAN_SPEC } from '../src/world/driving.js';
import { applyCarDetail, burnFuel, detailQuote, PALMETTO_DETAIL_PRICE, readVehicleFinish,
  recordVehicleFinish } from '../src/world/garage.js';
import { createCareerSave, readSaveSlots, writeSave } from '../src/world/save.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { applyOwnedVehicleFinish, advanceVehicleWipers, vehicleWiperSnapshot } from '../src/world/game/vehicle-weather-finish.js';
import { buildPalmettoCarWash, canUsePalmettoWash, PALMETTO_CAR_WASH } from '../src/world/game/palmetto-car-wash.js';
import { vehicleWeatherExposure, wetRoadTireResponse } from '../src/world/game/wet-road-driving.js';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { CHESTER_HOUSE_SETBACK } from '../src/world/life/chester-property-layout.js';

const makeSave=()=>createCareerSave({profile:{id:'wet-gloss-qa',name:'QA',careerId:'producer',cash:115}}).save;
const row=(save,id='family-sedan')=>save.world.garage.vehicles.find(v=>v.id===id);
function realVehicle(id) {
  const dom=installDom();
  try { return buildVehicle(id); } finally { dom.restore(); }
}
const drive=(state, input, steps, spec=VAN_SPEC)=>{
  for(let i=0;i<steps;i++)state=stepVehicle(state,input,1/60,spec);
  return state;
};

test('wet-road response affects hard high-speed steering and stop distance, not crawling or ordinary route math',()=>{
  assert.deepEqual(wetRoadTireResponse(.95,4,{brake:1,steer:1}),{braking:1,lateral:1});
  assert.deepEqual(wetRoadTireResponse(.95,25,{brake:1,steer:1,sheltered:true}),{braking:1,lateral:1});
  const neutral=stepVehicle(createVehicleState({speed:19}),{steer:.08,throttle:1});
  assert.deepEqual(stepVehicle(createVehicleState({speed:19}),{steer:.08,throttle:1,wetness:.82}),neutral);
  const dirty=wetRoadTireResponse(.95,25,{brake:1,steer:1});
  assert.ok(dirty.braking < .8 && dirty.braking > .7);
  assert.ok(dirty.lateral < .9 && dirty.lateral > .75);
  const beginning=createVehicleState({speed:24});
  const dry=drive(beginning,{brake:1},120), wet=drive(beginning,{brake:1,wetness:.91},120);
  assert.equal(wet.speed,0); assert.equal(dry.speed,0);
  assert.ok(wet.distance>dry.distance*1.12,'wet full stop can extend the same braking distance');
  const dryTurn=drive(beginning,{steer:.9,throttle:.45},19);
  const wetTurn=drive(beginning,{steer:.9,throttle:.45,wetness:.91},19);
  assert.ok(wetTurn.heading < dryTurn.heading*.93);
  assert.deepEqual(drive(beginning,{steer:.9,throttle:.45,wetness:0},19),dryTurn);
});

test('old slots stay clean; road dust and impact scuffs persist; one paid detail touches neither fuel nor condition',()=>{
  const old=makeSave(),od=row(old);
  assert.deepEqual(readVehicleFinish(od),{dust:0,scratches:0});
  assert.equal(recordVehicleFinish(old,'loaner-unknown',{meters:60}),null);
  const dusty=recordVehicleFinish(burnFuel(old,'family-sedan',100),'family-sedan',{meters:100,wetness:0});
  const damaged=recordVehicleFinish(dusty,'family-sedan',{impact:10});
  const before=row(damaged);
  assert.deepEqual(readVehicleFinish(before),{dust:.15,scratches:.227});
  assert.ok(readVehicleFinish(row(recordVehicleFinish(old,'family-sedan',{meters:100,wetness:.8}))).dust < .15);
  assert.equal(detailQuote(before),PALMETTO_DETAIL_PRICE);
  const wallet=old.profile.cash;
  const detail=applyCarDetail(damaged,'family-sedan',18);
  assert.ok(detail.ok);
  assert.equal(detail.save.profile.cash,wallet-PALMETTO_DETAIL_PRICE);
  assert.equal(row(detail.save).condition,before.condition);
  assert.equal(row(detail.save).fuel,before.fuel);
  assert.deepEqual(readVehicleFinish(row(detail.save)),{dust:0,scratches:0});
  assert.equal(applyCarDetail(detail.save,'family-sedan').ok,false);
  const denied=applyCarDetail({...damaged,profile:{...damaged.profile,cash:3}},'family-sedan');
  assert.equal(denied.ok,false);
  assert.equal(denied.save.profile.cash,3);
  const mem=new Map(),storage={getItem:key=>mem.get(key),setItem:(key,v)=>mem.set(key,v)};
  assert.ok(writeSave(damaged,storage).ok);
  assert.deepEqual(readVehicleFinish(row(readSaveSlots(storage).saves[0])),{dust:.15,scratches:.227});
});

test('sedan and van windshield pivots sweep in measured rain then exactly re-park; no mesh is allocated',()=>{
  for(const id of ['family-sedan','cargo-van']){
    const mesh=realVehicle(id),prefix=id==='cargo-van'?'van':'sedan';
    const left=mesh.getObjectByName(prefix+'-wiper-left');
    const parked=left.quaternion.clone();
    const original=mesh.getObjectByName(prefix+'-wipers').children;
    assert.equal(original.length,2);
    for(let i=0;i<25;i++) advanceVehicleWipers(mesh,{rain:.7,delta:1/60});
    assert.ok(vehicleWiperSnapshot(mesh).blades.some(angle=>angle>.45));
    assert.ok(Math.abs(left.quaternion.dot(parked))<.999);
    for(let i=0;i<65;i++) advanceVehicleWipers(mesh,{rain:0,delta:1/60});
    assert.deepEqual(vehicleWiperSnapshot(mesh),{active:false,phase:0,blades:[0,0]});
    assert.deepEqual(left.quaternion.toArray(),parked.toArray());
    assert.equal(mesh.getObjectByName(prefix+'-wipers').children,original);
  }
});

test('dirty paint looks matte and carries visible raster scuffs; detailing restores the original paint and coat',()=>{
  const mesh=realVehicle('family-sedan'),mat=mesh.userData.paint;
  const paint='#d58a2a';
  applyOwnedVehicleFinish(mesh,{},paint);
  const pristine={coat:mat.clearcoat,roughness:mat.roughness,color:mat.color.getHexString()};
  applyOwnedVehicleFinish(mesh,{finish:{dust:.75,scratches:.5}},paint);
  assert.ok(mat.clearcoat < pristine.coat*.55);
  assert.ok(mat.roughness>pristine.roughness+.25);
  assert.notEqual(mat.color.getHexString(),pristine.color);
  const texture=mat.map;
  assert.equal(texture.image.width,64);
  assert.ok(texture.image.data.some(n=>n<255));
  applyOwnedVehicleFinish(mesh,{finish:{dust:0,scratches:0}},paint);
  assert.deepEqual({coat:mat.clearcoat,roughness:mat.roughness,color:mat.color.getHexString()},pristine);
  assert.equal(texture.image.data.every(n=>n===255),true,'no visible scratch remains');
  let released=0;
  texture.addEventListener('dispose',()=>released++);
  mat.dispose();
  assert.equal(released,1);
});

test('Palmetto is paved from SC-9 with traversable vehicle clearance and covered stop, in both Chester frames',()=>{
  const root=new THREE.Group();
  const facility=buildPalmettoCarWash(root,{mobile:true});
  const {site}=facility;
  assert.equal(site,PALMETTO_CAR_WASH);
  const bay={x:site.x,z:site.z,heading:0,speed:0};
  for(let z=site.entrance.z;z<site.z+5;z+=.25){
    const path={...bay,z};
    const resolved=resolveVehicleFootprint(path,facility.colliders,{radius:1.18,halfLength:1.3});
    assert.equal(Math.hypot(path.x-resolved.x,path.z-resolved.z),0);
    assert.ok(facility.grounds.some(a=>z>=a.minZ&&z<=a.maxZ&&path.x>=a.minX&&path.x<=a.maxX));
  }
  assert.equal(canUsePalmettoWash(site,bay,{driving:true}),true);
  assert.equal(canUsePalmettoWash(site,{...bay,speed:1},{driving:true}),false);
  assert.equal(canUsePalmettoWash(site,{...bay,z:site.entrance.z},{driving:true}),false);
  assert.equal(vehicleWeatherExposure({weatherExclusions:[facility.roof]},'scene-neighborhood',bay),false);
  assert.equal(vehicleWeatherExposure({weatherExclusions:[facility.roof]},'scene-neighborhood',site.entrance),true);
  facility.pulse(false);facility.update(.1);
  assert.equal(root.getObjectByName('palmetto-wash-spray'),undefined);
  const home=buildConnectedChester({settings:{mobile:true}}),street=buildConnectedChester({settings:{mobile:true},streetFrame:true});
  assert.equal(street.carWash.z,site.z);
  assert.equal(home.carWash.z,site.z+CHESTER_HOUSE_SETBACK);
  assert.equal(home.carWash.entrance.z,site.entrance.z+CHESTER_HOUSE_SETBACK);
  assert.equal(vehicleWeatherExposure(home,'scene-family-home',home.carWash),false);
});

test('the real Chester session drives into Palmetto and one held ACT charges once and restores the coat',()=>{
  const dom=installDom();
  let save=makeSave();
  save.world.entry.stage='chester';
  save.world.entry.starterGaragePending=false;
  save.world.hour=2.4;
  row(save).finish={dust:.48,scratches:.36};
  const initialCash=save.profile.cash;
  let washes=0;
  const harness=createHeadlessSession({dom,save,callbacks:{
    onVehicle({finishVehicleId,meters,roadWetness}) {
      save=recordVehicleFinish(save,finishVehicleId,{meters,wetness:roadWetness})||save;
      return save;
    },
    onCarDetail() {
      const access=harness.session.carWashContext();
      if(!access) return {ok:false};
      const result=applyCarDetail(save,access.vehicleId);
      if(result.ok) { washes++; save=result.save; }
      return result;
    },
  }});
  const {session,hud,prompts}=harness;
  const tick=()=>session.debugTick(.05);
  try {
    const {x,z}=PALMETTO_CAR_WASH;
    session.start('free-roam');
    session.enterScene('scene-neighborhood',{spawn:{x:x-1.6,z:z-11,heading:0}});
    session.debugSetVan(x,z-11,0);
    session.debugEnterVehicle('driver');
    session.debugSetHour(2.4);
    for(let i=0;i<60;i++)tick();
    assert.ok(session.debugDriveState().canDrive);
    assert.equal(session.debugVehicleWeather().wipers.active,true);
    assert.equal(session.carWashContext(),null,'the approach does not offer remote detailing');
    hud.touchState.y=-1;
    for(let i=0;i<350&&session.debugDriveState().z<z-2.6;i++)tick();
    hud.touchState.y=0;hud.touchState.brake=true;
    for(let i=0;i<35&&session.debugDriveState().speed>.24;i++)tick();
    hud.touchState.brake=false;
    for(let i=0;i<35;i++)tick();
    assert.match(prompts.at(-1),/wash & detail at Palmetto/);
    assert.equal(session.debugVehicleWeather().wipers.active,false);
    const oldCoat=session.debugVehicleWeather().clearcoat;
    hud.touchState.interact=true;
    for(let i=0;i<16;i++)tick();
    assert.equal(washes,1);
    assert.equal(save.profile.cash,initialCash-PALMETTO_DETAIL_PRICE);
    assert.deepEqual(session.debugVehicleWeather().finish,{dust:0,scratches:0});
    assert.ok(session.debugVehicleWeather().clearcoat>oldCoat);
  } finally { session.destroy();dom.restore(); }
});
