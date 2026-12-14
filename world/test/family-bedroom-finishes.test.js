import assert from 'node:assert/strict';
import test from 'node:test';
import { familyFloorAlbedo, familyQuiltAlbedo } from '../src/world/game/family-bedroom-finishes.js';
const luminance = (map, x, z) => map.data[(z*map.size+x)*4];
test('floor keeps its shared 256px budget with subtle seams and board variation', () => {
  const floor=familyFloorAlbedo();
  assert.equal(floor.size,256);
  assert.equal(floor.data.byteLength,256*256*4);
  assert.deepEqual(floor.data,familyFloorAlbedo().data);
  assert.ok(luminance(floor,110,16) < luminance(floor,110,18));
  assert.notEqual(luminance(floor,51,8),luminance(floor,51,24));
});
test('128px cotton texture is opaque and its channels read against the loft', () => {
  const quilt=familyQuiltAlbedo();
  assert.equal(quilt.data.byteLength,128*128*4);
  assert.deepEqual(quilt.data,familyQuiltAlbedo().data);
  assert.ok(luminance(quilt,25,32) < luminance(quilt,13,32));
  assert.ok(quilt.data.every((value, i)=>i%4!==3||value===255));
});
