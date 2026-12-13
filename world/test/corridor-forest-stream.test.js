import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Matrix4, Vector3 } from 'three';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { createCorridorForestStream, forestSpots } from '../src/world/geo/corridor-forest-stream.js';

const cells = root => root.children.filter(node => node.name.startsWith('i77-forest-cell'));
const instancePosition = (mesh, i = 0) => {
  const matrix = new Matrix4();
  mesh.getMatrixAt(i, matrix);
  return new Vector3().setFromMatrixPosition(matrix);
};

test('forest plots are stable, varied, and stay off the playable infrastructure', () => {
  for (let i = 0; i < 8; i += 1) {
    const a = forestSpots(i);
    assert.deepEqual(a, forestSpots(i));
    assert.equal(new Set(a.map(spot => spot.color)).size, 6);
    assert.ok(a.some(spot => spot.hardwood));
    assert.ok(a.some(spot => !spot.hardwood));
    for (const spot of a) {
      assert.ok(spot.x < -99 || spot.x > 119);
      assert.ok(spot.z >= i * 128 && spot.z < (i + 1) * 128);
    }
  }
});

test('live corridor streams bounded mobile mesh cells while driving north and south', () => {
  const scene = buildCorridor({ settings: { mobile: true, detail: 'low' } });
  const tick = z => scene.geoPlaces.forEach(geo => geo.update({ x: 8, z }));
  const colliderCount = scene.colliders.length;
  assert.equal(cells(scene.root).length, 0);
  tick(18);
  const first = cells(scene.root).find(group => group.name === 'i77-forest-cell-0-near');
  assert.ok(first);
  assert.ok(first.children.every(mesh => mesh.isInstancedMesh));
  assert.ok(cells(scene.root).some(group => group.name.endsWith('far')));
  tick(20);
  assert.equal(cells(scene.root).find(group => group.name === first.name), first);
  let freed = 0;
  first.children[0].addEventListener('dispose', () => freed++);
  tick(770);
  assert.equal(first.parent, null);
  assert.equal(freed, 1);
  assert.ok(cells(scene.root).length <= 4);
  tick(18);
  assert.ok(cells(scene.root).some(group => group.name === first.name));
  assert.equal(scene.colliders.length, colliderCount);
  scene.geoPlaces.forEach(geo => geo.dispose());
  tick(500);
  assert.equal(cells(scene.root).length, 0);
});

test('terrain arrival re-seats resident geometry and teardown releases shared resources once', () => {
  const root = new Group();
  let terrain = null;
  const stream = createCorridorForestStream(root, { mobile: true, sampleTerrain: () => terrain });
  stream.update({ z: 18 });
  const oldTrunk = cells(root)[0].children[0];
  const before = instancePosition(oldTrunk);
  let freed = 0;
  oldTrunk.geometry.addEventListener('dispose', () => freed++);
  terrain = { heightAt: () => 7 };
  stream.update({ z: 18 });
  const newTrunk = cells(root)[0].children[0];
  const after = instancePosition(newTrunk);
  assert.equal(newTrunk.geometry, oldTrunk.geometry);
  assert.equal(before.x, after.x);
  assert.equal(before.z, after.z);
  assert.ok(Math.abs(after.y - before.y - 7.06) < 0.001);
  assert.equal(freed, 0);
  stream.dispose();
  stream.dispose();
  assert.equal(freed, 1);
});

test('mobile stream samples elevation once per emitted tree, including after terrain changes',()=>{
  const root = new Group();
  let terrain;
  let queries = 0;
  const terrainAt = y => ({heightAt: () => { queries++; return y; }});
  const stream = createCorridorForestStream(root,{mobile:true,sampleTerrain:()=>terrain});
  let baselineQueries=0, revisedQueries=0;
  for (const [z,height] of [[18,3],[290,7],[518,11],[168,5]]) {
    terrain=terrainAt(height);
    queries=0;
    stream.update({z});
    const meshes=cells(root).flatMap(group=>group.children);
    const trees=meshes.filter(mesh=>/-(wood|far)$/.test(mesh.name)).reduce((total,mesh)=>total+mesh.count,0);
    const legacy=meshes.reduce((total,mesh)=>total+mesh.count,0);
    assert.equal(queries,trees);
    assert.ok(legacy>queries,'retained all trunks, crowns and silhouette instances');
    for(const trunk of meshes.filter(mesh=>mesh.name.endsWith('-wood'))) {
      const {y}=instancePosition(trunk);
      assert.ok(y>height,'re-seated from current terrain revision');
    }
    baselineQueries+=legacy; revisedQueries+=queries;
  }
  console.log('i77-forest-elevation',JSON.stringify({case:'four mobile scenery mounts/reseats',baselineQueries,revisedQueries}));
  stream.dispose();
});
