import assert from 'node:assert/strict';
import test,{after} from 'node:test';
import { Vector3 } from 'three';
import { animateVanControls } from '../src/world/game/meshes.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { vehicleCameraBlend, vehicleCameraPose } from '../src/world/game/vehicle-camera.js';
import { updateVehicleLighting } from '../src/world/game/vehicle-lighting.js';
import { installDom } from './fixtures/headless-dom.js';
const dom=installDom();
after(()=>dom.restore());

const delta = 1 / 60;
const roadPosition = { x: 1.26, z: 17.4, heading: .34 };
const mount = wheel => wheel.mount || wheel.steer || wheel.spin;
const types = ['family-sedan', 'cargo-van', 'sports-coupe', 'suv'];
const angleClose = (a, b) => Math.abs(a-b) < 1e-8;

test('real car and van rigs spin all four wheels once, and front inner wheel steers tighter', () => {
  for (const id of types) {
    const car = buildVehicle(id);
    const data = car.userData;
    assert.equal(data.motionRig.wheels.length,4,id);
    const ped = { steer: 0, speed: 6, throttle: .6, brake: 0, dt: delta, roadPosition };
    animateVanControls(car,ped);
    data.updateInstruments(car,{ ...ped, motionManaged:true });
    // Once, at the world rolling radius (not twice in the cluster or once per axle).
    const want = ped.speed * delta / data.motionRig.wheelRadius;
    for (const wheel of data.motionRig.wheels) assert.ok(angleClose(wheel.spin.rotation.x, want),id);
    for (let i=0;i<36;i++) animateVanControls(car,{...ped,steer:.8});
    const front = data.motionRig.wheels.filter(wheel=>wheel.steer).sort((a,b)=>mount(a).position.x-mount(b).position.x);
    const rear = data.motionRig.wheels.filter(wheel=>!wheel.steer).sort((a,b)=>mount(a).position.x-mount(b).position.x);
    assert.equal(front.length,2,id);
    assert.ok(front[1].steer.rotation.y > front[0].steer.rotation.y,id);
    assert.ok(rear[0].spin.rotation.x > rear[1].spin.rotation.x,id);
    assert.equal(mount(rear[0]).rotation.y,0,id);
    assert.equal(mount(rear[1]).rotation.y,0,id);
    const angles = data.motionRig.wheels.map(wheel=>wheel.spin.rotation.x);
    animateVanControls(car,{...ped,speed:-4});
    data.motionRig.wheels.forEach((wheel,i)=>assert.ok(wheel.spin.rotation.x<angles[i],id));
  }
});

test('cockpit grips follow the same rendered rim while brakes, reverse and suspension read resolved state', () => {
  const car = buildVehicle('family-sedan');
  const data = car.userData;
  const drive = state => animateVanControls(car,{dt:delta,roadPosition,roadDetail:true,...state});
  for(let i=0;i<30;i++) drive({speed:15});
  const before = data.wheelGrips.left.getWorldPosition(new Vector3());
  for(let i=0;i<30;i++) drive({speed:15-i*.27,brake:.7,steer:.55});
  const after = data.wheelGrips.left.getWorldPosition(new Vector3());
  const snapshot = data.motionState.read();
  assert.ok(before.distanceTo(after)>.04, 'the rigged grip moves with the rim');
  assert.equal(data.wheelGrips.left.parent,data.controls.steeringWheel);
  assert.equal(data.cockpitHands.parent,data.controls.steeringWheel);
  assert.ok(snapshot.acceleration<0&&snapshot.pitch>.01&&snapshot.roll<0, 'actual deceleration/corner load moves the shell');
  assert.ok(snapshot.wheels.some(offset=>Math.abs(offset)>.001),'desktop samples road under separate wheels');
  assert.ok(new Set(snapshot.wheels.map(offset=>offset.toFixed(4))).size>1);
  const mobile = buildVehicle('family-sedan');
  for(let i=0;i<60;i++) animateVanControls(mobile,{dt:delta,roadPosition,roadDetail:false,speed:6});
  assert.deepEqual(mobile.userData.motionState.read().wheels,[0,0,0,0], 'Mobile skips roughness work');
  for(let i=0;i<15;i++) updateVehicleLighting(car,{dt:delta,speed:4,brake:.65,dynamicLights:0});
  assert.equal(data.lighting.brake,.65);
  assert.equal(data.lighting.reverse.color.getHexString(),'2b3038');
  updateVehicleLighting(car,{dt:delta,speed:-3,brake:0,dynamicLights:0});
  assert.ok(data.lighting.reverse.color.r>1 && data.lighting.reverse.color.b>1);
});

test('chase easing respects elapsed time, retracts on a wall, and reduced motion removes body shake', () => {
  const residual = fps => {
    let position=0,target=0;
    for(let i=0;i<fps/2;i++){
      const mix=vehicleCameraBlend(1/fps);
      position+=(1-position)*mix.position;
      target+=(1-target)*mix.target;
    }
    return [position,target];
  };
  for(const other of [30,120]) residual(other).forEach((value,i)=>assert.ok(angleClose(value,residual(60)[i])));
  assert.equal(vehicleCameraBlend(1/60,{collided:true}).position,1);
  assert.ok(vehicleCameraBlend(1/60).position<.3);
  assert.deepEqual(vehicleCameraBlend(0,{snap:true}),{position:1,target:1});
  const normal=vehicleCameraPose({speed:12,motion:{pitch:.056,roll:.038,heave:-.012}});
  const reduced=vehicleCameraPose({speed:12,motion:{pitch:.056,roll:.038,heave:-.012},reducedMotion:true});
  assert.ok(normal.roll>0);
  assert.equal(reduced.roll,0);
  assert.equal(reduced.fov,vehicleCameraPose({speed:12}).fov);
});
