import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { createChesterTrafficState, advanceChesterTraffic, buildChesterTraffic } from '../src/world/game/chester-traffic.js';
import { resolveVehicleFootprint, stepVehicle, createVehicleState } from '../src/world/driving.js';
import { BUS_STOP } from '../src/world/life/neighborhood.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';

test('moving Chester traffic stops before a parked or angled car and resumes when clear', () => {
  const actors = createChesterTrafficState();
  const bus = actors.find(actor => actor.kind === 'bus');
  const vehicle = { x: 24, z: bus.z - 0.1, heading: Math.PI / 4, halfLength: 2.45, halfWidth: 1.15 };
  for (let i = 0; i < 180; i += 1) advanceChesterTraffic(actors, 0.1, { vehicle });
  const farEnd = vehicle.x + Math.SQRT1_2 * (vehicle.halfLength + vehicle.halfWidth);
  assert.equal(bus.speed, 0);
  assert.equal(bus.reason, 'player-car');
  assert.ok(bus.x - bus.halfLength >= farEnd + 0.44);
  const stopped = bus.x;
  for (let i = 0; i < 11; i += 1) advanceChesterTraffic(actors, 0.1);
  assert.ok(bus.x < stopped - 1, 'bus does not stay locked to an abandoned blocker');
});

test('a westbound car clears a rear-only pinch without advancing into a front blocker', () => {
  // Captured by the 100 ms family-driveway replay, with the real sedan's
  // yaw-projected footprint. The Market wall at its rear prevents the
  // sedan pulling aside until the saloon moves away from its nose.
  const actors = createChesterTrafficState();
  const saloon = actors.find(actor => actor.kind === 'saloon');
  Object.assign(saloon, { x: 17.96455309, speed: 0 });
  const car = { x: 19.89, z: 16.56, heading: -2.15, halfWidth: 0.921, halfLength: 2.441 };
  const start = saloon.x;
  for (let i = 0; i < 20; i++) advanceChesterTraffic(actors, 0.1, { vehicle: car });
  assert.ok(saloon.x < start - 1, 'moving forward separates the existing rear-only overlap');
  const blocker = { x: saloon.x - 3, z: saloon.z, heading: Math.PI / 2, halfWidth: 0.921, halfLength: 2.441 };
  const stopped = saloon.x;
  for (let i = 0; i < 20; i++) advanceChesterTraffic(actors, 0.1, { vehicle: blocker });
  assert.equal(saloon.x, stopped, 'a frontal overlap remains blocked');
  assert.equal(saloon.reason, 'player-car');
});

test('foot crossing stops the westbound bus; without a blocker it physically dwells at Main & 7th', () => {
  const actors = createChesterTrafficState();
  const bus = actors.find(actor => actor.kind === 'bus');
  const player = { x: 26, z: bus.z };
  for (let i = 0; i < 140; i += 1) advanceChesterTraffic(actors, 0.10, { player });
  assert.equal(bus.reason, 'player-foot');
  assert.ok(bus.x - bus.halfLength >= player.x + 0.42 + 0.44);
  let dwell = 0;
  for (let i = 0; i < 145; i += 1) {
    advanceChesterTraffic(actors, 0.10);
    if (Math.abs(bus.x - BUS_STOP.x) < 0.07 && bus.speed < 0.25) dwell += 0.10;
  }
  assert.ok(dwell >= 4.3, 'a visible dwell rather than a pass-through: '+dwell);
  assert.ok(bus.served && bus.x < BUS_STOP.x - 10);
});

test('the same moving meshes expose solid body volumes to the player solver, including a longer coach', () => {
  const root = new Group();
  const traffic = buildChesterTraffic(root);
  const bus = traffic.snapshot().find(actor => actor.kind === 'bus');
  const busBox = traffic.obstacleBoxes().find(box => box.tag === bus.id);
  assert.ok(busBox.maxX - busBox.minX > 8.5);
  const mesh = root.getObjectByName(bus.id);
  assert.equal(mesh.position.x, bus.x, 'there is no one-frame stack of boxes at world origin');
  const sign = mesh.children.find(child => child.material.userData?.tggSign?.text === '77X CHARLOTTE');
  assert.ok(sign && sign.position.z > 4.45, 'route lettering is visible in front of the nose, not buried inside the body');
  assert.ok(mesh.children.length <= 9, 'merged bus body, glazing, route sign, wheels and lights');
  let drive = createVehicleState({ x: bus.x - 12, z: bus.z, heading: Math.PI / 2 });
  let maxImpact = 0;
  for (let i = 0; i < 360; i += 1) {
    drive = resolveVehicleFootprint(stepVehicle(drive, { throttle: 1 }), traffic.obstacleBoxes());
    maxImpact = Math.max(maxImpact, drive.impact);
  }
  assert.ok(drive.x + 1.3 + 1.15 <= busBox.minX + 0.01);
  assert.ok(maxImpact > 2, 'driver accumulates real bumper impact instead of crossing the mesh');
  traffic.update(0.1, { vehicle: { x: drive.x, z: drive.z, heading: drive.heading } });
  assert.equal(mesh.position.x, traffic.snapshot().find(actor => actor.id === bus.id).x);
});

test('in the actual Chester session a moving player vehicle and the approaching 77X stay separated', () => {
  const dom = installDom();
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name:'Traffic QA' }), backgroundId:'graft', careerId:'producer', now:10,
  }).profile;
  const save = createCareerSave({ profile, now:20 }).save;
  delete save.world.entry.starterGaragePending; // legacy on-street fixture
  const { session } = createHeadlessSession({ dom, save });
  session.start('family-home');
  session.enterScene('scene-neighborhood');
  session.debugEnterVehicle('driver');
  session.debugDrive({ x: 22, z: 14.35, speed: 14, heading: Math.PI / 2 });
  const collision = vehicleConfig(session.debugState.vehicle).collision;
  const nose = (collision.halfLength ?? 1.3) + (collision.halfWidth ?? collision.radius);
  const start = session.debugDriveState();
  let closest = Infinity;
  for (let i = 0; i < 180; i++) {
    session.debugTick(1 / 60);
    const body = session.debugDriveState();
    const bus = session.debugState.vehicles.find(actor => actor.id === 'chester-77x');
    const separation = bus.x - 4.45 - body.x - nose;
    closest = Math.min(closest, separation);
  }
  const car = session.debugDriveState();
  assert.equal(session.sceneName,'neighborhood');
  assert.ok(car.x > start.x + 2, 'car actually moved through the controller before contact');
  assert.ok(Math.abs(car.speed) < 0.6, 'head-on approach stopped the player body');
  assert.ok(closest > -0.05 && closest < 0.45, 'bumpers met without clipping: '+closest);
});
