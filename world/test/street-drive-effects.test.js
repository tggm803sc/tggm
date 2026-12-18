import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStreetDriveEffects, STREET_DRIVE_BUDGET, streetEngineFrame } from '../src/world/game/street-drive-effects.js';
import { vehicleCameraPose } from '../src/world/game/vehicle-camera.js';
import { vehicleAudioState } from '../src/world/game/vehicle-audio.js';
import { VEHICLE_TYPES, vehicleConfig } from '../src/world/game/vehicle-config.js';

const config=vehicleConfig(VEHICLE_TYPES.FAMILY_SEDAN);
const track=()=>({ delta:1/30, state:{ x:2, z:0, heading:0, speed:11 }, config,
  active:true, enabled:true, throttle:.85, drift:.7, sampleSurface:()=>.18 });

test('engine RPM climbs, falls at loaded shift and uses distinct class profiles',()=>{
  const rev=speed=>streetEngineFrame({ speed, throttle:.8, config, previousGear:1 });
  const step=config.tuning.maxSpeed;
  assert.equal(rev(step*.17).gear,1);
  assert.ok(rev(step*.17).rpm > rev(step*.09).rpm);
  assert.equal(rev(step*.23).gear,2);
  assert.equal(rev(step*.23).upshift,true);
  assert.ok(rev(step*.23).rpm < rev(step*.19).rpm);
  assert.equal(streetEngineFrame({config, speed:step*.175,previousGear:2}).gear,2,'hysteresis stops gear chatter');
  assert.equal(streetEngineFrame({config, speed:-4}).gear,-1);
  assert.ok(streetEngineFrame({config:vehicleConfig(VEHICLE_TYPES.MOTORCYCLE)}).engineConfig.redlineRpm >
    streetEngineFrame({config:vehicleConfig(VEHICLE_TYPES.CARGO_VAN)}).engineConfig.redlineRpm);
  const output=rev(step*.23);
  assert.equal(vehicleAudioState({rpm:output.rpm,slip:.7,speed:11},output.engineConfig).engine.rpm,output.rpm);
});

test('desktop drift attaches two bounded batches on the sampled road, then fades and releases',()=>{
  const scene=new THREE.Scene(),fx=createStreetDriveEffects(scene), params=track();
  fx.update(params);
  assert.equal(scene.children.length,0,'a fresh idle pool has no GPU work');
  for(let i=1;i<80;i++) { params.state.z=i*.38; fx.update(params); }
  const marks=scene.getObjectByName('street-drive-tire-marks');
  const smoke=scene.getObjectByName('street-drive-tire-smoke');
  assert.equal(scene.children.length,2);
  assert.equal(marks.geometry.attributes.position.count,STREET_DRIVE_BUDGET.marks*4);
  assert.equal(smoke.geometry.attributes.position.count,STREET_DRIVE_BUDGET.smoke);
  assert.ok(marks.geometry.attributes.opacity.array.some(a=>a>.15));
  assert.ok(smoke.geometry.attributes.opacity.array.some(a=>a>.05));
  assert.ok([...marks.geometry.attributes.position.array].filter((_,i)=>i%3===1)
    .every(y=>y===0||Math.abs(y-.204)<1e-5),'the strips ride the road, not the body or sky');
  for(let i=0;i<180;i++) fx.update({...params,drift:0});
  assert.equal(marks.visible,false);
  assert.equal(smoke.visible,false);
  let released=0;
  marks.geometry.addEventListener('dispose',()=>released++);
  smoke.material.addEventListener('dispose',()=>released++);
  fx.dispose();
  assert.equal(scene.children.length,0);
  assert.equal(released,2);
  fx.dispose();
  assert.equal(released,2,'scene teardown is idempotent');
});

test('no skid marks across a scene teleport, grade discontinuity or absent contact surface',()=>{
  const scene=new THREE.Scene(),fx=createStreetDriveEffects(scene), params=track();
  fx.update(params);
  fx.update({...params,state:{...params.state,z:80}});
  fx.update({...params,state:{...params.state,z:80.5},sampleSurface:()=>.55});
  fx.update({...params,state:{...params.state,z:81},sampleSurface:()=>undefined});
  fx.update({...params,state:{...params.state,z:81.5}});
  assert.equal(scene.children.length,0);
  fx.dispose();
});

test('one loaded upshift creates a short visible exhaust pop, not a constant glow',()=>{
  const scene=new THREE.Scene(),fx=createStreetDriveEffects(scene), params=track();
  params.drift=0;
  const maximum=config.tuning.maxSpeed;
  params.state.speed=maximum*.14;
  assert.equal(fx.update(params).audio.exhaustPop,false);
  params.state.speed=maximum*.23;
  assert.equal(fx.update(params).audio.exhaustPop,true);
  const pop=scene.getObjectByName('street-drive-exhaust-pop');
  assert.ok(pop.visible);
  assert.equal(pop.count,2);
  assert.equal(fx.update(params).audio.exhaustPop,false);
  for(let i=0;i<8;i++) fx.update(params);
  assert.equal(pop.visible,false);
  fx.dispose();
});

test('Mobile Low, Reduced Motion and disabled defaults allocate no particles; no shake leaks',()=>{
  const scene=new THREE.Scene(),fx=createStreetDriveEffects(scene), params=track();
  const maximum=config.tuning.maxSpeed;
  for(const opt of [{mobileLow:true},{reducedMotion:true},{enabled:false},{cameraShake:false}]) {
    params.state.z=0;
    fx.reset();
    for(let i=0;i<12;i++) {
      params.state.z=i*.41;params.state.speed=maximum*(i<3?.13:.24);
      const out=fx.update({...params,...opt,boost:.7});
      assert.equal(out.camera.shake,0);
      if(!('cameraShake' in opt)) assert.equal(scene.children.length,0);
      assert.ok(out.audio.rpm>0);
    }
  }
  fx.dispose();
});

test('opt-in chased boost widens the lens and stays bounded without moving the camera position',()=>{
  const params={van:{x:4,z:2,heading:0},speed:12,time:1.14,mode:'chase',profile:config.camera};
  const original=vehicleCameraPose(params);
  const kick=vehicleCameraPose({...params,speedFeel:{fov:4,shake:1}});
  assert.ok(kick.fov>original.fov && kick.fov<=88);
  assert.deepEqual(kick.position,original.position);
  assert.ok(Math.abs(kick.roll-original.roll)<=.012);
  const accessible={...params,reducedMotion:true};
  assert.deepEqual(vehicleCameraPose({...accessible,speedFeel:{fov:4,shake:1}}),vehicleCameraPose(accessible));
  for(const mode of ['cockpit','driver','hood','cinematic','rear']) {
    assert.deepEqual(vehicleCameraPose({...params,mode,speedFeel:{fov:4,shake:1}}),vehicleCameraPose({...params,mode}));
  }
});
