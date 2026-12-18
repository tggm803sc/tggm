import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { installDom } from './fixtures/headless-dom.js';

const dom = installDom();
after(() => dom.restore());

test('rolled fenders arch clear of all four tires and face outward', () => {
  const auto = buildVehicle('family-sedan');
  for (const corner of ['front-right','front-left','rear-right','rear-left']) {
    const fender = auto.getObjectByName('horizon-fender-' + corner);
    const positions = fender.geometry.getAttribute('position');
    const normals = fender.geometry.getAttribute('normal');
    const sign = corner.endsWith('right') ? 1 : -1;
    const centerOfArch = 13;
    assert.ok(positions.getY(centerOfArch) > 0.74);
    assert.ok(positions.getY(0) < 0.36);
    assert.ok(sign * normals.getX(centerOfArch) > 0.33);
    assert.equal(fender.material, auto.userData.paint);
  }
  assert.ok(auto.userData.paint.clearcoat >= 0.9);
});

test('usable glazing and hinge-local mirrors show the existing four-seat cabin', () => {
  const auto = buildVehicle('family-sedan');
  auto.updateMatrixWorld(true);
  for (const side of ['left','right']) {
    const door = auto.userData.doors[`front-${side}`].group;
    const glass = door.children.find(x => x.material?.transparent);
    const mirror = door.getObjectByName('horizon-mirror-' + side);
    assert.ok(glass.material.opacity < 0.5 && !glass.material.depthWrite);
    assert.equal(mirror.parent, door);
    assert.ok(door.getObjectByName(`horizon-handle-front-${side}`));
    assert.ok(door.getObjectByName('horizon-sculpted-door-skin'));
    const closed = mirror.getWorldPosition(new THREE.Vector3());
    door.rotation.y = auto.userData.doors[`front-${side}`].openAngle;
    assert.ok(closed.distanceTo(mirror.getWorldPosition(new THREE.Vector3())) > 0.08);
  }
  assert.equal(auto.userData.seatCount, 4);
  assert.ok(auto.getObjectByName('sedan-steering-wheel'));
  assert.ok(auto.getObjectByName('horizon-status-screen'));
  assert.ok(auto.getObjectByName('horizon-windscreen-glass').material.opacity < 0.3);
  assert.equal(buildVehicle('performance-sedan').getObjectByName('horizon-mirror-left'), undefined);
});


test('Horizon has a single clear pane per hinged door and untinted cabin sightlines', () => {
  const car = buildVehicle('family-sedan');
  car.updateMatrixWorld(true);
  for (const [id, {group}] of Object.entries(car.userData.doors)) {
    if (!/^(front|rear)-/.test(id)) continue; // service panels have no side glass
    const pane = group.getObjectByName('horizon-side-glass-' + id);
    assert.equal(pane.material.side, THREE.DoubleSide);
    assert.equal(pane.material.forceSinglePass, true);
    assert.equal(pane.material.depthWrite, false);
    assert.ok(pane.material.opacity <= 0.15);
    const side = id.endsWith('right') ? 1 : -1;
    const crossing = new THREE.Raycaster(
      new THREE.Vector3(side * 1.6, 1.135, id.startsWith('front') ? 0.47 : -0.49),
      new THREE.Vector3(-side, 0, 0), 0, 2,
    ).intersectObject(pane, false);
    assert.equal(crossing.length, 1, 'single sheet, not a double-tint sealed box: '+id);
  }
  assert.ok(car.getObjectByName('horizon-windscreen-glass').material.opacity <= 0.15);
  assert.ok(car.getObjectByName('horizon-backlight-glass').material.opacity <= 0.19);
  assert.equal(car.userData.paint.clearcoat, 1);
  assert.ok(car.userData.paint.envMapIntensity > 1.3);
});
