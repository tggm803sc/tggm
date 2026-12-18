import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { advanceOverhead, buildOverheadPanels, fullTravel, GARAGE_OVERHEAD as door, overheadBarrier, openClearance, sillOccupied } from '../src/world/game/garage-overhead.mjs';

const sedan = { x: 12, z: 5.6, halfWidth: .91, halfLength: 2.15, heading: Math.PI, speed: 0 };
const dt = 1 / 60;
function advance(lift, inputs, ticks = 120) {
  let state;
  for (let i = 0; i < ticks; i++) { state = advanceOverhead(lift, { ...inputs, dt }); lift = state.lift; }
  return state;
}

test('closed barrier blocks car and foot, rise clears foot first, full opening clears the 2.30m van/SUV', () => {
  assert.ok(overheadBarrier(0, 1.7));
  assert.ok(overheadBarrier(0, 2.3));
  assert.equal(overheadBarrier(1.8, 1.7), null);
  assert.ok(overheadBarrier(1.8, 2.3));
  assert.equal(openClearance(fullTravel(door)), 2.475);
  assert.equal(overheadBarrier(fullTravel(door), 2.3), null);
  assert.ok(overheadBarrier(fullTravel(door), 2.5), 'neither collider nor render grants false tall-car clearance');
});

test('car remains protected when stopped, seated or left parked; pedestrian and sensor uncertainty also hold', () => {
  const fullyOpen = fullTravel(door);
  for (const body of [sedan, { ...sedan, seated: true, speed: 3 }, { ...sedan, seated: false },
    { ...sedan, x: 10.1, z: 7.7, heading: .18 }, { x: 13.7, z: 5.7, radius: .42 }]) {
    assert.equal(sillOccupied([body]), true);
    assert.equal(advance(fullyOpen, { occupants: [body] }).lift, fullyOpen);
  }
  assert.equal(advance(fullyOpen, { occupants: null }).lift, fullyOpen);
  assert.equal(advance(fullyOpen, { occupants: [{ x: 120, z: 100 }] }).lift, fullyOpen);
  assert.equal(sillOccupied([{ ...sedan, z: 10 }]), false);
  assert.equal(advance(fullyOpen, { occupants: [] }).lift, 0);
  assert.equal(advance(fullyOpen, { occupants: [{ ...sedan, x: 4 }] }).lift, 0);
});

test('safe reversal responds to an arriving stationary bumper while closing', () => {
  const lift = fullTravel(door) - .15;
  const clear = advanceOverhead(lift, { occupants: [], dt });
  const held = advanceOverhead(clear.lift, { occupants: [{ ...sedan, z: 7.72 }], dt });
  assert.ok(clear.lift < lift);
  assert.ok(held.heldOpen && held.lift > clear.lift, 'sensor reverses without a snap');
});

test('instanced sections physically turn above the sill and match collision at intermediate positions', () => {
  const { mesh, setLift } = buildOverheadPanels();
  assert.ok(mesh.isInstancedMesh);
  assert.equal(mesh.count, door.sections);
  const matrix = new THREE.Matrix4();
  const localUp = new THREE.Vector3();
  const first = new THREE.Vector3();
  const slab = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
  for (const lift of [0, 1.1, 1.9, 2.2, fullTravel(door)]) {
    setLift(lift);
    mesh.getMatrixAt(0, matrix);
    assert.ok(Math.abs(slab.clone().applyMatrix4(matrix).min.y - openClearance(lift)) < 1e-5);
    localUp.set(0, 1, 0).transformDirection(matrix);
    first.setFromMatrixPosition(matrix);
    if (lift === 0) assert.ok(localUp.y > 0.99 && Math.abs(first.z - door.sillZ) < 1e-5);
    else if (lift === fullTravel(door)) assert.ok(localUp.z < -0.99 && first.z < door.sillZ - door.trackRadius);
  }
  mesh.geometry.dispose();
  mesh.material.dispose();
});

test('real starter, SUV and cargo van retain the centered lateral driveway and overhead clearance', () => {
  const home = buildFamilyHome({ settings: { mobile: true, dynamicLights: 0 } });
  for (const id of ['family-sedan', 'suv', 'cargo-van']) {
    const cfg = vehicleConfig(id);
    const radius = cfg.collision.halfWidth ?? cfg.collision.radius;
    const halfLength = cfg.collision.halfLength ?? 1.3;
    const height = cfg.dimensions.height;
    const car = { x: 12.2, z: door.sillZ + halfLength + radius - 0.1, heading: Math.PI, speed: 4 };
    const body = { ...car, x: 12.2, z: 5.6, speed: 0, halfWidth: radius, halfLength };
    assert.equal(sillOccupied([body]), true, id);
    assert.equal(advance(fullTravel(door), { occupants: [body] }).lift, fullTravel(door));
    const closed = resolveVehicleFootprint(car, [...home.colliders, overheadBarrier(0, height)], { radius, halfLength });
    assert.ok(closed.impact > 0, id + ': fully shut is solid');
    assert.equal(overheadBarrier(fullTravel(door), height), null, id + ': roll opens before car movement');
    const open = resolveVehicleFootprint(car, home.colliders, { radius, halfLength });
    assert.equal(open.impact, 0, id + ': opening preserves the existing approach without lateral collision');
  }
});
