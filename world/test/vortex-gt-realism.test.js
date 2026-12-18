import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';

const passengerDoorIds = ['front-left', 'front-right'];
const dom = installDom();
after(() => dom.restore());

test('Vortex GT has hollow tyres, visible alloy faces and fixed calipers', () => {
  const car = buildVehicle('sports-coupe');
  const wheels = car.userData.motionRig.wheels;
  assert.equal(wheels.length, 4);
  for (const wheel of wheels) {
    const tyre = wheel.spin.getObjectByName(wheel.group.name + '-tyre');
    const alloy = wheel.spin.getObjectByName(wheel.group.name + '-alloy');
    const caliper = wheel.group.getObjectByName(wheel.group.name + '-caliper');
    assert.ok(tyre?.isMesh && alloy?.isMesh && caliper?.isMesh);
    assert.equal(caliper.parent, wheel.group, 'brake caliper does not spin with tyre');
    const pos = tyre.geometry.attributes.position;
    let minimum = Infinity;
    let maximum = 0;
    for (let i = 0; i < pos.count; i += 1) {
      const radial = Math.hypot(pos.getY(i), pos.getZ(i));
      minimum = Math.min(minimum, radial);
      maximum = Math.max(maximum, radial);
    }
    assert.ok(minimum >= wheel.radius * 0.72, 'rubber does not fill the alloy opening');
    assert.ok(Math.abs(maximum - wheel.radius) < 0.001, 'tyre reaches authored radius');
    alloy.geometry.computeBoundingBox();
    assert.ok(alloy.geometry.boundingBox.max.y >= wheel.radius * 0.76);
    assert.ok(wheel.front ? wheel.steer === wheel.group : wheel.steer === null);
  }
});

test('Vortex GT axle centres remain mounted when driving and steering', () => {
  const car = buildVehicle('sports-coupe');
  const wheels = car.userData.motionRig.wheels;
  const centre = (wheel) => wheel.spin.getWorldPosition(new THREE.Vector3());
  car.updateMatrixWorld(true);
  const before = wheels.map(centre);
  for (const wheel of wheels) {
    assert.equal(wheel.spin.parent, wheel.group);
    assert.equal(wheel.group.parent, car);
    const p = centre(wheel);
    assert.ok(Math.abs(p.y - car.userData.vehicleConfig.dimensions.wheelRadius) < 0.001);
    assert.ok(Math.abs(p.z - wheel.z * car.scale.z) < 0.001);
  }
  car.userData.updateInstruments(car, { speed: 10, dt: 0.05, steer: 0.6, brake: 0.2, direction: 'D', engine: 'running' });
  car.updateMatrixWorld(true);
  wheels.forEach((wheel, i) => {
    assert.ok(Math.abs(wheel.spin.rotation.x) > 0);
    assert.ok(centre(wheel).distanceTo(before[i]) < 0.001, 'rotation cannot translate the axle');
    if (wheel.front) assert.ok(Math.abs(wheel.steer.rotation.y) > 0);
    else assert.equal(wheel.group.rotation.y, 0);
  });
});

test('Vortex GT respray changes actual body paint and preserves door and lamp contracts', () => {
  const car = buildVehicle('sports-coupe', { paint: '#1248d0' });
  const body = car.getObjectByName('coupe-body');
  assert.ok(body);
  assert.equal(car.userData.paint.color.getHexString(), '1248d0');
  assert.ok(body.children.some(mesh => mesh.material === car.userData.paint));
  assert.equal(car.userData.doorCount, 2);
  const { doors } = car.userData;
  assert.deepEqual(Object.keys(doors).sort(), [...passengerDoorIds, 'hood', 'trunk']);
  for (const id of passengerDoorIds) {
    const door = doors[id];
    assert.ok(door.group.children.some(mesh => mesh.material === car.userData.paint));
    assert.ok(door.group.children.some(mesh => mesh.material.transparent), 'door has actual glazing');
  }
  // The separately hinged body panels also respray, but their lofted skins
  // are nested geometry and they intentionally have no side-door glazing.
  for (const id of ['hood', 'trunk']) {
    const panel = doors[id];
    assert.equal(panel.axis, 'x');
    let painted = false;
    panel.group.traverse(node => { if (node.isMesh && node.material === car.userData.paint) painted = true; });
    assert.ok(painted, id + ' body panel follows body paint');
  }
  for (const lamp of car.userData.lights.headlightLamps) {
    assert.ok(lamp.getWorldDirection(new THREE.Vector3()).z > 0.99);
  }
  for (const lamp of car.userData.lights.brakeLights) {
    assert.ok(lamp.getWorldDirection(new THREE.Vector3()).z < -0.99);
  }
  assert.ok(car.getObjectByName('coupe-centre-grille'));
});

test('Vortex GT exterior mirrors and handles stay attached to each opening door', () => {
  const car = buildVehicle('sports-coupe', { paint: '#a01122' });
  for (const id of passengerDoorIds) {
    const door = car.userData.doors[id];
    const mirror = car.getObjectByName('coupe-mirror-' + id);
    const handle = car.getObjectByName('coupe-handle-' + id);
    assert.equal(mirror.parent, door.group);
    assert.equal(handle.parent, door.group);
    assert.equal(mirror.material, car.userData.paint);
    assert.equal(handle.material, car.userData.paint);
    const before = mirror.getWorldPosition(new THREE.Vector3());
    door.group.rotation.y = door.sign * door.openAngle;
    car.updateMatrixWorld(true);
    assert.ok(mirror.getWorldPosition(new THREE.Vector3()).distanceTo(before) > 0.05);
    door.group.rotation.y = 0;
  }
  assert.ok(car.getObjectByName('coupe-front-splitter'));
  assert.ok(car.getObjectByName('coupe-rear-diffuser'));
  assert.ok(car.getObjectByName('coupe-exhaust-left'));
  assert.ok(car.getObjectByName('coupe-exhaust-right'));
});

test('Vortex GT headliner panel is inside the actual flat roof footprint', () => {
  const car = buildVehicle('sports-coupe');
  const liner = car.getObjectByName('coupe-headliner');
  assert.ok(liner);
  car.updateMatrixWorld(true);
  const panel = liner.children.filter(node => node.isMesh).sort((a, b) => {
    a.geometry.computeBoundingBox();
    b.geometry.computeBoundingBox();
    const width = n => n.geometry.boundingBox.max.x - n.geometry.boundingBox.min.x;
    return width(b) - width(a);
  })[0];
  const b = new THREE.Box3().setFromObject(panel);
  assert.ok(b.min.z >= -0.55 * car.scale.z);
  assert.ok(b.max.z <= 0.45 * car.scale.z);
  assert.ok(b.max.x <= 0.91 * 0.79 * car.scale.x);
  assert.ok(b.min.x >= -0.91 * 0.79 * car.scale.x);
  assert.ok(b.max.y < (1.29 * 1.08 - 0.012) * car.scale.y);
});
