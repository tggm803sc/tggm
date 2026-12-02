import test from 'node:test';
import assert from 'node:assert/strict';
import { canCargoVanOccupy, canCargoVanOccupyWithTraffic, CARGO_VAN_NAVIGATION } from '../src/airport-cargo-navigation.js';

test('cargo van can use city streets, the access spur and airport apron', () => {
  assert.equal(canCargoVanOccupy(39, 39), true);
  assert.equal(canCargoVanOccupy(273, -120), true);
  assert.equal(canCargoVanOccupy(350, -120), true);
  assert.equal(canCargoVanOccupy(410, -120), true);
  assert.equal(canCargoVanOccupy(535, -120), true);
});

test('cargo van cannot leave the connected city-to-airport route', () => {
  assert.equal(canCargoVanOccupy(400, 0), false);
  assert.equal(canCargoVanOccupy(600, -120), false);
  assert.equal(canCargoVanOccupy(0, 400), false);
  assert.equal(canCargoVanOccupy(Number.NaN, -120), false);
});

test('city blocks and airport structures remain collision obstacles', () => {
  assert.equal(canCargoVanOccupy(0, 0), false);
  assert.equal(canCargoVanOccupy(436, -168), false);
  assert.equal(canCargoVanOccupy(540, -80), false);
  assert.equal(canCargoVanOccupy(546, -70), false);
  assert.equal(CARGO_VAN_NAVIGATION.obstacles.length, 3);
});

test('the access spur connects continuously to the airport apron boundary', () => {
  assert.equal(canCargoVanOccupy(357, -120), true);
  assert.equal(canCargoVanOccupy(358, -120), true);
  assert.equal(canCargoVanOccupy(359, -120), true);
});

test('cargo van stops short of live traffic vehicles while keeping open lanes usable', () => {
  assert.equal(canCargoVanOccupyWithTraffic(40, 40, [{ x: 42, z: 40 }]), false);
  assert.equal(canCargoVanOccupyWithTraffic(40, 40, [{ x: 50, z: 40 }]), true);
  assert.equal(canCargoVanOccupyWithTraffic(0, 0, [{ x: 50, z: 40 }]), false);
  assert.equal(canCargoVanOccupyWithTraffic(40, 40, 'invalid'), false);
  assert.equal(canCargoVanOccupyWithTraffic(40, 40, [], -1), false);
});
