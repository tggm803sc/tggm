/**
 * Pedestrian population manager tests.
 *
 * Covers the decisions a browser cannot easily prove: spawn/despawn radius,
 * per-profile caps, tier selection, stable identity across respawn and cleanup.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPopulationManager,
  populationProfile,
  POPULATION_PROFILES,
  tierForDistance,
  tierName,
  drawnTier,
} from '../src/world/game/pedestrian-population.js';
import { characterLodFor } from '../src/world/game/character-catalog.js';

function crowd(manager, points) {
  points.forEach(([id, x, z], index) => manager.admit(id, x, z, { seed: index }));
}

test('profiles scale caps and radii down toward mobile', () => {
  const pc = populationProfile('pc');
  const mobile = populationProfile('mobile');
  assert.ok(mobile.cap < pc.cap, 'mobile draws fewer people');
  assert.ok(mobile.spawnRadius < pc.spawnRadius, 'mobile spawns closer');
  assert.ok(mobile.despawnRadius < pc.despawnRadius);
  assert.equal(populationProfile('nonsense').cap, POPULATION_PROFILES.pc.cap, 'unknown profile falls back');
});

test('tiers step down with distance: authored, proxy, hidden', () => {
  const manager = createPopulationManager({ profile: 'pc', focus: { x: 0, z: 0 } });
  crowd(manager, [['near', 0, 5], ['mid', 0, 40], ['far', 0, 80]]);
  manager.update({ x: 0, z: 0 });
  const byId = new Map(manager.residents.map((entry) => [entry.id, entry]));
  assert.equal(byId.get('near').tier, 0, 'inside near radius stays authored');
  assert.equal(byId.get('mid').tier, 1, 'mid distance uses the proxy');
  assert.equal(byId.get('far').tier, 2, 'beyond mid radius draws nothing');
  assert.equal(byId.get('far').active, true, 'still resident, just cheap');
});

test('beyond the despawn radius a pedestrian is despawned', () => {
  const manager = createPopulationManager({ profile: 'pc', focus: { x: 0, z: 0 } });
  crowd(manager, [['gone', 0, 400]]);
  manager.update({ x: 0, z: 0 });
  const entry = manager.residents[0];
  assert.equal(entry.state, 'despawned');
  assert.equal(entry.active, false);
  assert.equal(manager.stats().active, 0);
});

test('the cap keeps the nearest faces and parks the rest', () => {
  const manager = createPopulationManager({ profile: 'low', focus: { x: 0, z: 0 } });
  const cap = populationProfile('low').cap;
  const points = [];
  for (let i = 0; i < cap + 5; i += 1) points.push([`p${i}`, 0, 2 + i * 3]);
  crowd(manager, points);
  manager.update({ x: 0, z: 0 });
  const stats = manager.stats();
  assert.equal(stats.active, cap, 'never more than the cap is active');
  assert.equal(stats.capped, 5);
  const nearest = manager.residents.find((entry) => entry.id === 'p0');
  assert.equal(nearest.active, true, 'nearest stays active');
});

test('update reports only entries whose representation changed', () => {
  const manager = createPopulationManager({ profile: 'pc', focus: { x: 0, z: 0 } });
  crowd(manager, [['a', 0, 5]]);
  const first = manager.update({ x: 0, z: 0 });
  assert.equal(first.length, 1, 'first pass reports the entry');
  const second = manager.update({ x: 0, z: 0 });
  assert.equal(second.length, 0, 'unchanged entries are not re-reported');
  const third = manager.update({ x: 0, z: 60 });
  assert.equal(third.length, 1, 'moving the focus changes the tier');
});

test('identity is stable so a respawn reuses the same character', () => {
  const manager = createPopulationManager({ profile: 'pc' });
  manager.admit('walker:neon-room', 40, -40, { seed: 3 });
  const before = manager.residents[0].identity;
  manager.release('walker:neon-room');
  assert.equal(manager.residents.length, 0, 'release removes the slot');
  manager.admit('walker:neon-room', 40, -40, { seed: 3 });
  assert.equal(manager.residents[0].identity, before);
});

test('the LOD chain and the crowd tiers are one mapping', () => {
  assert.deepEqual(
    [0, 21.9, 22, 54.9, 55].map((distance) => tierForDistance(distance, { nearRadius: 22, midRadius: 55 })),
    [0, 0, 1, 1, 2],
    'a threshold is inclusive, as CHARACTER_LOD documents',
  );
  assert.deepEqual(
    [0, 15.9, 16, 41, 42].map((distance) =>
      tierName(tierForDistance(distance, { nearRadius: 16, midRadius: 42 })),
    ),
    ['authored', 'authored', 'proxy', 'proxy', 'hidden'],
  );
  assert.equal(characterLodFor(42), 'hidden');
  assert.equal(characterLodFor(41.9), 'proxy');
});

test('the drawn level comes from the visible LOD child, not a stale getter', () => {
  const levels = [
    { object: { visible: false } },
    { object: { visible: true } },
    { object: { visible: false } },
  ];
  const lod = { visible: true, levels, getCurrentLevel: () => 0 };
  assert.equal(drawnTier(lod), 1, 'the proxy is drawn even though getCurrentLevel says 0');
  assert.equal(tierName(drawnTier(lod)), 'proxy');
  assert.equal(drawnTier({ ...lod, visible: false }), null, 'a hidden LOD draws nothing');
  assert.equal(tierName(null), 'none');
});

test('a moved pedestrian is tiered from where it is now', () => {
  const manager = createPopulationManager({ profile: 'pc', focus: { x: 0, z: 0 } });
  manager.admit('walker', 0, 1);
  manager.update({ x: 0, z: 0 });
  assert.equal(manager.tierOf('walker'), 0);
  assert.equal(manager.move('walker', 0, 80), true);
  manager.update({ x: 0, z: 0 });
  assert.equal(manager.tierOf('walker'), 2, 'walking away is what changes the tier');
  assert.equal(manager.tierOf('nobody'), null);
  assert.equal(manager.move('nobody', 0, 0), false);
});

test('switching profile re-caps without dropping residents', () => {
  const manager = createPopulationManager({ profile: 'pc', focus: { x: 0, z: 0 } });
  crowd(manager, [['a', 0, 2], ['b', 0, 4], ['c', 0, 6], ['d', 0, 8], ['e', 0, 10], ['f', 0, 12], ['g', 0, 14], ['h', 0, 16], ['i', 0, 18], ['j', 0, 20]]);
  manager.update({ x: 0, z: 0 });
  assert.equal(manager.stats().active, 10);
  manager.setProfile('mobile');
  manager.update({ x: 0, z: 0 });
  assert.equal(manager.stats().active, populationProfile('mobile').cap);
  assert.equal(manager.stats().resident, 10, 'nobody is deleted by a profile change');
});
