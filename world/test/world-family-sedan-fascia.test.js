import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeSedan } from '../src/world/game/sedan.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { updateVehicleLighting } from '../src/world/game/vehicle-lighting.js';
import { installDom } from './fixtures/headless-dom.js';

const dom = installDom();
after(() => dom.restore());

test('Horizon rear has rounded quarters and two lens clusters, without changing other sedans', () => {
  const family = buildVehicle('family-sedan');
  const prefab = family.getObjectByName('horizon-rear-fascia');
  assert.ok(family.getObjectByName('horizon-rear-quarter'));
  assert.equal(prefab?.children.length, 7);
  assert.equal(family.userData.lights.brakeLights.length, 2);
  assert.equal(family.userData.lights.reverseLamps.length, 2);
  assert.equal(family.userData.vehicleConfig, vehicleConfig('family-sedan'));
  assert.equal(Object.keys(family.userData.doors).filter(id => /^(front|rear)-/.test(id)).length, 4);
  for (const id of ['performance-sedan', 'compact-sedan', 'luxury-sedan']) {
    const other = buildVehicle(id);
    assert.equal(other.getObjectByName('horizon-rear-fascia'), undefined);
    assert.equal(other.userData.lights.brakeLights.length, 1);
  }
});

test('sculpted fascia clears the existing rear and side envelope, with no changed lamp contracts', () => {
  const family = buildVehicle('family-sedan', { paint: '#725838' });
  const fascia = family.getObjectByName('horizon-rear-fascia');
  const quarter = family.getObjectByName('horizon-rear-quarter');
  const scale = family.scale;
  family.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(fascia);
  assert.ok(box.min.z >= -2.48 * scale.z);
  assert.ok(box.max.z < -2.2 * scale.z);
  assert.ok(box.min.x >= -0.94 * scale.x && box.max.x <= 0.94 * scale.x);
  assert.ok(box.min.y >= 0.3 * scale.y);
  assert.equal(quarter.material, family.userData.paint);
  assert.equal(fascia.getObjectByName('horizon-bumper').material, family.userData.paint);
  const { brakeLights, brakeMaterial, reverseLamps, reverseMaterial } = family.userData.lights;
  assert.ok(brakeLights.every(lens => lens.material === brakeMaterial));
  assert.ok(reverseLamps.every(lens => lens.material === reverseMaterial));
  assert.ok(brakeLights[0].position.x < -0.5 && brakeLights[1].position.x > 0.5);
  updateVehicleLighting(family, { brake: 0, reverse: false });
  const rest = brakeMaterial.color.toArray();
  updateVehicleLighting(family, { brake: 1, reverse: true });
  assert.notDeepEqual(brakeMaterial.color.toArray(), rest);
  assert.ok(reverseMaterial.color.toArray().every(channel => channel > 1));
});

function meshBudget(root) {
  const out = { meshes: 0, triangles: 0, lights: 0 };
  root.traverse((object) => {
    if (object.isLight) out.lights++;
    if (!object.isMesh) return;
    out.meshes++;
    out.triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
  });
  return out;
}

test('Horizon front has angled lens pairs and no extra rendered geometry budget or lights', () => {
  const cfg = vehicleConfig('family-sedan');
  const prior = makeSedan(cfg, {legacyHorizonFront:true});
  const modern = makeSedan(cfg);
  const before = meshBudget(prior), after = meshBudget(modern);
  assert.ok(after.meshes <= before.meshes, JSON.stringify({before,after}));
  assert.ok(after.triangles <= before.triangles, JSON.stringify({before,after}));
  assert.equal(after.lights, before.lights);
  const lamps = modern.userData.lights.headlightLamps;
  assert.equal(lamps.length, 2);
  modern.updateMatrixWorld(true);
  const boxes = lamps.map((lamp) => new THREE.Box3().setFromObject(lamp));
  assert.ok(boxes[0].min.x > 0.4 && boxes[1].max.x < -0.4);
  assert.ok(boxes.every((box) => box.min.z > 2.4 && box.max.z < 2.46));
  const old = makeSedan(vehicleConfig('compact-sedan'));
  assert.ok(!old.getObjectByName('horizon-daylight-1'));
  assert.deepEqual(modern.userData.driverSeat, prior.userData.driverSeat);
  assert.deepEqual(modern.userData.lights.headlight.target.position.toArray(), prior.userData.lights.headlight.target.position.toArray());
});
