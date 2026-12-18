import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {installDom} from './fixtures/headless-dom.js';
import {createHeadlessSession} from './fixtures/world-session.js';
import {createCareerSave,readSaveSlots,writeSave} from '../src/world/save.js';
import {chooseVehicle,motorsCollectionOffer} from '../src/world/entry.js';
import {canPurchase,canSell,dealershipStock,purchaseVehicle} from '../src/world/dealership.js';
import {buildVehicle} from '../src/world/game/vehicle-factory.js';
import {vehicleConfig} from '../src/world/game/vehicle-config.js';
import {MOTORS_ID,MOTORS_IDS} from '../src/world/game/motors-archetypes.js';
import {createVehicleState,stepVehicle,vehicleSpec} from '../src/world/driving.js';

const dom=installDom();
after(()=>dom.restore());
const save=(cash=1e6,level=1)=> {
  const s=createCareerSave({profile:{id:'motor-qa',name:'Motor QA',careerId:'driver',cash}}).save;
  return {...s,progress:{...s.progress,level}};
};

test('all seven bodies built by the same production factory are distinct, low-cost and drivable',()=>{
  const dimensions=new Set(), skins=new Set(), telemetry=new Set();
  for(const id of MOTORS_IDS){
    const c=vehicleConfig(id),mesh=buildVehicle(id);
    assert.equal(mesh.userData.vehicleId,id);
    assert.equal(mesh.userData.seats.length,c.seats.length);
    assert.equal(mesh.userData.motorsClass,c.motors);
    assert.ok(mesh.userData.wheelGrips?.left&&mesh.userData.wheelGrips?.right,id);
    const kit=mesh.getObjectByName(`motors-${c.motors.skin}-signature`);
    assert.ok(kit,id);
    let count=0;kit.traverse(node=>{if(node.isMesh)count++;});
    assert.ok(count>=2&&count<=10,`${id}: ${count} trim draw calls`);
    dimensions.add(Object.values(c.dimensions).map(n=>n.toFixed(3)).join('/'));
    skins.add(c.motors.skin);
    let s=createVehicleState();
    for(let n=0;n<120;n++)s=stepVehicle(s,{throttle:1,steer:.3},1/60,vehicleSpec(id));
    telemetry.add(s.speed.toFixed(3)+'/'+s.heading.toFixed(3));
    assert.ok(s.speed>4&&s.distance>6,id);
    const box=new THREE.Box3().setFromObject(mesh);
    assert.ok(Number.isFinite(box.max.y)&&box.max.y<3.4,id);
  }
  assert.equal(dimensions.size,7);
  assert.equal(skins.size,7);
  assert.equal(telemetry.size,7);
  assert.equal(vehicleConfig(MOTORS_ID.HAULER).seats.length,6);
  assert.ok(buildVehicle(MOTORS_ID.HAULER).getObjectByName('suv-seat-third-right'));
  assert.equal(buildVehicle(MOTORS_ID.HAULER).userData.seatCushions.length,6);
  assert.equal(vehicleConfig(MOTORS_ID.STING).seats.length,1);
  assert.equal(buildVehicle(MOTORS_ID.STING).userData.seatCushions.length,1);
  assert.equal(buildVehicle(MOTORS_ID.STING).userData.motionRig.wheels.length,2);
  assert.equal(buildVehicle(MOTORS_ID.STING).userData.lights.indicators.length,4);
  assert.ok(vehicleConfig(MOTORS_ID.SLIDE).motors.driftCeiling>Math.max(...MOTORS_IDS.filter(id=>id!==MOTORS_ID.SLIDE).map(id=>vehicleConfig(id).motors.driftCeiling)));
});

test('Coupe 808 is a one-time starter choice without resale farming; the Sonata is gated',()=>{
  const s=save(1e6);
  assert.equal(motorsCollectionOffer(s,MOTORS_ID.COUPE).starter,true);
  const first=chooseVehicle(s,MOTORS_ID.COUPE,{purchase:true,at:20});
  assert.equal(first.ok,true);
  assert.equal(first.cost,0);
  assert.equal(first.save.world.garage.activeVehicleId,MOTORS_ID.COUPE);
  assert.equal(first.save.world.garage.motorsStarterAwarded,true);
  assert.equal(canSell(first.save,MOTORS_ID.COUPE).ok,false);
  assert.equal(chooseVehicle(s,MOTORS_ID.SONATA,{purchase:true}).ok,false);
  assert.match(canPurchase(s,MOTORS_ID.SONATA).reason,/Rank 6/);
  assert.match(dealershipStock(s).find(row=>row.id===MOTORS_ID.SONATA).purchaseReason,/Rank 6/);
  assert.equal(canPurchase(save(1e6,6),MOTORS_ID.SONATA).ok,true);
});

test('owning the whole collection preserves old cars and the exact saved selection on Continue',()=>{
  let s=save(1e6,6);
  const old=s.world.garage.vehicles[0];
  for(const id of MOTORS_IDS){const result=purchaseVehicle(s,id);assert.ok(result,id);s=result.save;}
  assert.deepEqual(s.world.garage.vehicles[0],old);
  assert.equal(s.world.garage.vehicles.length,8);
  s=chooseVehicle(s,MOTORS_ID.SONATA).save;
  assert.equal(s.world.garage.activeVehicleId,MOTORS_ID.SONATA);
  const memory=new Map(),storage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)};
  assert.equal(writeSave(s,storage).ok,true);
  const restored=readSaveSlots(storage).saves[0];
  assert.equal(restored.world.garage.activeVehicleId,MOTORS_ID.SONATA);
  assert.deepEqual(restored.world.garage.vehicles,s.world.garage.vehicles);
});

test('all seven owned models can be seated and driven through the real world session',()=>{
  let s=save(1e6,6);
  for(const id of MOTORS_IDS)s=purchaseVehicle(s,id).save;
  const {session,hud}=createHeadlessSession({dom,save:s});
  try{
    session.start('free-roam');
    for(const id of MOTORS_IDS){
      hud.touchState.y=0;
      session.debugSetVan(-38,-96.5,Math.PI/2);
      assert.ok(session.debugSetVehicleType(id).ok,id);
      assert.equal(session.debugEnterVehicle().mode,'vehicle',id);
      for(let i=0;i<35;i++)session.debugTick(1/60);
      hud.touchState.y=-1;
      for(let i=0;i<44;i++)session.debugTick(1/60);
      assert.equal(session.debugVehicle().id,id);
      assert.ok(session.debugState.van.speed>.4,`${id} : ${session.debugState.van.speed}`);
    }
  }finally{session.destroy();}
});
