import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { showMovingDayCargo } from '../src/world/game/moving-day-boot.js';

const eligible = {
  vehicleId: 'family-sedan', activeVehicleId: 'family-sedan', pending: true,
  done: ['pack', 'gear', 'load'], inGarage: true, onFoot: true, reachable: true, stopped: true,
};

test('the boot preview reads saved loading, not packed boxes alone', () => {
  assert.equal(showMovingDayCargo(eligible), true);
  assert.equal(showMovingDayCargo({ ...eligible, done: ['pack', 'gear'] }), false);
  assert.equal(showMovingDayCargo({ ...eligible, done: ['load'] }), false);
  const reloaded = JSON.parse(JSON.stringify(eligible));
  assert.equal(showMovingDayCargo(reloaded), true);
  assert.deepEqual(reloaded.done, ['pack', 'gear', 'load']);
});

test('cargo is never shown when moving, seated, away, after departure, or on the wrong car', () => {
  for (const key of ['inGarage', 'onFoot', 'reachable', 'stopped', 'pending']) {
    assert.equal(showMovingDayCargo({ ...eligible, [key]: false }), false, key);
  }
  assert.equal(showMovingDayCargo({ ...eligible, activeVehicleId: 'compact-sedan' }), false);
  assert.equal(showMovingDayCargo({ ...eligible, vehicleId: 'cargo-van', activeVehicleId: 'cargo-van' }), false);
});

test('supported sedan meshes reveal a real cargo bay, two cartons and a case, then restore the stock shell', () => {
  const dom = installDom();
  try {
  for (const id of ['family-sedan', 'compact-sedan']) {
    const normal = buildVehicle(id);
    const staged = buildVehicle(id, { movingDayCargo: true });
    const boot = staged.userData.movingDayBoot;
    assert.ok(boot);
    assert.deepEqual(staged.scale.toArray(), normal.scale.toArray());
    assert.equal(staged.userData.vehicleConfig, normal.userData.vehicleConfig);
    assert.equal(staged.userData.doorCount, normal.userData.doorCount);
    assert.equal(boot.bay.visible, false);
    assert.equal(boot.rear.visible, true);
    assert.equal(boot.pivot.rotation.x, 0);
    boot.setOpen(true);
    assert.equal(boot.bay.visible, true);
    assert.equal(boot.rear.visible, false);
    assert.equal(boot.cargo.children.filter(x => x.name === 'moving-day-carton').length, 2);
    assert.ok(boot.cargo.getObjectByName('moving-day-equipment-case'));
    assert.ok(boot.pivot.rotation.x > 0);
    const cargoBounds = new THREE.Box3().setFromObject(boot.cargo);
    assert.ok(cargoBounds.min.x > -0.81 * staged.scale.x && cargoBounds.max.x < 0.81 * staged.scale.x);
    boot.setOpen(false);
    assert.equal(boot.bay.visible, false);
    assert.equal(boot.rear.visible, true);
    assert.equal(boot.pivot.rotation.x, 0);
    assert.equal(normal.userData.movingDayBoot, undefined);
  }
  assert.equal(buildVehicle('cargo-van', { movingDayCargo: true }).userData.movingDayBoot, undefined);
  } finally { dom.restore(); }
});
