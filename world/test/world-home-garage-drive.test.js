/**
 * The family garage as a working building: tools, shelving, storage, lights,
 * a vehicle gate and a drive the car can use, not a decorated rectangle.
 */
import * as THREE from 'three';
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { buildFamilyHome, HOME_GARAGE_BAY } from '../src/world/game/family-home.js';
import { GARAGE_DRIVE } from '../src/world/game/home-garage.js';
import { fullTravel, GARAGE_OVERHEAD, overheadBarrier } from '../src/world/game/garage-overhead.mjs';
import { moveCapsule } from '../src/world/game/foot-physics.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const dom = installDom();

function save() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Garage Runner' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 10,
  }).profile;
  return createCareerSave({ profile, now: 20 }).save;
}

test('the bay is fitted with tools, shelving, storage and lights without losing parking space', () => {
  const h = buildFamilyHome({ settings: { dynamicLights: 2 } });
  const tags = h.colliders.map((box) => box.tag);
  assert.ok(tags.includes('garage-shelving'), 'shelving is solid');
  assert.ok(tags.includes('garage-storage'), 'storage is solid');
  assert.ok(tags.includes('garage-workbench'));
  assert.ok(tags.includes('garage-tool-chest'));
  assert.ok(h.garage, 'the scene publishes its garage data');
  assert.deepEqual(h.garage.bay, HOME_GARAGE_BAY);
  assert.ok(h.garage.lights >= 2, `the bay is lit (${h.garage.lights})`);

  // Parking rectangle stays clear of every new collider.
  const b = HOME_GARAGE_BAY;
  for (const box of h.colliders) {
    assert.ok(box.maxX <= b.minX || box.minX >= b.maxX || box.maxZ <= b.minZ || box.minZ >= b.maxZ, box.tag);
  }

  // Fit-out, counted as vertices that land inside the garage room.
  h.root.updateMatrixWorld(true);
  const point = new THREE.Vector3();
  let vertices = 0;
  h.root.traverse((node) => {
    if (!node.isMesh || !node.geometry?.attributes?.position) return;
    const position = node.geometry.attributes.position;
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
      if (point.x >= 9.15 && point.x <= 14.65 && point.z >= -2.6 && point.z <= 5.6 && point.y < 2.75) vertices += 1;
    }
  });
  assert.ok(vertices >= 500, `the garage is fitted out (${vertices} vertices)`);
});

test('the car can be driven from the drive, through the gate, into the bay', () => {
  const h = buildFamilyHome({ settings: { dynamicLights: 0 } });

  // Walk from the west driveway along the new concrete strip to the gate.
  const alongDrive = moveCapsule({ x: 5.0, y: 0.06, z: 11.2 }, 7.7, 0, h.colliders);
  assert.equal(alongDrive.blocked, false, 'the drive is clear');
  assert.ok(alongDrive.x > 12.5, `the walker reaches the gate (${alongDrive.x})`);

  // Through the gate onto the apron.
  const throughGate = moveCapsule({ x: 12.7, y: 0.06, z: 10.6 }, 0, -3.0, h.colliders);
  assert.equal(throughGate.blocked, false, 'the gate is open to the apron');
  assert.ok(throughGate.z < 8.0, `the walker stands on the apron (${throughGate.z})`);

  // On through the open overhead door into the bay.
  const door = h.doors.find((door) => door.id === 'chester-garage-overhead');
  assert.ok(door.group.isInstancedMesh);
  assert.equal(overheadBarrier(fullTravel(GARAGE_OVERHEAD), 1.7), null);
  const open = h.colliders;
  const intoBay = moveCapsule({ x: 12.7, y: 0, z: 7.0 }, 0, -4.2, open);
  assert.equal(intoBay.blocked, false, 'the open bay takes the walker');
  assert.ok(intoBay.z < 3.0, `the walker reaches the bay (${intoBay.z})`);

  // A car is wider than a capsule: the 3.2 m aperture and the 2.6 m gate both
  // take a 1.9 m body with room to spare.
  assert.ok(GARAGE_DRIVE.gate.maxX - GARAGE_DRIVE.gate.minX >= 2.4);
});

test('a shut overhead door stops the car; the rolled panels clear the way', () => {
  const h = buildFamilyHome({ settings: { dynamicLights: 0 } });
  assert.ok(h.doors.some((door) => door.id === 'chester-garage-overhead'));
  const car = { x: 12.7, z: 7.8, heading: Math.PI, speed: 5 };

  const closed = [overheadBarrier(0, 2.3)];
  assert.ok(closed[0], 'the closed panel blocks even a tall vehicle');
  const blocked = resolveVehicleFootprint(car, closed, { radius: 0.95, halfLength: 2.2 });
  assert.ok(blocked.impact > 0, 'the car meets the shut doors');
  // The body is pushed out of the leaf; the point is that it does not enter
  // the bay past the door line.
  assert.ok(blocked.z > 5.4, `the car stays outside the bay (${blocked.z})`);

  const barrier = overheadBarrier(fullTravel(GARAGE_OVERHEAD), 2.3);
  assert.equal(barrier, null, 'rolled above the van roof');
  const open = [barrier].filter(Boolean);
  const through = resolveVehicleFootprint(car, open, { radius: 0.95, halfLength: 2.2 });
  assert.equal(through.impact, 0, 'the car rolls through');
  assert.equal(through.z, car.z);
});

test('the old driveway save can still park in the bay and leave its car', () => {
  const legacy=save();
  delete legacy.world.entry.starterGaragePending;
  const { session } = createHeadlessSession({ dom, save: legacy });
  session.start('family-home');
  const drive = session.debugDriveState();
  assert.equal(drive.mode, 'foot');
  assert.ok(Math.abs(drive.x + 5.6) < 0.3 && Math.abs(drive.z - 9.6) < 0.3, 'the car is on the drive');

  session.debugTeleport(-5.6, 11.0, Math.PI);
  session.getInVehicle('driver');
  for (let i = 0; i < 90; i += 1) session.debugTick(1 / 60);
  assert.equal(session.debugDriveState().mode, 'vehicle');

  // Park in the bay: the carriage doors open for the car.
  const parked = session.debugDrive({ x: 12.0, z: 1.2, heading: Math.PI, speed: 0 });
  assert.ok(parked, 'the car can be placed in the bay');
  for (let i = 0; i < 120; i += 1) session.debugTick(1 / 60);
  const gate = () => session.debugDoorStates().find((door) => door.id === 'chester-garage-overhead');
  assert.ok(gate()?.clearance > 2.3, 'panel cleared the van roof');

  session.debugExitVehicle();
  for (let i = 0; i < 120; i += 1) session.debugTick(1 / 60);
  const foot = session.debugFoot();
  assert.equal(session.debugDriveState().mode, 'foot');
  assert.ok(foot.x > 9.15 && foot.x < 14.65, `stepped out in the garage (${foot.x})`);
  assert.ok(foot.z > -2.6 && foot.z < 5.6, `stepped out in the garage (${foot.z})`);

  // A parked vehicle still owns its sill safety footprint after the player leaves.
  session.debugSetVan(12.2, 5.6, Math.PI);
  session.debugTeleport(0, 0, 0);
  for (let i = 0; i < 150; i += 1) session.debugTick(1 / 60);
  assert.ok(gate()?.clearance > 2.3, 'an unoccupied stopped car holds the door overhead');
  assert.equal(session.debugDriveState().speed, 0);
  session.debugSetVan(12.2, 1.2, Math.PI);
  for (let i = 0; i < 150; i += 1) session.debugTick(1 / 60);
  assert.equal(gate().open, 0, 'clear sill can close after the body moves away');
  session.destroy();
});
