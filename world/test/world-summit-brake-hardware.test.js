import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildVehicle, applyVehicleRim } from '../src/world/game/vehicle-factory.js';
import { updateVehicleMotion } from '../src/world/game/vehicle-motion.js';
import { installDom } from './fixtures/headless-dom.js';

const dom = installDom();
after(() => dom.restore());

test('Crown Summit exposes the brake behind both left and right open alloys', () => {
  const car = buildVehicle('suv', { paint: '#334466' });
  car.updateMatrixWorld(true);
  const { wheels, body, wheelRadius } = car.userData.motionRig;
  assert.equal(car.userData.paint.color.getHexString(), '334466');
  assert.equal(wheelRadius, car.userData.vehicleConfig.dimensions.wheelRadius);
  assert.equal(wheels.length, 4);
  for (const { spin, steer, caliper, radius, side, x, z } of wheels) {
    const center = spin.getWorldPosition(new THREE.Vector3());
    const rotor = spin.children.find((mesh) => mesh.name.endsWith('-disc'));
    const dimensions = car.scale;
    assert.ok(Math.abs(center.x - x * dimensions.x) < 1e-8);
    assert.ok(Math.abs(center.y - radius * dimensions.y) < 1e-8);
    assert.ok(Math.abs(center.z - z * dimensions.z) < 1e-8);
    assert.equal(Math.sign(rotor.position.x), side);
    assert.equal(caliper.parent, steer ?? car);
    assert.equal(body.getObjectByName(caliper.name), undefined);
    assert.equal(spin.parent, steer ?? car);
    const ray = new THREE.Raycaster();
    const exposed = new Set();
    for (let y = -7; y <= 7; y++) for (let z = -7; z <= 7; z++) {
      ray.set(new THREE.Vector3(center.x + side, center.y + radius * y * .09, center.z + radius * z * .09),
        new THREE.Vector3(-side, 0, 0));
      const first = ray.intersectObjects([spin, caliper], true)[0]?.object;
      if (first) exposed.add(first);
    }
    assert.ok(exposed.has(rotor), rotor.name + ' must not sit behind a solid face');
    assert.ok(exposed.has(caliper), caliper.name + ' must be visible from outside');
  }
  const finishes = wheels.map(wheel => wheel.caliper.material.color.getHexString());
  assert.equal(applyVehicleRim(car,'bronze'),true);
  assert.deepEqual(wheels.map(wheel => wheel.caliper.material.color.getHexString()), finishes);
});

test('Summit brake rotors spin and stationary calipers follow only front steering', () => {
  const suv = buildVehicle('suv');
  const { wheels } = suv.userData.motionRig;
  const caliperPose = () => wheels.map(wheel => wheel.caliper.getWorldQuaternion(new THREE.Quaternion()).normalize());
  suv.updateMatrixWorld(true);
  const rest = caliperPose();
  updateVehicleMotion(suv, .1, { speed:8, steer:0 });
  suv.updateMatrixWorld(true);
  assert.ok(wheels.every(({spin})=>spin.rotation.x > 1.5));
  assert.ok(caliperPose().every((p,i)=>p.angleTo(rest[i])<1e-7));
  updateVehicleMotion(suv, .1, { speed:6, steer:.9, brake:.5 });
  suv.updateMatrixWorld(true);
  assert.deepEqual(caliperPose().map((p,i)=>p.angleTo(rest[i])>.05),[true,true,false,false]);
  for (const type of ['pickup','muscle-car']) {
    assert.ok(buildVehicle(type).userData.motionRig.wheels.every(({caliper})=>!caliper));
  }
});
