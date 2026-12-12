import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group } from 'three';
import { attachRealPlace, buildRealPlace } from '../src/world/geo/district.js';
import { installDom } from './fixtures/headless-dom.js';
import { buildDistrict } from '../src/world/game/city.js';

const dataset = JSON.parse(readFileSync(new URL('../public/geo/charlotte.json', import.meta.url), 'utf8'));
const layers = {
  flatten: [{ x: 0, z: 0, r: 170 }],
  clearings: [{ minX: -290, maxX: 290, minZ: -270, maxZ: 310 }],
  exaggerate: 1.2,
};
const options = { dataset, quality: 'low', radius: 720, layers };
const step = (handle, p) => { for (let count = 0; count < 5; count++) handle.update(p); };

test('Charlotte keeps the authored map mounted and plugs the backdrop into the live geo tick', (t) => {
  const dom = installDom();
  t.after(() => dom.restore());
  const city = buildDistrict({ settings: { mobile: true, detail: 'low', propDensity: 0.45 } });
  assert.deepEqual(city.geoPlaces, [city.geo]);
  assert.ok(city.root.getObjectByName('district-skyline'));
  assert.ok(city.colliders.length > 0);
  assert.ok(city.grounds.length > 0);
  city.geo.dispose();
});

test('mobile builds at most one Charlotte cell per tick, preserves terrain and frees resident geometry', async () => {
  const root = new Group();
  const handle = attachRealPlace(root, 'charlotte', { ...options, buildingResidency: { maxTiles: 3 } });
  const place = await handle.promise;
  const terrain = place.terrain.mesh;
  assert.ok(terrain.parent);
  const { buildingResidency: stats } = place;
  assert.ok(stats.totalTiles > 3, 'uses the real Charlotte extract');
  assert.equal(stats.residentTiles, 0);
  step(handle, { x: 0, z: 0 });
  assert.equal(stats.residentTiles, 0, 'builds no opaque buildings outside central view');
  const east = { x: 219, z: -151 };
  handle.update(east);
  assert.equal(stats.residentTiles, 1);
  step(handle, east);
  assert.equal(stats.residentTiles, 3);
  const cells = place.root.getObjectByName('geo-buildings');
  assert.ok(cells.children.every(tile => tile.children.every(mesh => mesh.isMesh)));
  const first = cells.children[0];
  assert.ok(first.children[0].geometry.attributes.position.count > 0);
  let released = false;
  first.children[0].geometry.addEventListener('dispose', () => { released = true; });
  step(handle, { x: -214, z: 105 });
  assert.ok(released);
  assert.equal(first.parent, null);
  assert.equal(place.terrain.mesh, terrain);
  assert.equal(place.colliders.length, 0, 'decoration cannot introduce invisible barriers');
  handle.dispose();
  assert.equal(stats.residentTiles, 0);
  assert.equal(stats.triangles, 0);
  assert.equal(root.children.length, 0);
});

test('real mobile footprint vertex work declines without changing the base fabric', async () => {
  const fixed = await buildRealPlace('charlotte', options);
  const tiled = await buildRealPlace('charlotte', { ...options, buildingResidency: { maxTiles: 4 } });
  const baseFootprints = fixed.parts.find(part => part.name === 'buildings').stats;
  step(tiled, { x: 219, z: -151 });
  assert.ok(tiled.buildingResidency.buildings > 0);
  assert.ok(tiled.buildingResidency.triangles < baseFootprints.triangles / 2);
  assert.deepEqual(tiled.parts.filter(part => part.name !== 'buildings'),
    fixed.parts.filter(part => part.name !== 'buildings'));
  fixed.dispose();
  tiled.dispose();
});
