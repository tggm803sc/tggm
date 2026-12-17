/**
 * Class cabins: the fit invariants that the Phase 1 bodies failed.
 *
 * Phase 1 shipped four shells with borrowed cabins; a preview showed a roof
 * floating over a pale van headliner, glass stopping short of the roofline and
 * seats sitting outside the glasshouse. Those are all measurable, so they are
 * measured here instead of being eyeballed:
 *
 *   - the headliner sits under the roof and above the beltline
 *   - no seat or headrest pokes through the headliner
 *   - the dash is behind the screen base and ahead of the driver
 *   - the wheel, pedals and console sit between the driver and the dash
 *   - glass reaches the roof (no open cabin above the door cards)
 *   - every cabin part is inside the shell's own bounding box
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { installDom } from './fixtures/headless-dom.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { VEHICLE_TYPES, vehicleConfig } from '../src/world/game/vehicle-config.js';
import { cabinSpecFor } from '../src/world/game/class-cabin.js';
import { CLASS_VOLUMES } from '../src/world/game/vehicle-bodies.js';
import { makeCoupe, makeMuscle } from '../src/world/game/vehicle-bodies.js';

const dom = installDom();
after(() => dom.restore());

const CABIN_BODIES = [
  { id: VEHICLE_TYPES.SPORTS_COUPE, body: 'coupe', make: makeCoupe, spec: CLASS_VOLUMES.coupe },
  { id: VEHICLE_TYPES.MUSCLE_CAR, body: 'muscle', make: makeMuscle, spec: CLASS_VOLUMES.muscle },
];

/**
 * Build one class shell directly at its class scale.
 *
 * The class bodies are not wired into the collection yet (their exterior
 * shells still need work), so the cabin is exercised through the builder and
 * the same `meshScale` the factory would apply.
 */
function buildShell(entry) {
  const config = vehicleConfig(entry.id);
  const mesh = entry.make(config);
  const s = config.meshScale || { x: 1, y: 1, z: 1 };
  mesh.scale.set(s.x, s.y, s.z);
  return mesh;
}

function bounds(root) {
  const box = new THREE.Box3().setFromObject(root);
  return {
    min: { x: box.min.x, y: box.min.y, z: box.min.z },
    max: { x: box.max.x, y: box.max.y, z: box.max.z },
  };
}

/**
 * The cabin spec is authored in base-body space and the factory scales the
 * whole vehicle to its class, so every geometric assertion has to be made in
 * the same (scaled) space. Without this the muscle car's 1.06 z scale reads as
 * a dash 4 cm through its own windscreen.
 */
function scaledSpec(spec, mesh) {
  const s = mesh.scale;
  return {
    ...spec,
    roofY: spec.roofY * s.y,
    headlinerY: spec.headlinerY * s.y,
    beltY: spec.beltY * s.y,
    floorY: spec.floorY * s.y,
    screenZ: spec.screenZ * s.z,
    seatZ: spec.seatZ * s.z,
    seatX: spec.seatX * s.x,
  };
}

function partBox(root, name) {
  const node = root.getObjectByName(name);
  assert.ok(node, `${name} exists`);
  const box = new THREE.Box3().setFromObject(node);
  return { min: { x: box.min.x, y: box.min.y, z: box.min.z }, max: { x: box.max.x, y: box.max.y, z: box.max.z } };
}

test('both re-authored classes declare a cabin that fits the body they build', () => {
  for (const entry of CABIN_BODIES) {
    const config = vehicleConfig(entry.id);
    const spec = cabinSpecFor(config, entry.body, entry.spec);
    assert.ok(spec.headlinerY < spec.roofY, `${entry.body}: liner under the roof`);
    assert.ok(spec.beltY < spec.headlinerY, `${entry.body}: beltline under the liner`);
    assert.ok(spec.dashZ > spec.seatZ, `${entry.body}: dash ahead of the driver`);
    assert.ok(spec.screenZ > spec.dashZ, `${entry.body}: screen ahead of the dash`);
    assert.equal(spec.seats, config.seats.length, `${entry.body}: one cushion per seat`);
    assert.ok(spec.driverSeat.z > spec.cabinBackZ, `${entry.body}: driver inside the cabin`);
  }
});

test('the cabin contract is complete on both bodies', () => {
  for (const entry of CABIN_BODIES) {
    const mesh = buildShell(entry);
    const data = mesh.userData;
    assert.ok(data.dashboard, `${entry.body}: dashboard`);
    assert.ok(data.controls?.steeringWheel, `${entry.body}: steering wheel`);
    assert.ok(data.controls?.brakePedal && data.controls?.accelerator, `${entry.body}: pedals`);
    assert.ok(data.instruments?.screen?.mesh, `${entry.body}: cluster`);
    assert.ok(data.instruments?.centre?.mesh, `${entry.body}: centre screen`);
    assert.ok(data.wheelGrips?.left && data.wheelGrips?.right, `${entry.body}: wheel grips`);
    assert.ok(data.pedalContacts?.brake && data.pedalContacts?.accelerator, `${entry.body}: toe contacts`);
    assert.ok(data.cockpitHands, `${entry.body}: cockpit hands`);
    assert.equal(data.seatCushions.length, vehicleConfig(entry.id).seats.length, `${entry.body}: seat cushions`);
    assert.equal(typeof data.updateInstruments, 'function', `${entry.body}: instrument update`);
  }
});

test('nothing in the cabin pierces the roof, the liner or the shell', () => {
  for (const entry of CABIN_BODIES) {
    const mesh = buildShell(entry);
    const spec = scaledSpec(cabinSpecFor(vehicleConfig(entry.id), entry.body, entry.spec), mesh);
    const roof = spec.roofY;
    const shell = bounds(mesh);

    const liner = partBox(mesh, `${entry.body}-headliner`);
    assert.ok(liner.max.y <= roof + 0.01, `${entry.body}: liner tops out at ${liner.max.y.toFixed(3)} m, roof is ${roof}`);
    assert.ok(liner.min.y >= spec.beltY - 0.02, `${entry.body}: liner is above the beltline`);

    // Seats, headrests and the dash must live under the liner plane. The liner
    // group also carries the mirror and the visors, which hang below the plane,
    // so the plane is the reference, not the group's lowest point.
    for (const cushion of mesh.userData.seatCushions) {
      const box = new THREE.Box3().setFromObject(cushion.parent);
      assert.ok(
        box.max.y <= spec.headlinerY - 0.02,
        `${entry.body}: ${cushion.parent.name} tops out at ${box.max.y.toFixed(3)} m, liner plane is ${spec.headlinerY}`,
      );
      assert.ok(box.min.z >= shell.min.z && box.max.z <= shell.max.z, `${entry.body}: ${cushion.parent.name} is inside the shell length`);
    }
    const dashboard = partBox(mesh, `${entry.body}-dashboard`);
    assert.ok(dashboard.max.y <= spec.headlinerY - 0.02, `${entry.body}: dash is under the liner`);
    assert.ok(dashboard.max.z <= spec.screenZ, `${entry.body}: dash is behind the screen base`);

    // Every part of the cabin group, not just the named ones.
    const cabin = mesh.getObjectByName(`${entry.body}-cabin`);
    assert.ok(cabin, `${entry.body}: cabin group exists`);
    const cabinBox = bounds(cabin);
    for (const axis of ['x', 'z']) {
      assert.ok(cabinBox.min[axis] >= shell.min[axis] - 0.02, `${entry.body}: cabin stays inside the shell on ${axis}`);
      assert.ok(cabinBox.max[axis] <= shell.max[axis] + 0.02, `${entry.body}: cabin stays inside the shell on ${axis}`);
    }
  }
});

test('glass reaches the roofline on both bodies', () => {
  for (const entry of CABIN_BODIES) {
    const mesh = buildShell(entry);
    const spec = scaledSpec(cabinSpecFor(vehicleConfig(entry.id), entry.body, entry.spec), mesh);
    let glassTop = -Infinity;
    let glassCount = 0;
    mesh.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      if (!node.material.transparent || node.material.opacity > 0.9) return;
      const box = new THREE.Box3().setFromObject(node);
      glassTop = Math.max(glassTop, box.max.y);
      glassCount += 1;
    });
    assert.ok(glassCount > 0, `${entry.body}: has glazing`);
    assert.ok(
      glassTop >= spec.roofY - 0.1,
      `${entry.body}: glass tops out at ${glassTop.toFixed(3)} m against a ${spec.roofY} m roof`,
    );
  }
});

test('the driver controls sit where a driver can reach them', () => {
  for (const entry of CABIN_BODIES) {
    const mesh = buildShell(entry);
    const spec = scaledSpec(cabinSpecFor(vehicleConfig(entry.id), entry.body, entry.spec), mesh);
    const raw = mesh.userData.driverSeat;
    const seat = { x: raw.x * mesh.scale.x, y: raw.y * mesh.scale.y, z: raw.z * mesh.scale.z };
    const wheel = mesh.userData.controls.steeringWheel;
    const wheelPos = new THREE.Vector3();
    wheel.getWorldPosition(wheelPos);
    assert.ok(wheelPos.z > seat.z, `${entry.body}: wheel ahead of the seat`);
    assert.ok(wheelPos.z < spec.screenZ, `${entry.body}: wheel behind the screen`);
    assert.ok(Math.abs(wheelPos.x - seat.x) < 0.05, `${entry.body}: wheel in front of the driver`);
    assert.ok(wheelPos.y > spec.floorY + 0.4, `${entry.body}: wheel above the floor`);
  }
});

test('active SUV and pickup keep the whole pedal face in the reachable footwell', () => {
  for (const [id, body] of [[VEHICLE_TYPES.SUV, 'suv'], [VEHICLE_TYPES.PICKUP, 'pickup']]) {
    const config = vehicleConfig(id);
    const mesh = buildVehicle(id);
    const spec = cabinSpecFor(config, body, CLASS_VOLUMES[body]);
    const flank = (spec.width - 0.26) / 2;
    assert.ok(mesh.getObjectByName(body + '-cabin'), body + ': active factory mounts the intended cabin');
    for (const [name, dataName] of [['brake', 'brakePedal'], ['accelerator', 'accelerator']]) {
      const contact = mesh.userData.pedalContacts[name];
      const pad = mesh.userData.controls[dataName];
      const toe = mesh.worldToLocal(contact.getWorldPosition(new THREE.Vector3()));
      assert.equal(contact.parent, pad, body + ': toe marker travels with the pedal');
      assert.ok(toe.z - spec.seatZ > 0.42 && toe.z - spec.seatZ < 0.66,
        body + ' ' + name + ': toe contact must be 0.42–0.66m ahead of the driver hip; got ' + (toe.z - spec.seatZ));
      assert.ok(toe.z < spec.dashZ, body + ' ' + name + ': pad behind the dash, not under the bonnet');
      assert.ok(Math.abs(pad.position.x) + (name === 'brake' ? 0.08 : 0.07) < flank,
        body + ' ' + name + ': whole pedal within cabin flank');
    }
  }
});
