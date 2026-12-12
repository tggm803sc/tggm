import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { I77_OVERPASSES, overpassClearings } from '../src/world/geo/corridor-overpasses.js';

const mobileSettings = { mobile: true, detail: 'low' };

test('the physical visuals bridge grade to grade and leave both carriageways and ramps open underneath', () => {
  const scene = buildCorridor({ settings: mobileSettings });
  for (const z of I77_OVERPASSES) {
    const paved = scene.root.getObjectByName('i77-overpass-' + z + '-road');
    assert.ok(paved, 'pavement belongs to the active world scene');
    const xyz = paved.geometry.attributes.position;
    assert.equal(xyz.count, 8, 'a shared vertex pair joins each approach to the raised span');
    assert.equal(paved.geometry.index.count, 18);
    assert.ok(xyz.getY(0) < 0.1 && xyz.getY(6) < 0.1, 'ends touch grade');
    assert.ok(xyz.getY(2) > 6.6 && xyz.getY(2) === xyz.getY(4), 'shared raised deck stays level');
    assert.ok(paved.geometry.attributes.normal.getY(0) > 0.95, 'approach road faces upwards');
    const overlap = scene.colliders.filter(b =>
      /overpass/.test(b.tag) && b.minZ <= z && b.maxZ >= z
    );
    assert.equal(overlap.length, 4);
    assert.ok(overlap.every(b => b.maxX < 0.4 || b.minX > 31.6));
    for (const ground of scene.grounds.filter(g => /richburg|exit-ramp|fuel/.test(g.tag))) {
      assert.ok(overlap.filter(b => b.tag === 'overpass-abutment').every(b =>
        b.maxX < ground.minX || b.minX > ground.maxX || b.minZ > ground.maxZ || b.maxZ < ground.minZ),
      'new abutments must not block historic service paths');
    }
    const clearing = overpassClearings().find(b => z > b.minZ && z < b.maxZ);
    assert.ok(clearing.minX <= xyz.getX(0) && clearing.maxX >= xyz.getX(6));
  }
  scene.geoPlaces.forEach(handle => handle.dispose());
});

test('live corridor streams one pair of bridge detail meshes at a time on mobile', () => {
  const scene = buildCorridor({ settings: mobileSettings });
  const tick = z => scene.geoPlaces.forEach(handle => handle.update({ x: 21, z }));
  const details = () => scene.root.children.filter(part => part.name.startsWith('i77-overpass-detail-'));
  const west = scene.root.getObjectByName('i77-overpass-360');
  tick(25);
  assert.equal(details().length, 0);
  tick(220);
  assert.equal(details().length, 1, 'detail is already resident 140 m before a bridge');
  const first = details()[0];
  assert.equal(first.children.length, 2);
  let releases = 0;
  first.children.forEach(mesh => mesh.geometry.addEventListener('dispose', () => releases++));
  tick(493);
  assert.equal(details().length, 1);
  assert.equal(details()[0], first);
  tick(530);
  assert.equal(details().length, 1);
  assert.equal(details()[0].name, 'i77-overpass-detail-640');
  assert.equal(releases, 2);
  assert.equal(first.parent, null);
  assert.equal(west.parent, scene.root, 'bridge silhouette remains mounted after details release');
  tick(360);
  assert.equal(details()[0].name, 'i77-overpass-detail-360', 'same bridge streams back southbound');
  scene.geoPlaces.forEach(handle => handle.dispose());
  assert.equal(details().length, 0);
});
