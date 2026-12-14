import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { sidewalkAlbedo } from '../src/world/game/chester-sidewalk-finish.js';

test('Chester keeps one sidewalk batch and unchanged box topology with a bounded tile', () => {
  const {root} = buildNeighbourhood({settings:{mobile:true}});
  const mesh = root.getObjectByName('chester-cut-sidewalks');
  assert.ok(mesh.isInstancedMesh);
  assert.equal(mesh.geometry.index.count,36);
  const axes = mesh.geometry.getAttribute('sidewalkAxis');
  assert.equal(axes.count,mesh.count);
  assert.deepEqual(new Set(axes.array),new Set([0,1]));
  assert.equal(mesh.material.map.image.data.byteLength,64*64*4);
  assert.equal(buildNeighbourhood().root.getObjectByName('chester-cut-sidewalks').material.map,null);
});
test('sidewalk scoring is darker than concrete and the tile is deterministic', () => {
  const a = sidewalkAlbedo(), b = sidewalkAlbedo();
  assert.deepEqual(a.bytes,b.bytes);
  assert.ok(a.bytes[0] < a.bytes[16*4]-15);
  assert.equal(a.bytes[3],255);
});
