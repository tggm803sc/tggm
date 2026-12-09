import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';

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
  for (const door of Object.values(car.userData.doors)) {
    assert.ok(door.group.children.some(mesh => mesh.material === car.userData.paint));
    assert.ok(door.group.children.some(mesh => mesh.material.transparent), 'door has actual glazing');
  }
  for (const lamp of car.userData.lights.headlightLamps) {
    assert.ok(lamp.getWorldDirection(new THREE.Vector3()).z > 0.99);
  }
  for (const lamp of car.userData.lights.brakeLights) {
    assert.ok(lamp.getWorldDirection(new THREE.Vector3()).z < -0.99);
  }
  assert.ok(car.getObjectByName('coupe-centre-grille'));
});
