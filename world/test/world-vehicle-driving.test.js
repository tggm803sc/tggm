import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const dom = installDom();
after(() => dom.restore());

function careerSave() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Wheel Runner' }),
    backgroundId: 'graft',
    careerId: 'dj',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  assert.equal(created.ok, true);
  // Cockpit and seating suites drive the cargo van; select it explicitly now
  // that a new life starts in a family sedan.
  const save = created.save;
  return {
    ...save,
    world: {
      ...save.world,
      garage: {
        vehicles: [{ id: 'cargo-van', name: 'Meridian Cargo Van', plate: 'TGG 808', condition: 100, fuel: 82 }],
        activeVehicleId: 'cargo-van',
      },
      entry: { ...save.world.entry, vehicleId: 'cargo-van' },
    },
  };
}

test('the live cockpit cluster follows touch acceleration, steering and braking', () => {
  const { session, hud } = createHeadlessSession({ dom, save: careerSave() });
  session.start('free-roam');
  session.debugSetVan(-38, -96.5, Math.PI / 2);
  session.debugEnterVehicle();
  for (let frame = 0; frame < 32; frame += 1) session.debugTick(1 / 60);

  assert.equal(session.debugState.driver.state, 'seated-idle', 'the entry state resolves to idle');
  assert.equal(session.debugState.instruments.fuel, 82, 'fuel comes from the save, not a guessed tank');
  assert.equal(session.debugState.instruments.engine, 'running');
  assert.equal(session.debugState.instruments.speedKmh, 0);

  // Touch stick up is negative in the HUD contract.
  hud.touchState.y = -1;
  for (let frame = 0; frame < 45; frame += 1) session.debugTick(1 / 60);
  assert.ok(session.debugState.van.speed > 0.5, 'touch acceleration moves the van');
  assert.ok(session.debugState.instruments.speedKmh > 0, 'the cluster follows the simulation speed');
  assert.equal(session.debugState.instruments.direction, 'D');
  assert.ok(['starting', 'accelerating', 'steering-left', 'steering-right', 'cruising'].includes(session.debugState.driver.state));

  hud.touchState.x = 1;
  for (let frame = 0; frame < 18; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.driver.state, 'steering-right', 'screen-right touch steers right');
  assert.ok(session.debugState.van.steering < 0, 'the wheel turns with the touch steering');
  assert.ok(session.debugState.driver.handGap < 0.02, `hands stay on the rim while steering (${session.debugState.driver.handGap} m)`);

  hud.touchState.x = 0;
  hud.touchState.y = 0;
  hud.touchState.brake = true;
  for (let frame = 0; frame < 20; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.instruments.brake, true, 'the brake lamp reads the held brake');
  assert.equal(session.debugState.van.brakeLight, '#ff7b6d');
  assert.ok(['braking', 'stopping'].includes(session.debugState.driver.state));
  assert.ok(Math.abs(session.debugState.van.speed) < 5, 'the brake is slowing the van');

  hud.touchState.brake = false;
  for (let frame = 0; frame < 45; frame += 1) session.debugTick(1 / 60);
  const mobileCamera = session.cycleVehicleCamera();
  assert.notEqual(mobileCamera.mode, 'chase', 'the CAM handler cycles the camera');
  session.debugSetVehicleCamera('chase');

  // The mobile ACT button is the same interaction path as E. It must begin the
  // door slide and finish on foot, not re-enter on the same press.
  hud.touchState.interact = true;
  session.debugTick(1 / 60);
  hud.touchState.interact = false;
  session.debugTick(1 / 60);
  assert.equal(session.debugState.exiting, true);
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.mode, 'foot');
  session.destroy();
});

test('the cockpit state and cluster path also runs on the desktop quality profile', () => {
  const { session } = createHeadlessSession({ dom, save: careerSave(), displayProfile: 'pc' });
  session.start('free-roam');
  session.debugSetVan(-38, -96.5, Math.PI / 2);
  session.debugEnterVehicle();
  for (let frame = 0; frame < 32; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugState.driver.state, 'seated-idle');
  assert.equal(session.debugState.instruments.engine, 'running');
  assert.equal(session.debugState.instruments.direction, 'N');
  session.destroy();
});

test('the wall-side driver view rises over the wall instead of falling into the seated body', () => {
  const { session } = createHeadlessSession({ dom, save: careerSave() });
  session.start('free-roam');
  // The Neon Room wall runs along x=22.7 at z=-60. Facing west puts the
  // driver-side camera boom into it while the van itself still fits at 1.5 m.
  session.debugSetVan(21.2, -60, Math.PI);
  session.debugEnterVehicle();
  for (let frame = 0; frame < 32; frame += 1) session.debugTick(1 / 60);
  const driver = session.debugSetVehicleCamera('driver');
  assert.equal(driver.mode, 'driver');
  assert.equal(driver.collision.fallback, 'raised', 'a blocked external boom lifts over the wall');
  assert.equal(driver.mode, 'driver', 'the selected mode survives the lift');
  assert.equal(session.debugState.bodyVisible, true, 'the body stays visible from an outside lens');
  assert.ok(session.debugState.camera.y >= 3.5, 'the lens clears the 2.3 m roof instead of entering the cab');
  assert.equal(session.debugState.camera.fov, 54, 'the fallback keeps the driver-side lens');
  assert.equal(session.debugState.camera.orbit.yaw, 0, 'the authored orbit reset is unchanged');
  assert.equal(session.debugState.camera.orbit.pitch, 0.22);

  session.debugSetVehicleCamera('cockpit');
  assert.equal(session.debugState.camera.collision.collided, false, 'an explicitly selected cockpit has no exterior collision');
  assert.equal(session.debugState.camera.collision.fallback, null);
  session.debugSetVan(-38, -96.5, Math.PI / 2);
  session.debugSetVehicleCamera('chase');
  assert.equal(session.debugState.camera.collision.fallback, null, 'open runway has a real external chase');
  assert.equal(session.debugState.bodyVisible, true, 'normal chase keeps the driver visible');
  session.destroy();
});
