import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSchedule, resolvePlace, DEFAULT_SCHEDULE, ACTIVITIES } from '../src/world/game/npc-schedule.js';
import { DISTRICTS, findRoute, connectedDistricts, travelCost, districtIds } from '../src/world/game/district-connect.js';
import { BUSINESSES, businessesInDistrict, findBusiness, isOpen, openBusinesses } from '../src/world/game/city-business.js';
import { crowdDensity, pedestrianCount, isRushHour, isNightHour, HOUR_DENSITY } from '../src/world/game/crowd-schedule.js';

test('npc schedule: buildSchedule returns schedule with get', () => {
  const sched = buildSchedule({ seed: 'alice-1' });
  assert.equal(typeof sched.get, 'function', 'get is a function');
  assert.equal(typeof sched.currentActivity, 'function', 'currentActivity is a function');
  assert.equal(typeof sched.currentPlace, 'function', 'currentPlace is a function');
});

test('npc schedule: sleep at night, work by day', () => {
  const sched = buildSchedule({ seed: 'alice-1' });
  const at2am = sched.get(2);
  assert.equal(at2am.activity, 'sleep', 'sleeping at 2am');
  const at10am = sched.get(10);
  assert.equal(at10am.activity, 'work', 'working at 10am');
  const at7pm = sched.get(19);
  assert.equal(at7pm.activity, 'socialise', 'socialising at 7pm');
});

test('npc schedule: schedule has all 24 hours', () => {
  const sched = buildSchedule({ seed: 'alice-1' });
  let count = 0;
  for (let h = 0; h < 24; h += 1) {
    const entry = sched.get(h);
    assert.ok(entry, `entry at hour ${h}`);
    assert.ok(ACTIVITIES.includes(entry.activity) || entry.activity === 'wake', `valid activity at hour ${h}`);
    count += 1;
  }
  assert.equal(count, 24, '24 hourly entries');
});

test('npc schedule: same seed gives same schedule', () => {
  const a = buildSchedule({ seed: 'carol-3' });
  const b = buildSchedule({ seed: 'carol-3' });
  for (let h = 0; h < 24; h += 1) {
    assert.deepEqual(a.get(h), b.get(h), `same schedule at hour ${h}`);
  }
});

test('npc schedule: resolvePlace finds district', () => {
  const result = resolvePlace('chester', DISTRICTS ? Object.values(DISTRICTS) : [], []);
  assert.ok(result, 'district resolved');
  assert.equal(result.type, 'district');
});

test('npc schedule: resolvePlace returns unknown place for unknown', () => {
  const result = resolvePlace('nowhere', [], []);
  assert.ok(result, 'unknown place resolved');
  assert.equal(result.type, 'unknown');
  assert.equal(result.label, 'nowhere');
});

test('district connect: DISTRICTS has chester and midtown', () => {
  assert.ok(DISTRICTS.chester, 'chester district exists');
  assert.ok(DISTRICTS.midtown, 'midtown district exists');
});

test('district connect: findRoute chester to midtown', () => {
  const route = findRoute('chester', 'midtown');
  assert.ok(route, 'route found');
  assert.equal(route.distance, 4.2);
  assert.equal(route.driveMinutes, 12);
});

test('district connect: findRoute returns null for unknown pair', () => {
  assert.equal(findRoute('nowhere', 'somewhere'), null);
});

test('district connect: connectedDistricts', () => {
  const conns = connectedDistricts('chester');
  assert.ok(conns.length > 0, 'chester has connections');
  const ids = conns.map((c) => c.id);
  assert.ok(ids.includes('midtown') || ids.includes('east-lofts'), 'connects to midtown or east-lofts');
});

test('district connect: travelCost', () => {
  const cost = travelCost('chester', 'midtown', 'drive');
  assert.ok(cost, 'travel cost found');
  assert.equal(cost.minutes, 12);
  assert.equal(cost.mode, 'drive');
});

test('district connect: travelCost walk is null for harborline', () => {
  const cost = travelCost('midtown', 'harborline', 'walk');
  assert.equal(cost.minutes, null, 'no walking to harborline');
});

test('city business: BUSINESSES has entries', () => {
  assert.ok(BUSINESSES['meridian-office'], 'meridian office exists');
  assert.ok(BUSINESSES['cheshire-cafe'], 'cheshire cafe exists');
});

test('city business: businessesInDistrict', () => {
  const chesterBiz = businessesInDistrict('chester');
  assert.ok(chesterBiz.length > 0, 'chester has businesses');
  assert.ok(chesterBiz.some((b) => b.id === 'cheshire-cafe'), 'cheshire cafe in chester');
});

test('city business: findBusiness', () => {
  const b = findBusiness('midtown-grill');
  assert.ok(b, 'midtown grill found');
  assert.equal(b.type, 'restaurant');
});

test('city business: isOpen and isClosed', () => {
  assert.ok(isOpen('cheshire-cafe', 9), 'cafe open at 9am');
  assert.ok(!isOpen('cheshire-cafe', 20), 'cafe closed at 8pm');
  assert.ok(isOpen('midtown-grill', 20), 'grill open at 8pm');
  assert.ok(!isOpen('midtown-grill', 7), 'grill closed at 7am');
});

test('city business: openBusinesses returns subset', () => {
  const at9 = openBusinesses(9);
  assert.ok(at9.length > 0, 'businesses open at 9am');
  assert.ok(at9.some((b) => b.id === 'cheshire-cafe'), 'cafe open at 9');
  const at3am = openBusinesses(3);
  assert.equal(at3am.length, 0, 'no businesses open at 3am');
});

test('crowd schedule: crowdDensity between 0 and 1', () => {
  for (let h = 0; h < 24; h += 1) {
    const d = crowdDensity('midtown', h);
    assert.ok(d >= 0 && d <= 1, `density at hour ${h} is ${d}`);
  }
});

test('crowd schedule: night is lower than day', () => {
  const night = crowdDensity('midtown', 3);
  const day = crowdDensity('midtown', 12);
  assert.ok(night < day, `night density ${night} < day density ${day}`);
});

test('crowd schedule: rush hour is high', () => {
  const rush = crowdDensity('midtown', 17);
  const midday = crowdDensity('midtown', 14);
  assert.ok(rush >= midday, 'rush hour density >= midday');
});

test('crowd schedule: pedestrianCount', () => {
  const count = pedestrianCount('midtown', 12);
  assert.ok(count >= 0, 'count is non-negative');
  assert.ok(count <= 48, 'count does not exceed max for midtown');
});

test('crowd schedule: isRushHour', () => {
  assert.ok(isRushHour(8), '8am is rush hour');
  assert.ok(isRushHour(17), '5pm is rush hour');
  assert.ok(!isRushHour(14), '2pm is not rush hour');
});

test('crowd schedule: isNightHour', () => {
  assert.ok(isNightHour(3), '3am is night');
  assert.ok(isNightHour(23), '11pm is night');
  assert.ok(!isNightHour(12), 'noon is not night');
});
