import test from 'node:test';
import assert from 'node:assert/strict';
import { collectKeys, signLease } from '../src/world/life/apartments.js';
import { washUpAtApartmentSink } from '../src/world/life/apartment-wash-up.js';
import { readNeeds } from '../src/world/life/needs.js';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { moveCapsule, blockedByCapsule } from '../src/world/game/foot-physics.js';

const base = () => ({ profile: { cash: 4000 }, world: { day: 2, life: { activities: { count: 7, history: ['earned'] } } } });
const lease = (unitId = '2b') => signLease(base(), { unitId, day: 2 }).save;

test('2B sink is optional and requires the correct keys', () => {
  for (const save of [base(), lease(), collectKeys(lease('1a')).save]) {
    const result = washUpAtApartmentSink(save);
    assert.equal(result.ok, false);
    assert.equal(result.save, save);
  }
});

test('wash-up applies needs once per game day, persists, and preserves other life progress', () => {
  const before = collectKeys(lease()).save;
  const wash = washUpAtApartmentSink(before, { day: 3, at: 808 });
  assert.equal(wash.ok, true);
  assert.equal(wash.save.modified, 808);
  assert.equal(readNeeds(wash.save).comfort, readNeeds(before).comfort + 8);
  assert.equal(readNeeds(wash.save).stress, readNeeds(before).stress - 4);
  assert.equal(wash.save.profile.cash, before.profile.cash);
  assert.equal(wash.save.world.life.apartment, before.world.life.apartment);
  assert.deepEqual(wash.save.world.life.activities.history, ['earned']);
  assert.equal(wash.save.world.life.activities.count, 7);
  const restored = JSON.parse(JSON.stringify(wash.save));
  for (const day of [2, 3]) {
    const again = washUpAtApartmentSink(restored, { day });
    assert.equal(again.already, true);
    assert.equal(again.save, restored);
  }
  assert.equal(readNeeds(washUpAtApartmentSink(restored, { day: 4 }).save).comfort, readNeeds(before).comfort + 16);
});

test('the visible 2B wash-up prompt is in a clear, reachable bathroom aisle', () => {
  const scene = buildApartments({ settings: { dynamicLights: 0 } });
  const fixture = scene.homeAnchors.find(point => point.id === 'bathroom');
  assert.match(fixture.prompt, /wash up at the sink/i);
  assert.equal(blockedByCapsule(scene.colliders, fixture.x, fixture.z, 0), null);
  const entry = { x: 6.6, z: -0.48, y: 0 };
  const aisle = moveCapsule(entry, fixture.x - entry.x, 0, scene.colliders);
  assert.equal(aisle.blocked, false);
  assert.equal(moveCapsule({ ...aisle, y: 0 }, 0, fixture.z - aisle.z, scene.colliders).blocked, false);
  assert.ok(fixture.radius <= 0.75, 'cannot reach across the adjacent bathroom wall');
});
