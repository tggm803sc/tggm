/**
 * TGG World — the phone's destination pick drives the real session.
 *
 * The phone's Map app calls `session.navigateTo('journey:<id>')`. These tests run
 * that call against a real session on a stub engine: no WebGL, but the scenes,
 * the vehicle, the gates and the guidance are the ones the player drives. The
 * failure this pins is the one the live run found — picking Chester used to
 * fire the southbound gate from 300 m away and teleport the car home.
 */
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
    avatar: defaultAvatarConfig({ name: 'Journey QA' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 10,
  }).profile;
  const created = createCareerSave({ profile, now: 20 });
  assert.equal(created.ok, true);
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

/** A session in the corridor, in the driver's seat, past the seat-entry slide. */
function corridorSession({ callbacks = {} } = {}) {
  const harness = createHeadlessSession({ dom, save: careerSave(), callbacks });
  const { session } = harness;
  session.start('free-roam');
  session.enterScene('scene-corridor');
  session.getInVehicle('driver');
  // Seat entry refuses driving input for ~0.9 s; step the clock past it.
  for (let frame = 0; frame < 90; frame += 1) session.debugTick(1 / 60);
  return harness;
}

const place = (session, x, z, heading) => {
  session.debugSetVan(x, z, heading);
  session.debugTick(1 / 60);
};

test('the phone routes to Chester without moving the car', () => {
  const { session } = corridorSession();
  place(session, 7, 300, 0);

  const before = session.guidance();
  assert.equal(before.scene, 'scene-corridor');
  assert.match(before.destination, /Charlotte/);
  assert.ok(before.remaining > 500, `the outbound leg is the long one (${before.remaining} m)`);

  assert.equal(session.navigateTo('journey:chester'), true, 'the phone pick is accepted');

  const after = session.guidance();
  assert.equal(after.scene, 'scene-corridor', 'picking a destination must not load another scene');
  assert.match(after.destination, /Chester/);
  // The next instruction is the nearest thing to do (the Exit 84 ramp); the
  // remaining distance is the gate itself, which is what the phone counts.
  assert.match(after.instruction, /Exit 84 · Chester · SC-9 in \d+ m/);
  assert.ok(Math.abs(after.remaining - 288) <= 2, `the return leg counts down to the gate (${after.remaining} m)`);
  assert.equal(after.route.at(-1).z, 900, 'the phone route is drawn on the corridor it is driving');
  session.destroy();
});

test('the Charlotte gate hands off once, at the gate', () => {
  // The app owns the trip record; the session owns
  // firing it exactly once. This is the same handler main.js installs.
  const arrivals = [];
  let harness;
  harness = corridorSession({
    callbacks: {
      onHomeAction: (id) => {
        arrivals.push(id);
        if (id === 'arrive-charlotte') {
          harness.session.enterCharlotteArrival();
        }
      },
    },
  });
  const { session } = harness;
  place(session, 7, 700, 0);
  assert.equal(session.guidance().scene, 'scene-corridor', 'mid-corridor is not the gate');
  assert.deepEqual(arrivals, []);

  session.debugSetVan(7, 901, 0);
  harness.hud.touchState.y = -1;
  for (let frame = 0; frame < 240 && session.sceneName === 'corridor'; frame += 1) {
    session.debugTick(1 / 60);
  }
  assert.equal(session.guidance().scene, 'scene-apartments', 'the Charlotte gate loads 721 East');
  assert.deepEqual(arrivals, ['arrive-charlotte'], 'the trip is recorded once');
  const driven = session.debugDriveState();
  assert.equal(driven.mode, 'vehicle');
  assert.equal(driven.seat, 'driver');
  assert.equal(driven.canDrive, true);
  assert.ok(Math.abs(driven.x - (-22)) < 0.25 && Math.abs(driven.z - 24) < 0.25);
  assert.ok(Math.abs(driven.heading - Math.PI / 2) < 0.01);
  assert.ok(driven.speed > 0 && driven.speed <= 10, 'the road becomes a low-speed lot without dropping driver state');

  // With the same input the player can physically drive through the west
  // entry and into the lot. This catches decorations blocking the ramp.
  for (let frame = 0; frame < 170 && session.debugDriveState().x < -5; frame += 1) {
    session.debugTick(1 / 60);
  }
  harness.hud.touchState.y = 0;
  assert.ok(session.debugDriveState().x >= -5, 'the west driveway is clear');
  assert.ok(Math.abs(session.debugDriveState().z - 24) < 0.35, 'the car stays in the aisle');
  // The player parked inside the old parking information radius. Leaving
  // the vehicle must still let them get back in using the normal action.
  session.debugSetVan(0, 24, Math.PI / 2);
  assert.equal(session.debugExitVehicle().exited, true);
  for (let frame = 0; frame < 95; frame += 1) session.debugTick(1 / 60);
  assert.match(harness.prompts.at(-1), /get in your car/);
  harness.hud.touchState.interact = true;
  session.debugTick(1 / 60);
  harness.hud.touchState.interact = false;
  for (let frame = 0; frame < 95; frame += 1) session.debugTick(1 / 60);
  assert.equal(session.debugDriveState().canDrive, true, 'ACT re-enters the parked car');
  assert.equal(session.guidance().scene, 'scene-apartments', 'a repeated crossing does not reload');
  assert.deepEqual(arrivals, ['arrive-charlotte'], 'and does not record a second trip');
  session.destroy();
});

test('the Chester gate is the drive home, and only at the Chester end', () => {
  const { session } = corridorSession();
  session.navigateTo('journey:chester');
  place(session, 25, 300, Math.PI);
  assert.equal(session.guidance().scene, 'scene-corridor', 'southbound mid-corridor is not through the gate');
  assert.match(session.guidance().instruction, /Exit 84 · Chester · SC-9 in \d+ m/);
  assert.equal(session.guidance().remaining, 288, 'the trip home is the gate, not the next sign');

  place(session, 25, 10, Math.PI);
  const arrived = session.guidance();
  assert.equal(arrived.scene, 'scene-neighborhood', 'the return gate loads Main Street');
  assert.match(arrived.destination, /Chester/);
  assert.equal(arrived.arrived, true, 'entering the destination scene is arrival');
  assert.equal(arrived.remaining, 0);

  // Driving on in Chester does not bounce back into the corridor.
  place(session, 44, 0, -Math.PI / 2);
  assert.equal(session.guidance().scene, 'scene-neighborhood');
  session.destroy();
});

test('a destination you are standing in is not rerouted', () => {
  const { session, toasts } = corridorSession();
  session.enterScene('scene-neighborhood');
  assert.equal(session.navigateTo('journey:chester'), true);
  assert.ok(
    toasts.some((line) => /already at Chester/.test(line)),
    `the pick explains itself (${toasts.at(-1)})`,
  );
  assert.match(session.guidance().destination, /Charlotte/, 'the live journey is unchanged');
  session.destroy();
});
