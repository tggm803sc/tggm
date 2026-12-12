import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildResidential } from '../src/world/geo/residential.js';
import { buildingCentre } from '../src/world/geo/dataset.js';

const rockHill = JSON.parse(await readFile(new URL('../public/geo/rock-hill.json', import.meta.url), 'utf8'));

const options = { quality: 'high', radius: 500, homes: 8, transform: { x: 40, z: -60 } };

test('builds several real homes from the OSM footprints', () => {
  const neighbourhood = buildResidential(rockHill, options);
  assert.ok(neighbourhood.homes.length > 5, `homes ${neighbourhood.homes.length}`);
  assert.equal(neighbourhood.homes.length, 8);
  for (const home of neighbourhood.homes) {
    // Each home is anchored on a real dataset building id.
    assert.ok(rockHill.buildings.some(b => b.id === home.id), `unknown id ${home.id}`);
    assert.ok(Number.isFinite(home.x) && Number.isFinite(home.z));
    assert.ok(home.height >= 3);
  }
  neighbourhood.dispose();
});

test('geometry is merged into a handful of draws', () => {
  const neighbourhood = buildResidential(rockHill, options);
  assert.ok(neighbourhood.stats.draws > 0);
  assert.ok(neighbourhood.stats.draws < 20, `draws ${neighbourhood.stats.draws}`);
  assert.equal(neighbourhood.group.children.length, neighbourhood.stats.draws);
  assert.ok(neighbourhood.stats.triangles > 2000, `triangles ${neighbourhood.stats.triangles}`);
  neighbourhood.dispose();
});

test('homes stay inside the radius they were asked for', () => {
  const neighbourhood = buildResidential(rockHill, { ...options, centre: { x: 0, z: 0 } });
  for (const home of neighbourhood.homes) {
    const source = rockHill.buildings.find(b => b.id === home.id);
    const centre = buildingCentre(source);
    assert.ok(Math.hypot(centre.x, centre.z) <= 500 + 1e-6, `home ${home.id} outside radius`);
  }
  neighbourhood.dispose();
});

test('one collider per home body, and no home inside another', () => {
  const neighbourhood = buildResidential(rockHill, options);
  const bodies = neighbourhood.colliders.filter(c => c.tag === 'house');
  assert.equal(bodies.length, neighbourhood.homes.length);
  const garages = neighbourhood.colliders.filter(c => c.tag === 'garage');
  assert.ok(garages.length > 0, 'garages are collidable too');

  const inside = (collider, x, z) =>
    x > collider.minX && x < collider.maxX && z > collider.minZ && z < collider.maxZ;

  for (const [index, home] of neighbourhood.homes.entries()) {
    assert.ok(inside(bodies[index], home.x, home.z), `own collider misses home ${home.id}`);
  }
  // Real parcels can share a wall, so colliders may touch; what must not happen
  // is two homes collapsing onto one rectangle, which would mean a transform bug.
  const keys = new Set(bodies.map(c => `${c.minX.toFixed(2)},${c.minZ.toFixed(2)},${c.maxX.toFixed(2)},${c.maxZ.toFixed(2)}`));
  assert.equal(keys.size, bodies.length, 'colliders are distinct');
  for (const collider of neighbourhood.colliders) {
    assert.ok(Number.isFinite(collider.minX) && Number.isFinite(collider.maxY));
    assert.ok(collider.maxX > collider.minX && collider.maxZ > collider.minZ);
    assert.ok(collider.maxY > 2);
  }
  neighbourhood.dispose();
});

test('the neighbourhood has the props a lot actually has', () => {
  const neighbourhood = buildResidential(rockHill, options);
  const { stats } = neighbourhood;
  assert.ok(stats.driveways >= stats.homes - 1, `driveways ${stats.driveways}`);
  assert.ok(stats.trees >= stats.homes, `trees ${stats.trees}`);
  assert.ok(stats.windows >= stats.homes, `windows ${stats.windows}`);
  assert.ok(stats.fences > 0);
  // The low profile is a smaller street, not a different one.
  const low = buildResidential(rockHill, { ...options, quality: 'low' });
  assert.ok(low.homes.length <= neighbourhood.homes.length);
  assert.ok(low.group.children.length <= neighbourhood.group.children.length);
  low.dispose();
  neighbourhood.dispose();
});

test('terrain sampler lifts every home off y=0', () => {
  const heightAt = (x, z) => 12 + Math.sin(x / 40) * 3 + Math.cos(z / 55) * 2;
  const neighbourhood = buildResidential(rockHill, { ...options, heightAt });
  for (const home of neighbourhood.homes) {
    assert.ok(Math.abs(home.groundY - heightAt(home.x, home.z)) < 1e-6);
    assert.ok(home.groundY > 5);
  }
  neighbourhood.dispose();
});

test('two builds of the same data are identical', () => {
  const first = buildResidential(rockHill, options);
  const second = buildResidential(rockHill, options);
  assert.deepEqual(first.stats, second.stats);
  assert.deepEqual(first.homes.map(h => [h.id, h.x, h.z]), second.homes.map(h => [h.id, h.x, h.z]));
  assert.equal(first.group.children.length, second.group.children.length);
  const firstTris = first.stats.triangles;
  first.dispose();
  second.dispose();
  assert.ok(firstTris > 0);
});

test('dispose releases geometry and empties the group', () => {
  const neighbourhood = buildResidential(rockHill, options);
  const meshes = [...neighbourhood.group.children];
  assert.ok(meshes.length > 0);
  neighbourhood.dispose();
  assert.equal(neighbourhood.group.children.length, 0);
  // Three keeps CPU-side attributes after dispose, so what we can prove is that
  // every mesh was detached and the geometry objects were the ones we built.
  for (const mesh of meshes) {
    assert.equal(mesh.parent, null);
    assert.ok(mesh.geometry.attributes.position.count > 0);
  }
});

test('an empty dataset produces an empty, valid result', () => {
  const empty = buildResidential({ buildings: [], roads: [] }, options);
  assert.equal(empty.homes.length, 0);
  assert.equal(empty.stats.draws, 0);
  assert.equal(empty.stats.triangles, 0);
  assert.deepEqual(empty.colliders, []);
  empty.dispose();
});
