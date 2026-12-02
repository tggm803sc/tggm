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

test('every vehicle camera mode has an honest distinct pose', () => {
  assert.deepEqual(VEHICLE_CAMERA_IDS, [
    'chase',
    'chase-close',
    'chase-far',
    'hood',
    'driver',
    'cockpit',
    'cinematic',
    'rear',
  ]);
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

test('close, far, hood and rear read as four different frames', () => {
  const close = vehicleCameraPose({ mode: 'chase-close', van });
  const far = vehicleCameraPose({ mode: 'chase-far', van });
  // The close chase sits nearer the body and lower than the far chase; both
  // still frame the cab rather than the rear doors.
  assert.ok(close.position.x > far.position.x + 1, 'close chase is closer in than the far chase');
  assert.ok(close.position.y < far.position.y, 'close chase sits lower than the far chase');
  assert.ok(far.position.z < van.z, 'far chase sits behind the cab, not beside it');
  for (const pose of [close, far]) {
    assert.ok(pose.target.x < van.x, 'both chases frame the driver side of the cab');
    assert.ok(pose.target.z > van.z + 1, 'both chases look at the cab, not the rear doors');
    assert.equal(pose.hideBody, false);
  }
  assert.ok(far.fov < close.fov, 'the far chase uses a tighter lens than the close chase');

  const hood = vehicleCameraPose({ mode: 'hood', van });
  assert.ok(Math.abs(hood.position.z - (van.z + 2.32)) < 0.01, 'hood camera is over the nose');
  assert.ok(hood.position.y > 1.4 && hood.position.y < 2.2, 'hood camera sits just above the bonnet');
  assert.ok(hood.target.z > hood.position.z + 20, 'hood camera aims down the road ahead');
  assert.equal(hood.hideBody, false, 'the body stays visible from the hood');

  const rear = vehicleCameraPose({ mode: 'rear', van });
  assert.ok(Math.abs(rear.position.z - (van.z - 2.42)) < 0.01, 'rear camera is on the rear doors');
  assert.ok(rear.position.z > van.z - 2.45, 'the reversing lens stays inside the rear bumper');
  assert.ok(rear.target.z < rear.position.z - 20, 'rear camera looks backwards');
  assert.notEqual(rear.position.z, hood.position.z);
  assert.equal(rear.hideBody, false);

  // Dragging turns the mounted lens without moving it off the body.
  const rearTurned = vehicleCameraPose({ mode: 'rear', van, orbitYaw: 0.4 });
  assert.equal(rearTurned.position.x, rear.position.x, 'the rear lens stays bolted to the doors');
  assert.notEqual(rearTurned.target.x, rear.target.x, 'dragging glances the rear view to the side');
});

test('body-mounted cameras keep their mount when a wall blocks the aim', () => {
  const posed = vehicleCameraPose({ mode: 'hood', van });
  // A wall one metre in front of the van: a boom camera would be pulled in, but
  // the hood lens is bolted to the nose and must stay there.
  const wall = [{ minX: van.x - 2, maxX: van.x + 2, minZ: van.z + 3.2, maxZ: van.z + 4.6 }];
  for (const mode of ['hood', 'rear']) {
    const resolved = resolveVehicleCamera({ mode, van }, wall);
    const plain = vehicleCameraPose({ mode, van });
    assert.equal(resolved.collided, false, `${mode} reports no boom collision`);
    assert.equal(resolved.fallback, null, `${mode} never falls back into the cab`);
    assert.equal(resolved.position.x, plain.position.x, `${mode} stays on its mount`);
    assert.equal(resolved.position.z, plain.position.z, `${mode} does not slide through the wall`);
  }
});

test('the cockpit eye never leaves the cab when a wall is ahead', () => {
  const posed = vehicleCameraPose({ mode: 'cockpit', van });
  // A building four metres ahead of the bumper sits exactly on the cockpit's
  // look-ahead point. Resolving the eye against it used to drag the camera
  // forward onto that point, out through the windshield.
  const wall = [{ minX: van.x - 6, maxX: van.x + 6, minZ: van.z + 4, maxZ: van.z + 9 }];
  const resolved = resolveVehicleCamera({ mode: 'cockpit', van }, wall);
  assert.equal(resolved.collided, false, 'the interior camera reports no boom collision');
  assert.equal(resolved.fallback, null, 'the interior camera never falls back');
  assert.equal(resolved.position.x, posed.position.x, 'the eye stays on the driver');
  assert.equal(resolved.position.z, posed.position.z, 'the eye does not slide down the road');
  assert.equal(resolved.hideBody, true, 'the body is still hidden from inside the cab');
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
  assert.equal(clear.mode, 'driver');
  assert.equal(clear.fallback, null);
  assert.equal(clear.collided, false);

  // A wall one metre from the driver's door: the driver-side boom cannot fit.
  const wall = [{ minX: van.x - 1.35, maxX: van.x - 0.9, minZ: van.z - 1, maxZ: van.z + 3 }];
  const tight = resolveVehicleCamera({ mode: 'driver', van }, wall);
  assert.equal(tight.collided, true);
  assert.equal(tight.fallback, 'cockpit');
  assert.equal(tight.mode, 'cockpit');
  assert.equal(tight.hideBody, true, 'the body is hidden instead of clipping the lens');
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
