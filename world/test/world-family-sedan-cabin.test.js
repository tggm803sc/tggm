import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { installDom } from './fixtures/headless-dom.js';

const dom = installDom();
after(() => dom.restore());

test('Horizon gains a distinctive two-screen cabin without changing shared driver contracts', () => {
  const car = buildVehicle('family-sedan');
  const gt = buildVehicle('performance-sedan');
  const { instruments, controls, wheelGrips, pedalContacts, seatCushions, doors } = car.userData;
  assert.equal(instruments.horizon, true);
  assert.equal(gt.userData.instruments.horizon, false);
  assert.equal(instruments.centre.mesh.name, 'horizon-status-screen');
  assert.equal(gt.userData.instruments.centre.mesh.name, 'sedan-centre-screen');
  assert.ok(instruments.centre.canvas.width > instruments.centre.canvas.height);
  assert.ok(instruments.centre.canvas.width * instruments.centre.canvas.height <
    gt.userData.instruments.centre.canvas.width * gt.userData.instruments.centre.canvas.height);
  assert.equal(seatCushions.length, 4);
  assert.notEqual(seatCushions[0].material.color.getHexString(), gt.userData.seatCushions[0].material.color.getHexString());
  assert.equal(car.userData.seats.length, 4);
  assert.equal(Object.keys(doors).length, 4);
  assert.equal(wheelGrips.left.parent, controls.steeringWheel);
  assert.equal(pedalContacts.brake.parent, controls.brakePedal);
  assert.equal(pedalContacts.accelerator.parent, controls.accelerator);
  // The landscape screen remains below and to the right of the fixed speed cluster.
  const cluster = instruments.screen.mesh.getWorldPosition(new Vector3());
  const console = instruments.centre.mesh.getWorldPosition(new Vector3());
  assert.ok(console.x > cluster.x && console.y < cluster.y);
});

test('live Horizon canvas presents true mph, fuel, drive and reverse without a false camera feed', () => {
  const car = buildVehicle('family-sedan');
  const { instruments, updateInstruments } = car.userData;
  const cluster = [];
  const centre = [];
  instruments.screen.ctx.fillText = (text) => cluster.push(text);
  instruments.centre.ctx.fillText = (text) => centre.push(text);
  const values = { speed: 22.35, fuel: 14, direction: 'D', engine: 'running' };
  assert.equal(updateInstruments(car, values), true);
  assert.equal(instruments.speedKmh, 80);
  assert.equal(instruments.speedMph, 50);
  assert.ok(cluster.includes('50') && cluster.includes('MPH') && cluster.includes('FUEL 14%'));
  assert.ok(centre.includes('MERIDIAN HORIZON') && centre.includes('GEAR D   ·   READY'));
  const texts = cluster.length + centre.length;
  updateInstruments(car, values);
  assert.equal(cluster.length + centre.length, texts, 'unchanged inputs do not repaint the canvases');

  cluster.length = 0;
  centre.length = 0;
  updateInstruments(car, { ...values, speed: -2.2, direction: 'R', brake: 1 });
  assert.equal(instruments.speedMph, 5);
  assert.equal(instruments.reversing, true);
  assert.ok(cluster.includes('R') && cluster.includes('BRAKE'));
  assert.ok(centre.includes('HORIZON · REVERSE') && centre.includes('NO CAMERA FEED'));
  assert.ok(!centre.some((line) => line.includes('REV CAM')));
});
