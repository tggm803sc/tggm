import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installDom } from './fixtures/headless-dom.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { showMovingDayVanCargo } from '../src/world/game/moving-day-van-bay.js';
import { parkedCargoFitsGarage } from '../src/world/game/moving-day-cargo-clearance.js';
import { homeRoomAt } from '../src/world/game/family-home.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';

const loading = {
  activeVehicleId: 'cargo-van', pending: true,
  done: ['pack', 'gear', 'load'], inGarage: true, onFoot: true, reachable: true, stopped: true,
};

test('already-loaded progress opens the bay after Continue, never from pack or gear alone', () => {
  assert.equal(showMovingDayVanCargo(JSON.parse(JSON.stringify(loading))), true);
  assert.equal(showMovingDayVanCargo({ ...loading, done: ['pack', 'gear'] }), false);
  assert.equal(showMovingDayVanCargo({ ...loading, done: ['load'] }), false);
  assert.equal(showMovingDayVanCargo({ ...loading, activeVehicleId: 'family-sedan' }), false);
  for (const key of ['pending','inGarage','onFoot','reachable','stopped']) {
    assert.equal(showMovingDayVanCargo({ ...loading, [key]: false }), false, key);
  }
});

test('opening creates real rear sightlines without changing cockpit, wheels, vehicle class or collision', () => {
  const dom = installDom();
  try {
    const stock = buildVehicle('cargo-van');
    const van = buildVehicle('cargo-van', { movingDayCargo: true });
    const bay = van.userData.movingDayVanBay;
    assert.ok(bay);
    assert.equal(stock.userData.movingDayVanBay, undefined);
    assert.equal(buildVehicle('family-sedan', { movingDayCargo: true }).userData.movingDayVanBay, undefined);
    for (const key of ['driverSeat','vehicleConfig','doorCount','seatCount']) {
      assert.deepEqual(van.userData[key], stock.userData[key], key);
    }
    const wheels = rig => rig.userData.motionRig.wheels.map(wheel => ({
      spin: wheel.spin.name, steer: wheel.steer?.name ?? null,
      local: (wheel.steer || wheel.spin).position.toArray(),
    }));
    assert.deepEqual(wheels(van), wheels(stock));

    van.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(-0.50, 1.42, -4), new THREE.Vector3(0,0,1));
    const first = () => {
      const visible = [];
      van.traverseVisible(mesh => { if (mesh.isMesh && mesh.material.type !== 'ShaderMaterial') visible.push(mesh); });
      return ray.intersectObjects(visible, false)[0]?.object;
    };
    assert.equal(bay.open, false);
    assert.equal(van.userData.body.visible, true);
    assert.notEqual(first()?.name, 'moving-day-van-carton');
    bay.setOpen(true);
    assert.equal(van.userData.body.visible, false);
    assert.equal(first()?.name, 'moving-day-van-carton');
    assert.equal(bay.payload.children.filter(mesh => mesh.name === 'moving-day-van-carton').length, 2);
    assert.ok(bay.payload.getObjectByName('moving-day-van-gear-case'));
    const cargo = new THREE.Box3().setFromObject(bay.payload);
    assert.ok(cargo.min.x > -1 && cargo.max.x < 1 && cargo.min.z > -2.45 && cargo.max.z < 0.8);
    bay.setOpen(false);
    assert.equal(van.userData.body.visible, true);
    assert.notEqual(first()?.name, 'moving-day-van-carton');
  } finally { dom.restore(); }
});

test('the whole parked footprint, not just its center, must fit the actual garage', () => {
  const garage = homeRoomAt(11.9, 2.2);
  for (const id of ['family-sedan', 'compact-sedan', 'cargo-van']) {
    const size = vehicleConfig(id).dimensions;
    assert.equal(parkedCargoFitsGarage({ x: 11.9, z: 2.2, heading: 0 }, size, garage), true);
    assert.equal(parkedCargoFitsGarage({ x: 11.9, z: 4.6, heading: 0 }, size, garage), false);
    assert.equal(parkedCargoFitsGarage({ x: 11.9, z: 6, heading: 0 }, size, garage), false);
    assert.equal(parkedCargoFitsGarage({ x: 13.2, z: 2.2, heading: Math.PI / 2 }, size, garage), false);
  }
});

for (const vehicleId of ['family-sedan', 'compact-sedan', 'cargo-van']) {
test(vehicleId + ' stays empty, loads and restores, then closes before driving', async () => {
  const { createHeadlessSession } = await import('./fixtures/world-session.js');
  const { createCareerSave } = await import('../src/world/save.js');
  const { createPlayerProfile, defaultAvatarConfig } = await import('../src/world/avatar-config.js');
  const { completeMovingDay } = await import('../src/world/entry.js');
  const dom = installDom();
  let save = createCareerSave({
    profile: createPlayerProfile({
      avatar: defaultAvatarConfig({ name: 'Cargo Van QA' }),
      backgroundId: 'graft', careerId: 'producer', now: 10,
    }).profile,
    now: 20, vehicleId,
  }).save;
  for (const step of ['pack', 'gear']) save = completeMovingDay(save, step).save;
  const events = [];
  const h = createHeadlessSession({ dom, save, callbacks: { onHomeAction(id) {
    events.push(id);
    if (id === 'load') save = completeMovingDay(save, id).save;
    h.session.syncSave(save);
  } } });
  const { session, hud, prompts } = h;
  const step = (n = 1) => { for (let i = 0; i < n; i++) session.debugTick(1/60); };
  const act = () => { hud.touchState.interact = true; step(); hud.touchState.interact = false; step(); };
  try {
    session.start('family-home');
    const car = session.debugDriveState();
    assert.equal(session.debugVehicle().id, vehicleId);
    session.debugTeleport(10.45, 3.25, Math.PI / 2);
    step();
    assert.equal(session.debugMovingDayCargo().open, false);
    assert.match(prompts.at(-1), /load the boxes and music gear/);
    act();
    assert.deepEqual(events, ['load']);
    assert.equal(session.debugMovingDayCargo().open, true);
    assert.deepEqual(save.world.entry.movingDay.done, ['pack', 'gear', 'load']);
    session.debugSetVan(car.x, 4.6, car.heading);
    step();
    assert.equal(session.debugMovingDayCargo().open, false, 'parked center inside but bumper outside');
    session.debugSetVan(car.x, 6, car.heading);
    step();
    assert.equal(session.debugMovingDayCargo().open, false, 'parked car beyond the garage');
    session.debugSetVan(car.x, car.z, car.heading);
    step();
    assert.equal(session.debugMovingDayCargo().open, true, 'parked back fully inside');
    const savedPosition = JSON.parse(JSON.stringify(session.worldPosition()));
    assert.equal(savedPosition.vehicle.id, vehicleId);
    assert.equal(session.restoreWorldPosition(savedPosition).restored, true);
    step(5);
    assert.equal(session.debugMovingDayCargo().open, true);
    assert.match(prompts.at(-1), /get in your car/);
    act();
    assert.equal(session.debugMovingDayCargo().open, false, 'initial seat transition closes the bay');
    step(95);
    assert.equal(session.debugDriveState().canDrive, true);
    assert.equal(session.debugMovingDayCargo().open, false);
    assert.deepEqual(events, ['load']);
    assert.deepEqual(save.world.entry.movingDay.done, ['pack', 'gear', 'load']);
    assert.equal(session.debugDriveState().x, car.x);
    assert.equal(session.debugDriveState().z, car.z);
  } finally {
    session.destroy();
    dom.restore();
  }
});
}
