import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIGHTING_KEYFRAMES,
  TIME_OF_DAY,
  hourToTimeOfDay,
  lightingAtHour,
  wrapHour,
} from '../src/world/lighting.js';

function brightness(hex) {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return ((value >> 16) & 255) + ((value >> 8) & 255) + (value & 255);
}

test('the city clock selects night, day and dusk lighting', () => {
  assert.equal(hourToTimeOfDay(23), 'night');
  assert.equal(hourToTimeOfDay(2), 'night');
  assert.equal(hourToTimeOfDay(12), 'day');
  assert.equal(hourToTimeOfDay(18.5), 'dusk');
  assert.equal(hourToTimeOfDay(7), 'dusk');

  assert.equal(lightingAtHour(12).sky, TIME_OF_DAY.day.sky);
  assert.equal(lightingAtHour(23).sky, TIME_OF_DAY.night.sky);
  assert.equal(lightingAtHour(18.5).moon, TIME_OF_DAY.dusk.moon);
  assert.equal(lightingAtHour(12).label, 'Day');
  assert.equal(lightingAtHour(23).label, 'Night');
});

test('dawn and dusk blend instead of snapping between presets', () => {
  const night = lightingAtHour(5.5);
  const dawn = lightingAtHour(6.6);
  const morning = lightingAtHour(7.8);
  const day = lightingAtHour(8.5);
  assert.ok(brightness(dawn.sky) > brightness(night.sky), 'dawn should lift the night sky');
  assert.ok(brightness(morning.sky) > brightness(dawn.sky), 'morning should keep lifting');
  assert.ok(brightness(day.sky) > brightness(morning.sky), 'day should be brightest');

  const noon = lightingAtHour(13);
  assert.ok(noon.hemiIntensity > lightingAtHour(23).hemiIntensity);
  assert.ok(noon.exposure > 0 && noon.fogScale > lightingAtHour(23).fogScale);
  assert.ok(noon.moonPosition[1] > lightingAtHour(23).moonPosition[1], 'the sun climbs at noon');
  assert.notEqual(dawn.sky, night.sky);
});

test('lighting wraps past midnight and always returns valid values', () => {
  assert.equal(wrapHour(-2), 22);
  assert.equal(lightingAtHour(-2).sky, lightingAtHour(22).sky);
  assert.equal(lightingAtHour(24).sky, lightingAtHour(0).sky);
  assert.equal(lightingAtHour(48).sky, lightingAtHour(0).sky);

  for (const hour of [0, 3, 6, 7, 9, 12, 17, 18.5, 21, 23.99]) {
    const lit = lightingAtHour(hour);
    assert.match(lit.sky, /^#[0-9a-f]{6}$/);
    assert.match(lit.fog, /^#[0-9a-f]{6}$/);
    assert.ok(lit.moonPosition.every(Number.isFinite));
    assert.ok(lit.exposure > 0 && lit.fogScale > 0);
    assert.ok(['night', 'dusk', 'day'].includes(lit.mode));
  }
});

test('lighting keyframes cover the full day in order', () => {
  assert.ok(LIGHTING_KEYFRAMES.length >= 5);
  assert.equal(LIGHTING_KEYFRAMES[0].hour, 0);
  assert.equal(LIGHTING_KEYFRAMES[LIGHTING_KEYFRAMES.length - 1].hour, 24);
  for (let i = 1; i < LIGHTING_KEYFRAMES.length; i += 1) {
    assert.ok(LIGHTING_KEYFRAMES[i].hour > LIGHTING_KEYFRAMES[i - 1].hour);
    assert.ok(TIME_OF_DAY[LIGHTING_KEYFRAMES[i].mode]);
  }
});
