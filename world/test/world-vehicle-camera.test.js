import test from 'node:test';
import assert from 'node:assert/strict';

import {
  VEHICLE_CAMERA_IDS,
  resolveCameraCollision,
  resolveVehicleCamera,
  vehicleCameraRoomFloor,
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
  assert.ok(Math.abs(chase.position.x - van.x) < 0.01, 'chase is centred behind the vehicle');
  assert.ok(chase.position.z < van.z - 6, 'chase sits behind the rear bumper, not beside the cab');
  assert.ok(
    chase.position.y > 2.4 && chase.position.y < 3.6,
    'chase rides just above the cab line so the road, not the roof, fills the frame',
  );
  assert.ok(chase.target.z > van.z + 4, 'chase aims down the road ahead of the cab');
  assert.ok(chase.fov >= 70, 'the default driving view uses a wide road-reading lens');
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
  assert.ok(Math.abs(close.position.x - van.x) < 0.01, 'close chase stays centred behind the van');
  assert.ok(Math.abs(far.position.x - van.x) < 0.01, 'far chase stays centred behind the van');
  assert.ok(close.position.z > far.position.z + 5, 'close chase is nearer than the far chase');
  assert.ok(close.position.y < far.position.y, 'close chase sits lower than the far chase');
  assert.ok(far.position.z < van.z - 10, 'far chase gives a broad view from well behind the vehicle');
  for (const pose of [close, far]) {
    assert.ok(Math.abs(pose.target.x - van.x) < 0.01, 'both chases aim along the road centreline');
    assert.ok(pose.target.z > van.z + 3, 'both chases aim ahead of the cab');
    assert.equal(pose.hideBody, false);
  }
  assert.ok(close.fov > 70 && far.fov > 60, 'both follow views retain a wide road-reading lens');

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

test('a wall closer than the boom raises the camera instead of swallowing the view', () => {
  const clear = resolveVehicleCamera({ mode: 'driver', van }, []);
  assert.equal(clear.mode, 'driver');
  assert.equal(clear.fallback, null);
  assert.equal(clear.collided, false);

  // A wall one metre from the driver's door: the driver-side boom cannot fit.
  const wall = [{ minX: van.x - 1.35, maxX: van.x - 0.9, minZ: van.z - 1, maxZ: van.z + 3 }];
  const tight = resolveVehicleCamera({ mode: 'driver', van }, wall);
  assert.equal(tight.collided, true);
  assert.equal(tight.fallback, 'raised', 'the camera rises over the wall');
  assert.equal(tight.mode, 'driver', 'the selected mode is kept');
  assert.equal(tight.hideBody, false, 'the body stays visible from outside');
  assert.ok(tight.position.y >= 3.6, 'the lens clears the obstruction instead of dropping into the cab');
  assert.ok(tight.position.y > 2.3, 'it is above the 2.3 m cargo roof, so the body cannot fill the frame');
  assert.ok(tight.target.z > tight.position.z - 1, 'the aim stays ahead of the lens, not behind it');
});

test('speed extends the chase aim point without moving the camera', () => {
  const parked = vehicleCameraPose({ mode: 'chase', van, speed: 0 });
  const rolling = vehicleCameraPose({ mode: 'chase', van, speed: 13 });
  const fast = vehicleCameraPose({ mode: 'chase', van, speed: 26 });
  assert.equal(rolling.position.z, parked.position.z, 'look-ahead never moves the lens');
  assert.ok(rolling.target.z > parked.target.z, 'half speed looks further than rest');
  assert.ok(fast.target.z > rolling.target.z, 'full speed looks furthest');
  assert.ok(
    fast.target.z - parked.target.z <= 2.6 + 1e-6,
    'the authored look-ahead is the ceiling',
  );
  assert.equal(
    vehicleCameraPose({ mode: 'chase', van, speed: 200 }).target.z,
    fast.target.z,
    'beyond top speed the aim point is clamped',
  );

  const close = vehicleCameraPose({ mode: 'chase-close', van, speed: 26 });
  const closeParked = vehicleCameraPose({ mode: 'chase-close', van, speed: 0 });
  const far = vehicleCameraPose({ mode: 'chase-far', van, speed: 26 });
  const farParked = vehicleCameraPose({ mode: 'chase-far', van, speed: 0 });
  assert.ok(close.target.z > closeParked.target.z, 'the close chase also looks ahead');
  assert.ok(far.target.z > farParked.target.z, 'and so does the far chase');
  assert.ok(
    close.target.z - closeParked.target.z < fast.target.z - parked.target.z,
    'the tighter the chase, the shorter its look-ahead',
  );
});

test('chase orbit keeps the camera outside and the target on the cab', () => {
  const left = vehicleCameraPose({ mode: 'chase', van, orbitYaw: -0.4 });
  const right = vehicleCameraPose({ mode: 'chase', van, orbitYaw: 0.4 });
  assert.notEqual(left.position.x, right.position.x);
  assert.ok(left.target.z > van.z && right.target.z > van.z);
  assert.ok(left.position.y > 2.7 && right.position.y > 2.7);
});

test('Chester interior bounds keep the rendered chase eye above the roof during easing', () => {
  const rooms = [{ minX: 11, maxX: 20.25, minZ: 17.5, maxZ: 26.5, ceiling: 3.04 }];
  const a = { x: 16, y: 2.7, z: 16 };
  const b = { x: 16, y: 2.7, z: 28 };
  const eased = { x: 16, y: 2.7, z: (a.z + b.z) / 2 };
  for (const mode of ['chase', 'chase-close', 'chase-far']) {
    assert.equal(vehicleCameraRoomFloor(mode, a, rooms), a.y);
    assert.equal(vehicleCameraRoomFloor(mode, b, rooms), b.y);
    assert.ok(vehicleCameraRoomFloor(mode, eased, rooms) > 3.29);
    assert.ok(vehicleCameraRoomFloor(mode, { ...eased, z: 17.3 }, rooms) > 3.29);
  }
  assert.equal(vehicleCameraRoomFloor('cockpit', eased, rooms), eased.y);
  assert.equal(vehicleCameraRoomFloor('chase', { ...eased, y: 7 }, rooms), 7);
});
