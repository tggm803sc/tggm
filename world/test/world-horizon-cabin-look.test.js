import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveVehicleCamera, vehicleCameraPose } from '../src/world/game/vehicle-camera.js';
import { vehicleConfig, VEHICLE_TYPES } from '../src/world/game/vehicle-config.js';
const profile=vehicleConfig(VEHICLE_TYPES.FAMILY_SEDAN).camera;
const van={x:0,z:0,heading:0};
const pose=(opts={})=>vehicleCameraPose({mode:'cockpit',van,profile,...opts});
const parked={driverMoving:false};
const forward=pose();
test('center preserves exact road reading and portrait frames',()=>{
  assert.deepEqual(pose({cabinLook:parked}),forward);
  assert.deepEqual(pose({cabinLook:parked,portraitCockpitAspect:0.6}),pose({portraitCockpitAspect:0.6}));
});
test('parked real head rotation sees both sides and rear without moving the eye',()=>{
  const left=pose({cabinLook:parked,orbitYaw:-Math.PI/2});
  const right=pose({cabinLook:parked,orbitYaw:Math.PI/2});
  const rear=pose({cabinLook:parked,orbitYaw:10});
  assert.deepEqual(left.position,right.position);
  assert.deepEqual(left.position,rear.position);
  assert.ok(left.target.x<left.position.x-3.9);
  assert.ok(right.target.x>right.position.x+3.9);
  assert.ok(rear.target.z<rear.position.z-3.7);
  assert.ok(left.position.y>=1.26&&left.position.y<=1.31);
});
test('moving driver head rotation stays forward and passenger remains free',()=>{
  let driver=pose({cabinLook:{driverMoving:true},orbitYaw:10,speed:8});
  assert.ok(driver.target.z>driver.position.z+1.5);
  for(const seat of ['passenger','rear-left','rear-right']){
    const specific={...profile,cockpit:profile.seats[seat]};
    const look=pose({profile:specific,cabinLook:parked,orbitYaw:10,speed:8});
    assert.equal(look.position.x,specific.cockpit.eye.x);
    assert.equal(look.position.z,specific.cockpit.eye.z);
    assert.ok(look.target.z<look.position.z-3.7);
  }
});
test('portrait cabin uses true seated mount, keeps instruments and never world-collides',()=>{
  const opts={mode:'cockpit',van,profile,cabinLook:parked,orbitYaw:1.3,portraitCockpitAspect:.6,motion:{heave:.05,pitch:.12}};
  const look=resolveVehicleCamera(opts,[{minX:-1,maxX:1,minZ:-1,maxZ:1}]);
  assert.equal(look.portraitCockpit,true);
  assert.equal(look.collided,false);
  assert.equal(look.hideBody,true);
  assert.ok(look.position.y<=1.31);
  assert.equal(look.position.x,profile.cockpit.eye.x);
  assert.equal(look.position.z,profile.cockpit.eye.z);
});
