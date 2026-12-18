import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { installDom } from './fixtures/headless-dom.js';

const dom = installDom();
after(() => dom.restore());

test('Horizon roof shares its leading and trailing edges with both raked glass panes', () => {
  const car = buildVehicle('family-sedan');
  const positions = name => car.getObjectByName(name).geometry.attributes.position;
  const roof = positions('horizon-crowned-roof');
  const back = positions('horizon-backlight-glass');
  const front = positions('horizon-windscreen-glass');
  const point = (vertices, i) => new THREE.Vector3().fromBufferAttribute(vertices, i);
  for (const [a, b] of [[point(roof, 11), point(back, back.count - 11)], [point(roof, roof.count - 12), point(front, 10)]]) {
    assert.ok(a.distanceTo(b) < 1e-6, 'glass meets the center roof edge');
  }
  assert.ok(back.getZ(back.count - 11) - back.getZ(10) > 0.95, 'long rear rake');
  assert.ok(front.getZ(front.count - 11) - front.getZ(10) > 0.6, 'raked windshield');
  assert.ok(car.userData.doors['rear-left'] && car.userData.doors['rear-right']);
});

test('short deck hinges separately; six projector optics preserve the two headlight channels', () => {
  const car = buildVehicle('family-sedan');
  const trunk = car.getObjectByName('sedan-boot-lid');
  const glass = car.getObjectByName('horizon-backlight-glass');
  car.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(trunk);
  assert.ok(box.max.z - box.min.z < 0.65);
  const before = glass.matrixWorld.clone();
  car.userData.doors.trunk.group.rotation.x = 0.99;
  car.updateMatrixWorld(true);
  assert.ok(glass.matrixWorld.equals(before));
  assert.ok(new THREE.Box3().setFromObject(trunk).max.y > box.max.y + 0.35);
  const lamps = car.userData.lights.headlightLamps;
  assert.equal(lamps.length, 2);
  for (const lamp of lamps) {
    // A transverse probe crosses three separate discs below the light brow.
    const side = lamp.name.endsWith('--1') ? -1 : 1;
    for (let j = 0; j < 3; ++j) {
      const hits = x => new THREE.Raycaster(
        new THREE.Vector3(side * x * car.scale.x, (0.773 + j * 0.008) * car.scale.y, 3),
        new THREE.Vector3(0, 0, -1), 0, 1,
      ).intersectObject(lamp, false).length;
      assert.ok(hits(0.541 + j * 0.085) > 0);
      assert.equal(hits(0.541 + j * 0.085 + 0.034), 0);
    }
  }
  assert.equal(car.userData.motionRig.wheels.length, 4);
});
