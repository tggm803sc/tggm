import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildVehicle, applyVehicleRim } from '../src/world/game/vehicle-factory.js';
import { updateVehicleMotion } from '../src/world/game/vehicle-motion.js';
import { installDom } from './fixtures/headless-dom.js';

const dom = installDom();
after(() => dom.restore());

test('Horizon rotors spin; four stationary calipers follow their steering or axle mount', () => {
  const car = buildVehicle('family-sedan', { paint: '#224466' });
  const { wheels, body } = car.userData.motionRig;
  const calipers = car.getObjectsByProperty('name', 'horizon-fixed-brake-caliper');
  assert.equal(calipers.length, 4);
  for (const { spin, steer } of wheels) {
    const rotor = spin.getObjectByName('horizon-vented-brake-rotor');
    assert.ok(rotor?.isMesh);
    assert.ok(rotor.geometry.hasAttribute('color'));
    const offset = Math.abs(rotor.position.x);
    assert.ok(offset > 0.04 && offset < 0.125);
    if (steer) assert.equal(steer.getObjectByName('horizon-fixed-brake-caliper')?.parent, steer);
    else assert.ok(calipers.some(caliper => caliper.parent === car &&
      Math.abs(caliper.position.z - spin.position.z) < 0.11 &&
      Math.sign(caliper.position.x) === Math.sign(spin.position.x)));
  }
  assert.ok(!body.getObjectByName('horizon-fixed-brake-caliper'));
  car.updateMatrixWorld(true);
  const previous = calipers.map(caliper => caliper.getWorldQuaternion(new THREE.Quaternion()).normalize());
  updateVehicleMotion(car, 0.1, { speed: 8 });
  car.updateMatrixWorld(true);
  for (const {spin} of wheels) assert.ok(spin.rotation.x > 2);
  calipers.forEach((caliper, i) => assert.ok(caliper.getWorldQuaternion(new THREE.Quaternion()).normalize().angleTo(previous[i]) < 1e-7));
  updateVehicleMotion(car, 0.1, { speed: 5, steer: 0.8 });
  car.updateMatrixWorld(true);
  assert.equal(calipers.filter((caliper, i) => caliper.getWorldQuaternion(new THREE.Quaternion()).normalize().angleTo(previous[i]) > 0.05).length, 2);
});

test('Wheel finish and career paint stay independent from brake finish; GT is unchanged', () => {
  const car = buildVehicle('family-sedan', { paint: '#224466' });
  const caliper = car.getObjectByName('horizon-fixed-brake-caliper').material;
  const rotor = car.getObjectByName('horizon-vented-brake-rotor').material;
  const finishes = [caliper.color.getHexString(), rotor.color.getHexString()];
  const originalRim = car.userData.rimMaterial.color.getHexString();
  assert.equal(applyVehicleRim(car, 'bronze'), true);
  assert.notEqual(car.userData.rimMaterial.color.getHexString(), originalRim);
  assert.equal(applyVehicleRim(car, null), true);
  assert.equal(car.userData.rimMaterial.color.getHexString(), originalRim);
  assert.deepEqual([caliper.color.getHexString(), rotor.color.getHexString()], finishes);
  assert.equal(car.userData.paint.color.getHexString(), '224466');
  assert.equal(car.userData.paint.clearcoat, 1);
  assert.equal(buildVehicle('performance-sedan').getObjectByName('horizon-fixed-brake-caliper'), undefined);
});
