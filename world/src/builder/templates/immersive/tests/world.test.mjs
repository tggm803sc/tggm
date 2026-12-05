import test from 'node:test';
import assert from 'node:assert/strict';
import {
  QUALITY_SETTINGS,
  advanceWorld,
  createWorld,
  dayFactor,
  eventAt,
  interact,
  qualityReport,
  resolveCollision,
  skyColor,
  weatherFactor,
} from '../src/world.js';
import { activeEvent, eventModifiers } from '../src/simulation.js';

test('world clock advances and wraps into the next day', () => {
  const start = createWorld(7);
  const next = advanceWorld(start, 300, 1);
  assert.ok(next.day > start.day);
  assert.ok(next.time >= 0 && next.time < 24);
  assert.equal(next.interacted, 0);
});

test('weather changes over time and has a measurable factor', () => {
  let world = createWorld(3);
  for (let index = 0; index < 30; index += 1) world = advanceWorld(world, 1, 1);
  assert.ok(['clear', 'clouds', 'rain', 'storm'].includes(world.weather));
  assert.ok(weatherFactor('storm') > weatherFactor('clear'));
});

test('day and night produce different lighting', () => {
  assert.ok(dayFactor(12) > dayFactor(2));
  assert.notDeepEqual(skyColor(12, 'clear'), skyColor(2, 'clear'));
});

test('collision pushes the player out of a building footprint', () => {
  const resolved = resolveCollision({ x: 0, z: 0 }, 0.5, [{ x: 0, z: 0, w: 4, d: 4 }]);
  assert.ok(Math.abs(resolved.x) >= 2.4 || Math.abs(resolved.z) >= 2.4);
});

test('three interactions complete the city objective', () => {
  let world = createWorld(9);
  for (const id of ['a', 'b', 'c']) world = interact(world, id).world;
  assert.equal(world.interacted, 3);
  assert.equal(world.completed, true);
  assert.match(world.objective, /changed/i);
});

test('every quality profile is bounded and reports its renderer budget', () => {
  for (const id of Object.keys(QUALITY_SETTINGS)) {
    const report = qualityReport(id);
    assert.equal(report.id, id);
    assert.ok(report.pixelRatio > 0 && report.pixelRatio <= 2);
    assert.ok(report.rain > 0);
  }
});

test('4D events change traffic, crowd and audio modifiers', () => {
  const world = { ...createWorld(2), time: 21 };
  assert.equal(activeEvent(world).id, 'night-market');
  const mods = eventModifiers(world);
  assert.ok(mods.crowd > 1);
  assert.ok(mods.audio > 0);
  assert.equal(eventAt(8.5).id, 'rush-hour');
});
