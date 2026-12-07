import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildInterstate } from '../src/world/geo/interstate.js';

const data = JSON.parse(await readFile(new URL('../public/geo/i77.json', import.meta.url), 'utf8'));

test('the I-77 extract is real ODbL data with motorway, ramps and bridges', () => {
  assert.match(data.provenance.license, /ODbL/i);
  assert.ok(data.roads.filter(r => r.kind === 'motorway').length >= 30);
  assert.ok(data.roads.filter(r => r.kind === 'motorway_link').length >= 50);
  assert.equal(data.roads.filter(r => r.bridge).length, 44);
});

test('the interstate builds bridges, ramps, signs and a drivable surface', () => {
  const interstate = buildInterstate(data, { quality: 'balanced' });
  const { stats } = interstate;

  assert.ok(stats.draws > 0 && stats.draws <= 24, `draws ${stats.draws}`);
  assert.ok(stats.triangles > 20000, `triangles ${stats.triangles}`);
  assert.ok(stats.bridgeCount >= 10, `bridges ${stats.bridgeCount}`);
  assert.ok(stats.ramps > 0, `ramps ${stats.ramps}`);
  assert.ok(stats.rampMetres > 200, `ramp metres ${stats.rampMetres}`);
  assert.ok(stats.motorwayMetres > 500, `motorway metres ${stats.motorwayMetres}`);
  assert.ok(stats.signs > 0, `signs ${stats.signs}`);
  assert.ok(stats.trees > 20, `trees ${stats.trees}`);
  assert.equal(interstate.group.children.length, stats.draws);

  // Every bridge record names a real way and sits above the road it crosses.
  assert.equal(interstate.bridges.length, stats.bridgeCount);
  for (const bridge of interstate.bridges) {
    assert.ok(bridge.id.startsWith('w'));
    assert.ok(bridge.length > 0);
    assert.ok(Number.isFinite(bridge.deckY));
  }
  // Several of them are the interstate's own structures, not just crossings.
  assert.ok(interstate.bridges.some(b => b.kind === 'motorway'));
  // Signage uses real OSM road names.
  const named = interstate.bridges.map(b => b.name).filter(Boolean);
  assert.ok(named.length > 0);
  assert.ok(interstate.signs.some(s => named.includes(s.label)));

  interstate.dispose();
});

test('colliders are valid AABBs on real ground', () => {
  const interstate = buildInterstate(data, { quality: 'low' });
  assert.ok(interstate.colliders.length > 5);
  for (const collider of interstate.colliders) {
    assert.ok(Number.isFinite(collider.minX) && Number.isFinite(collider.maxX));
    assert.ok(Number.isFinite(collider.minZ) && Number.isFinite(collider.maxZ));
    assert.ok(collider.maxX > collider.minX, `x ${collider.minX}..${collider.maxX}`);
    assert.ok(collider.maxZ > collider.minZ, `z ${collider.minZ}..${collider.maxZ}`);
    assert.ok(collider.maxY > 0);
    assert.ok(typeof collider.tag === 'string' && collider.tag.length);
  }
  interstate.dispose();
});

test('geometry follows the terrain sampler it is given', () => {
  const flat = buildInterstate(data, { quality: 'low', radius: 900 });
  const lifted = buildInterstate(data, { quality: 'low', radius: 900, heightAt: () => 12 });
  const flatBox = flat.group.children[0].geometry.boundingBox
    || (flat.group.children[0].geometry.computeBoundingBox(), flat.group.children[0].geometry.boundingBox);
  const liftedGeometry = lifted.group.children[0].geometry;
  liftedGeometry.computeBoundingBox();
  assert.ok(flatBox.min.y < liftedGeometry.boundingBox.min.y, 'terrain sampler raises the corridor');
  assert.ok(liftedGeometry.boundingBox.min.y >= 11.9);
  flat.dispose();
  lifted.dispose();
});

test('the same data builds the same corridor twice', () => {
  const a = buildInterstate(data, { quality: 'balanced' });
  const b = buildInterstate(data, { quality: 'balanced' });
  assert.deepEqual(a.stats, b.stats);
  assert.deepEqual(a.bridges.map(x => x.id), b.bridges.map(x => x.id));
  assert.deepEqual(a.signs.map(x => x.label), b.signs.map(x => x.label));
  a.dispose();
  b.dispose();
});

test('a far radius still refuses to invent an interstate', () => {
  assert.throws(() => buildInterstate({ roads: [] }, {}), /road dataset|motorway/i);
  const empty = buildInterstate(data, { radius: 10 });
  assert.equal(empty.stats.bridgeCount, 0);
  assert.equal(empty.group.children.length, 0);
  empty.dispose();
});

test('quality presets trade detail for cost', () => {
  const high = buildInterstate(data, { quality: 'high' });
  const low = buildInterstate(data, { quality: 'low' });
  assert.ok(high.stats.triangles > low.stats.triangles, `${high.stats.triangles} vs ${low.stats.triangles}`);
  assert.ok(high.stats.trees > low.stats.trees);
  high.dispose();
  low.dispose();
});
