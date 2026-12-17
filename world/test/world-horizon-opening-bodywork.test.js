import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCareerSave } from '../src/world/save.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { installDom } from './fixtures/headless-dom.js';

const dom = installDom();
after(() => dom.restore());

test('the opening career resolves to the sculpted Horizon, not a generic sedan', () => {
  const { save } = createCareerSave({profile: { id: 'jordan' }});
  assert.equal(save.world.entry.stage, 'family-home');
  const id = save.world.garage.activeVehicleId;
  assert.equal(id, 'family-sedan');
  const auto = buildVehicle(id);
  const hood = auto.getObjectByName('horizon-sculpted-bonnet');
  const glazed = [auto.getObjectByName('horizon-windscreen-glass'), auto.getObjectByName('horizon-backlight-glass')];
  assert.ok(hood?.geometry.index.count > 1000);
  assert.equal(hood.material,auto.userData.paint);
  const normals = hood.geometry.getAttribute('normal');
  assert.notEqual(normals.getX(9),normals.getX(11)); // stamped creases
  for (const g of glazed) {
    assert.ok(g.material.transparent && g.material.opacity > 0 && g.material.opacity < 0.8);
    assert.ok(g.geometry.getAttribute('position').count > 60);
    assert.ok(g.geometry.index.count > 300);
  }
  const sharedSedan = buildVehicle('performance-sedan');
  assert.equal(sharedSedan.getObjectByName('horizon-sculpted-bonnet'), undefined);
});

test('four Horizon tires stay grounded and both sides show raised split alloy spokes', () => {
  const car = buildVehicle('family-sedan');
  const wheels = car.userData.motionRig.wheels;
  assert.equal(wheels.length,4);
  car.updateMatrixWorld(true);
  const poses = wheels.map(({spin}) => spin.getWorldPosition(new THREE.Vector3()));
  assert.ok(poses.some(p => p.x < 0 && p.z < 0) && poses.some(p => p.x > 0 && p.z > 0));
  for (const {spin} of wheels) {
    const tire = spin.children.find(m => m.geometry.type === 'LatheGeometry');
    const alloy = spin.getObjectByName('horizon-fixed-surface-batch');
    const at = spin.getWorldPosition(new THREE.Vector3());
    const bounds = new THREE.Box3().setFromObject(tire);
    const face = new THREE.Box3().setFromObject(alloy);
    assert.ok(Math.abs(bounds.min.y) < 1e-6);
    assert.ok(at.x < 0 ? face.min.x < bounds.min.x : face.max.x > bounds.max.x);
    assert.equal(spin.children.length,2);
  }
  assert.equal(car.userData.lights.headlightLamps.length,2);
  assert.equal(car.userData.lights.brakeLights.length,2);
});
