import test from 'node:test';
import assert from 'node:assert/strict';

import {
  VEHICLE_CAMERA_IDS,
  resolveCameraCollision,
  resolveVehicleCamera,
  vehicleCameraMode,
  vehicleCameraPose,
} from '../src/world/game/vehicle-camera.js';

const van = { x: 10, z: -5, heading: 0 };

test('the four vehicle camera modes have honest distinct poses', () => {
  assert.deepEqual(VEHICLE_CAMERA_IDS, ['chase', 'driver', 'cockpit', 'cinematic']);
  assert.equal(vehicleCameraMode('nope').id, 'chase');

  const chase = vehicleCameraPose({ mode: 'chase', van });
  assert.ok(chase.position.x < van.x - 3, 'chase sits on the driver side of the van');
  assert.ok(chase.position.z < van.z + 1.5, 'chase sits beside the cab rather than in front of it');
  assert.ok(chase.position.y > 2.7, 'chase is raised above the driver');
  assert.ok(chase.target.z > van.z + 1, 'chase looks at the cab, not the rear doors');
  assert.equal(chase.hideBody, false);

  const driver = vehicleCameraPose({ mode: 'driver', van });
  assert.ok(driver.position.x < van.x - 3.8, 'driver-side camera is outside the driver window');
  assert.ok(driver.target.x < van.x, 'driver-side camera frames the driver seat');
  assert.equal(driver.hideBody, false);

  const cockpit = vehicleCameraPose({ mode: 'cockpit', van });
  assert.ok(cockpit.position.x > van.x - 1 && cockpit.position.x < van.x, 'cockpit camera is inside the cab');
  assert.ok(cockpit.position.z > van.z + 0.8 && cockpit.position.z < van.z + 1.6, 'cockpit camera sits at the driver eye');
  assert.ok(cockpit.target.z > cockpit.position.z + 3, 'cockpit looks forward through the windshield');
  assert.equal(cockpit.hideBody, true);

  const cinematic = vehicleCameraPose({ mode: 'cinematic', van, time: 2 });
  assert.ok(cinematic.position.z > van.z + 3, 'cinematic camera is in front of the van');
  assert.ok(cinematic.position.x > van.x + 2, 'cinematic camera is off the passenger quarter');
  assert.notEqual(cinematic.position.z, chase.position.z);
});

test('vehicle camera poses rotate with the van heading', () => {
  const turned = vehicleCameraPose({
    mode: 'cockpit',
    van: { x: 10, z: -5, heading: Math.PI / 2 },
  });
  assert.ok(turned.position.x > van.x + 1, 'the cockpit moves with a van facing +x');
  assert.ok(turned.target.x > turned.position.x + 3, 'the forward look also follows +x');
});

test('collision pulls the boom in front of a wall and leaves a clear line alone', () => {
  const target = { x: 0, y: 1.5, z: 0 };
  const desired = { x: 10, y: 4, z: 0 };
  const wall = [{ minX: 4, maxX: 6, minZ: -1.2, maxZ: 1.2 }];
  const hit = resolveCameraCollision(target, desired, wall);
  assert.equal(hit.collided, true);
  assert.ok(hit.x < 4.05, `camera stayed behind the wall (x ${hit.x})`);
  assert.ok(hit.fraction > 0 && hit.fraction < 0.6);

  const closeWall = resolveCameraCollision(target, desired, [{ minX: 1, maxX: 1.2, minZ: -1, maxZ: 1 }]);
  assert.equal(closeWall.collided, true);
  assert.ok(closeWall.x < 1, `camera never crosses a close wall (x ${closeWall.x})`);
  assert.ok(closeWall.fraction < 0.1, 'the boom stays on the target side of the close wall');

  const inside = resolveCameraCollision(target, desired, [{ minX: -1, maxX: 1, minZ: -1, maxZ: 1 }]);
  assert.equal(inside.collided, true);
  assert.equal(inside.fraction, 0);
  assert.equal(inside.x, 0, 'a target inside a wall does not report a clear boom');

  const clear = resolveCameraCollision(target, desired, [{ minX: 20, maxX: 22, minZ: -1, maxZ: 1 }]);
  assert.equal(clear.collided, false);
  assert.equal(clear.x, 10);
  assert.equal(clear.y, 4);
});

test('a wall-side driver camera falls back to the cockpit instead of entering the body', () => {
  const clear = resolveVehicleCamera({ mode: 'driver', van }, []);
  assert.equal(clear.pose.mode, 'driver');
  assert.equal(clear.fallback, null);
  assert.equal(clear.collided, false);

  // A wall one metre from the driver's door: the driver-side boom cannot fit.
  const wall = [{ minX: van.x - 1.35, maxX: van.x - 0.9, minZ: van.z - 1, maxZ: van.z + 3 }];
  const tight = resolveVehicleCamera({ mode: 'driver', van }, wall);
  assert.equal(tight.collided, true);
  assert.equal(tight.fallback, 'cockpit');
  assert.equal(tight.pose.mode, 'cockpit');
  assert.equal(tight.pose.hideBody, true, 'the body is hidden instead of clipping the lens');
  assert.ok(tight.boom < 1.55, 'the external boom was too short to keep the driver visible');
  assert.ok(tight.position.x > van.x - 1, 'the fallback is inside the cab, not buried in the door');
  assert.ok(tight.target.z > tight.position.z + 3, 'the cockpit fallback still looks through the windshield');
});

test('chase orbit keeps the camera outside and the target on the cab', () => {
  const left = vehicleCameraPose({ mode: 'chase', van, orbitYaw: -0.4 });
  const right = vehicleCameraPose({ mode: 'chase', van, orbitYaw: 0.4 });
  assert.notEqual(left.position.x, right.position.x);
  assert.ok(left.target.z > van.z && right.target.z > van.z);
  assert.ok(left.position.y > 2.7 && right.position.y > 2.7);
});
