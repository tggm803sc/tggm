import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildRealPlace } from '../src/world/geo/district.js';
import { I77_DISTRICT_FEATURE_BANDS } from '../src/world/game/corridor-scene.js';

function zExtents(group) {
  return (group?.children || []).map(mesh => {
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox;
    return [min.z, max.z];
  });
}
test('the Rock Hill extract no longer puts its flat building shells or roads at the blue SC-9 sign', async () => {
  const data = JSON.parse(await readFile(new URL('../public/geo/rock-hill.json', import.meta.url)));
  const band = I77_DISTRICT_FEATURE_BANDS.rockHill;
  const settings = { dataset: data, quality: 'balanced', radius: 750, transform: { x: 16, z: 520 } };
  const clearings = [{ minX: -69, maxX: 130, ...band }];
  const old = await buildRealPlace('rock-hill', { ...settings, layers: { clearings } });
  const edited = await buildRealPlace('rock-hill', { ...settings, layers: { clearings, featureBand: band } });
  const foreground = old.colliders.filter(c => c.minZ <= 83 && c.maxZ >= 46 && c.maxX > -55 && c.minX < 75);
  assert.ok(foreground.length > 0, 'the real unbounded extract reproduces the SC-9 intrusion');
  for (const [groupName, partName] of [['geo-streets','streets'],['geo-buildings','buildings']]) {
    const bounds = zExtents(edited.root.getObjectByName(groupName));
    assert.ok(bounds.length, `preserve Rock Hill ${partName} scenery`);
    assert.ok(bounds.every(([min,max]) => min >= band.minZ-.01 && max <= band.maxZ+.01), `${partName} stay within their district`);
  }
  assert.ok(edited.colliders.length > 0);
  assert.ok(edited.colliders.every(c => c.minZ >= band.minZ && c.maxZ <= band.maxZ));
  assert.equal(edited.terrain.stats.triangles, old.terrain.stats.triangles);
  assert.equal(edited.heightAt(9,62), old.heightAt(9,62), 'restriction does not change elevation');
  old.dispose();
  edited.dispose();
});
test('the band removes a transformed footprint straddling an edge, not only a misplaced centre', async () => {
  const data = JSON.parse(await readFile(new URL('../public/geo/fort-mill.json', import.meta.url)));
  const band = I77_DISTRICT_FEATURE_BANDS.fortMill;
  const dataset = {
    ...data,
    roads: [],
    buildings: [
      { id: 'straddles', kind: 'retail', ring: [0,0,20,0,20,3,0,3,0,0], area: 60, cx: 10, cz: 1.5 },
      { id: 'inside', kind: 'retail', ring: [24,0,37,0,37,3,24,3,24,0], area: 39, cx: 30.5, cz: 1.5 },
    ],
  };
  const place = await buildRealPlace('fort-mill', {
    dataset,
    transform: { x: 100, z: band.minZ - 4, scale: 0.5, rotation: Math.PI/2 },
    layers: { terrain: false, water: false, streets: false, featureBand: band },
  });
  assert.equal(place.parts.find(p=>p.name==='buildings').stats.buildings,1);
  assert.ok(zExtents(place.root.getObjectByName('geo-buildings')).every(([min])=>min>=band.minZ));
  place.dispose();
});
