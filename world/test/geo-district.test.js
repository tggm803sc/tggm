import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Group } from 'three';
import { attachRealPlace, buildRealPlace } from '../src/world/geo/district.js';

const load = async slug => JSON.parse(await readFile(new URL(`../public/geo/${slug}.json`, import.meta.url), 'utf8'));

const chester = await load('chester');
const corridor = await load('i77');

test('a real place assembles terrain, streets, buildings and water together', async () => {
  const place = await buildRealPlace('chester', {
    dataset: chester,
    quality: 'balanced',
    radius: 900,
    transform: { x: 10, z: -25 },
    layers: { residential: true, residentialCentre: { x: 10, z: -25 }, residentialRadius: 120, homeCount: 4 },
  });
  assert.equal(place.data.place, chester.place);
  assert.ok(place.root.children.length >= 3);
  assert.ok(place.stats.draws > 3 && place.stats.draws < 60, `draws ${place.stats.draws}`);
  assert.ok(place.stats.triangles > 5000, `triangles ${place.stats.triangles}`);
  assert.ok(place.parts.some(p => p.name === 'terrain'));
  assert.ok(place.parts.some(p => p.name === 'streets'));
  assert.ok(place.parts.some(p => p.name === 'buildings'));
  assert.equal(place.stats.license, 'ODbL-1.0');
  assert.match(place.stats.attribution, /OpenStreetMap/);
  assert.ok(place.colliders.length > 10);
  assert.ok(place.grounds.length > 0);
  // Every collider is a usable AABB.
  for (const c of place.colliders.slice(0, 40)) {
    assert.ok(c.maxX > c.minX && c.maxZ > c.minZ && Number.isFinite(c.maxY));
  }
  place.dispose();
  assert.equal(place.root.children.length, 0);
});

test('the interstate corridor builds a drivable fabric from the real extract', async () => {
  const place = await buildRealPlace('i77', {
    dataset: corridor,
    quality: 'low',
    radius: 1600,
    layers: { interstate: true },
  });
  const interstate = place.parts.find(p => p.name === 'interstate');
  assert.ok(interstate, 'interstate layer ran');
  assert.ok(interstate.stats.bridgeCount >= 10, `bridges ${interstate.stats.bridgeCount}`);
  assert.ok(interstate.stats.draws <= 24);
  assert.ok(place.stats.triangles > 20000);
  place.dispose();
});

test('quality presets trade geometry for frames', async () => {
  const high = await buildRealPlace('chester', { dataset: chester, quality: 'high', radius: 700 });
  const low = await buildRealPlace('chester', { dataset: chester, quality: 'low', radius: 700 });
  assert.ok(high.stats.triangles > low.stats.triangles, `${high.stats.triangles} vs ${low.stats.triangles}`);
  assert.ok(low.stats.draws <= high.stats.draws + 2);
  high.dispose();
  low.dispose();
});

test('a dataset without provenance cannot be assembled', async () => {
  await assert.rejects(
    buildRealPlace('chester', { dataset: { ...chester, provenance: {} } }),
    /provenance/i,
  );
});

test('the same place builds identically twice', async () => {
  const first = await buildRealPlace('chester', { dataset: chester, quality: 'balanced', radius: 600 });
  const second = await buildRealPlace('chester', { dataset: chester, quality: 'balanced', radius: 600 });
  assert.equal(first.stats.triangles, second.stats.triangles);
  assert.equal(first.stats.draws, second.stats.draws);
  assert.equal(first.colliders.length, second.colliders.length);
  first.dispose();
  second.dispose();
});


test('real Chester terrain and imported buildings leave the authored exit open at every quality', async () => {
  const clearing = { minX: -90, maxX: 110, minZ: -35, maxZ: 65 };
  for (const quality of ['low','balanced','high']) {
    const place = await buildRealPlace('chester', { dataset: chester, quality, radius: 900,
      transform: { x: 0, z: -70 },
      layers: { flatten: [{ x: 10, z: 84, r: 190 }], clearings: [clearing] } });
    for (let x = -62; x <= 86; x += 2) {
      for (const z of [8,12,16]) assert.ok(Math.abs(place.heightAt(x,z)) < 1e-6, 'road terrain is flat');
    }
    const pos = place.terrain.mesh.geometry.getAttribute('position');
    for (let i=0;i<pos.count;i++) {
      if (pos.getX(i)>-125 && pos.getX(i)<140 && pos.getZ(i)>-65 && pos.getZ(i)<85)
        assert.ok(Math.abs(pos.getY(i))<1e-6, 'nearby DEM vertices cannot bury road');
    }
    assert.ok(place.colliders.every(b => b.maxX<=clearing.minX || b.minX>=clearing.maxX || b.maxZ<=clearing.minZ || b.minZ>=clearing.maxZ));
    place.dispose();
  }
});

test('mobile scenery streams near the route and releases stale scene loads', async () => {
  const root = new Group();
  const geo = attachRealPlace(root, 'chester', {
    dataset: chester,
    quality: 'low',
    radius: 100,
    residency: { x: 0, z: 0, loadWithin: 40, releaseBeyond: 60 },
  });
  assert.equal(await geo.promise, null);
  geo.update({ x: 20, z: 0 });
  const first = await geo.promise;
  assert.equal(first.root.parent, root);
  geo.update({ x: 50, z: 0 });
  assert.equal(geo.place, first);
  geo.update({ x: 75, z: 0 });
  assert.equal(root.children.length, 0);
  geo.update({ x: 20, z: 0 });
  geo.dispose();
  assert.equal(await geo.promise, null);
  assert.equal(root.children.length, 0);
});
