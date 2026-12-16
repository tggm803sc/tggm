import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { buildDistrict } from '../src/world/game/city.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { DISTRICT_ROADS } from '../src/world/data/district.js';
import { NEON_FRONTAGE, neonDeliveryPose, neonForecourtMode } from '../src/world/game/neon-room-forecourt.js';

const dom = installDom();
test.after(() => dom.restore());

test('one real Neon Room frontage changes with venue hours, without duplicating a booked queue', () => {
  assert.equal(neonForecourtMode(12), 'delivery');
  assert.equal(neonForecourtMode(16), 'quiet');
  assert.equal(neonForecourtMode(20.99), 'quiet');
  assert.equal(neonForecourtMode(21), 'queue');
  assert.equal(neonForecourtMode(2), 'queue');
  assert.equal(neonForecourtMode(2, true), 'booking');
  assert.equal(neonForecourtMode(5), 'quiet');
  assert.equal(neonForecourtMode(29), 'quiet');
});

test('the mobile district renders the trolley transfer and a modest line on the open pavement', () => {
  const s = buildDistrict({ hour: 12, quality: 'mobile', settings: { detail: 'low', dynamicLights: 0, propDensity: 0.5 } });
  const layer = s.root.getObjectByName('neon-room-forecourt-life');
  assert.ok(layer);
  const day = layer.getObjectByName('neon-room-day-delivery');
  const queue = layer.getObjectByName('neon-room-night-queue');
  const points = [...NEON_FRONTAGE.queue];
  for (let seconds = 0; seconds <= 16; seconds += 0.1) {
    const pose = neonDeliveryPose(seconds);
    points.push(pose, { x: pose.x, z: pose.z - Math.cos(pose.heading) * 0.62 });
  }
  points.push({ x: NEON_FRONTAGE.cartX + 0.72, z: NEON_FRONTAGE.doorZ });
  for (const { x, z } of points) {
    assert.equal(blockedByCapsule(s.colliders, x, z, 0), null, 'clear pavement at ' + [x, z]);
    assert.ok(DISTRICT_ROADS.every(road => Math.abs(x - road.x) > road.w / 2 + 0.42 || Math.abs(z - road.z) > road.d / 2 + 0.42));
    assert.ok(Math.hypot(40 - x, -32 - z) > 4, 'leaves the Neon Room threshold clear');
  }
  s.animate(1, { hour: 12 });
  const first = s.forecourtSnapshot();
  s.animate(4, { hour: 12 });
  const moved = s.forecourtSnapshot();
  assert.ok(moved.delivery.z < first.delivery.z);
  assert.equal(moved.delivery.loaded, true);
  assert.equal(day.getObjectByName('neon-room-delivery-on-cart').visible, true);
  assert.ok(day.visible && !queue.visible);
  let deliveryMeshes = 0;
  day.traverseVisible(node => { if (node.isMesh) deliveryMeshes += 1; });
  assert.ok(deliveryMeshes <= 22, 'the background beat keeps a mobile mesh ceiling');
  s.animate(8, { hour: 12 });
  assert.ok(day.getObjectByName('neon-room-delivery-at-door').visible);
  assert.ok(!day.getObjectByName('neon-room-delivery-on-cart').visible);
  s.animate(2, { hour: 12, reducedMotion: true });
  assert.ok(s.forecourtSnapshot().delivery.unloaded);
  s.animate(9, { hour: 22 });
  assert.deepEqual(s.forecourtSnapshot(), { mode: 'queue', delivery: null, queueCount: 3 });
  assert.ok(queue.visible && !day.visible);
  s.setEvents([{ venueId: 'neon-room', venueName: 'The Neon Room', label: 'Confirmed show', entrance: { x: 40, z: -32 } }]);
  s.animate(10, { hour: 22 });
  assert.equal(s.forecourtSnapshot().mode, 'booking');
  assert.equal(queue.visible, false);
  assert.ok(s.root.getObjectByName('district-bookings').children.length > 1);
});
