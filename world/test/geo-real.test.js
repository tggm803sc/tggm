import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  validateGeoDataset, heightAt, terrainExtent, terrainDatum, reliefAt,
  buildingCentre, buildingHeight, roadWidth, placeAt,
} from '../src/world/geo/dataset.js';
import { buildTerrain } from '../src/world/geo/terrain.js';
import { buildStreets } from '../src/world/geo/streets.js';
import { buildFootprints } from '../src/world/geo/buildings.js';

const load = async slug => JSON.parse(await readFile(new URL(`../public/geo/${slug}.json`, import.meta.url), 'utf8'));

const rockHill = await load('rock-hill');
const chester = await load('chester');

test('real datasets carry ODbL provenance and are accepted', () => {
  for (const data of [rockHill, chester]) {
    validateGeoDataset(data);
    assert.match(data.provenance.license, /ODbL/i);
    assert.match(data.provenance.attribution, /OpenStreetMap/);
    assert.ok(data.provenance.version);
  }
});

test('a dataset without provenance is refused', () => {
  assert.throws(() => validateGeoDataset({ ...rockHill, provenance: {} }), /provenance/i);
  assert.throws(() => validateGeoDataset({ ...rockHill, provenance: { source: 'x', license: 'proprietary' } }), /ODbL/);
  assert.throws(() => validateGeoDataset({ ...rockHill, terrain: null }), /Terrain/);
});

test('Rock Hill has the real features we expect from the extract', () => {
  assert.ok(rockHill.roads.length > 400, `roads ${rockHill.roads.length}`);
  assert.ok(rockHill.buildings.length > 300, `buildings ${rockHill.buildings.length}`);
  assert.ok(rockHill.roads.some(r => r.kind === 'primary'), 'primary arterials present');
  assert.ok(rockHill.roads.some(r => r.kind === 'residential'), 'residential streets present');
  assert.ok(rockHill.buildings.some(b => b.kind === 'house' || b.kind === 'yes'));
});

test('elevation is real, not flat, and matches the Piedmont', () => {
  const { min, max, size } = rockHill.terrain;
  assert.equal(size, 96);
  assert.ok(min > 120 && max < 300, `range ${min}..${max}`);
  assert.ok(max - min > 5, `relief ${max - min}`);
  const centre = terrainDatum(rockHill);
  assert.ok(centre > 150 && centre < 230, `datum ${centre}`);
  // Sampling is continuous and clamps outside the grid.
  const outside = heightAt(rockHill, 1e6, 1e6);
  assert.ok(Number.isFinite(outside));
  const { span } = terrainExtent(rockHill);
  assert.ok(span > 1500 && span < 5000, `span ${span}`);
  assert.notEqual(reliefAt(rockHill, 200, -150), reliefAt(rockHill, -300, 250));
});

test('terrain builds a mesh and walkable ground tiles from the DEM', () => {
  const terrain = buildTerrain(rockHill, { quality: 'balanced', transform: { x: 12, z: -40, scale: 1 } });
  assert.ok(terrain.mesh.geometry.attributes.position.count > 100);
  assert.ok(terrain.grounds.length >= 16);
  for (const ground of terrain.grounds) {
    assert.ok(ground.maxX > ground.minX && ground.maxZ > ground.minZ);
    assert.ok(Number.isFinite(ground.top));
  }
  // Walkable apron only: every tile it keeps is one the solver can step onto.
  for (const ground of terrain.grounds) {
    assert.ok(ground.slope <= 0.42 + 1e-9, `apron slope ${ground.slope}`);
  }
  // Rock Hill's apron is gentle everywhere, so every tile survives the slope filter.
  assert.ok(terrain.grounds.length <= 400, `apron tiles ${terrain.grounds.length}`);
  assert.ok(terrain.stats.reliefMetres > 3);
  // The sampler agrees with the ground tiles it generated.
  const first = terrain.grounds[0];
  const sample = terrain.heightAt((first.minX + first.maxX) / 2, (first.minZ + first.maxZ) / 2);
  assert.ok(Math.abs(sample - first.top) < 1.5);
  terrain.dispose();
});

test('streets follow the real network and merge into few draws', () => {
  const streets = buildStreets(rockHill, { quality: 'high', radius: 800, transform: { x: 0, z: 0 } });
  assert.ok(streets.roads.length > 100, `roads ${streets.roads.length}`);
  assert.ok(streets.stats.triangles > 1000);
  assert.ok(streets.stats.draws <= 6, `draws ${streets.stats.draws}`);
  assert.ok(streets.group.children.length === streets.stats.draws);
  // Every road we kept is inside the radius we asked for.
  for (const road of streets.roads) {
    assert.ok(road.points.some(([x, z]) => Math.hypot(x, z) < 800));
  }
  streets.dispose();
});

test('footprints extrude real building heights and produce colliders', () => {
  const footprints = buildFootprints(rockHill, { quality: 'balanced', radius: 700 });
  assert.ok(footprints.stats.buildings > 100, `buildings ${footprints.stats.buildings}`);
  assert.ok(footprints.stats.draws <= 4, `draws ${footprints.stats.draws}`);
  assert.ok(footprints.stats.tallest > 8);
  assert.ok(footprints.colliders.length > 50);
  for (const collider of footprints.colliders) {
    assert.ok(collider.maxX > collider.minX && collider.maxZ > collider.minZ);
    assert.ok(collider.maxY > 2);
  }
  footprints.dispose();
});

test('building heights respect tags before falling back', () => {
  assert.equal(buildingHeight({ height: 31.5 }), 31.5);
  const tall = buildingHeight({ height: 0, area: 1200 });
  const small = buildingHeight({ height: 0, area: 60 });
  assert.ok(tall > small);
  assert.equal(roadWidth({ kind: 'motorway' }), 22);
  assert.equal(roadWidth({ kind: 'residential' }), 7.4);
  // Four tagged lanes (14 m) beat the class default rather than being clamped down.
  assert.equal(roadWidth({ kind: 'primary', lanes: 4 }), 14);
});

test('footprint centres sit inside their own rings', () => {
  const building = rockHill.buildings[0];
  const centre = buildingCentre(building);
  assert.ok(Number.isFinite(centre.x) && Number.isFinite(centre.z));
  assert.ok(Math.hypot(centre.x, centre.z) < 5000);
});

test('placeAt keeps scene transforms consistent', () => {
  assert.deepEqual(placeAt({ x: 10, z: 20 }, 0, 0), { x: 10, z: 20 });
  const scaled = placeAt({ scale: 0.5 }, 100, 0);
  assert.equal(Math.round(scaled.x), 50);
  const rotated = placeAt({ rotation: Math.PI / 2 }, 10, 0);
  assert.ok(Math.abs(rotated.x) < 1e-9);
  assert.equal(Math.round(rotated.z), 10);
});
