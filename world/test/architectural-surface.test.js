import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SRGBColorSpace, NoColorSpace, RepeatWrapping } from 'three';
import { architecturalSurface } from '../src/world/reality/architectural-surface.js';

test('architecture textures are deterministic, tile by scene metres, and keep color/normal spaces separate', () => {
  const size = {width:6, depth:3.6};
  const a = architecturalSurface('garage-slab', size);
  const b = architecturalSurface('garage-slab', size);
  assert.notEqual(a.map, b.map);
  assert.deepEqual(a.map.image.data, b.map.image.data);
  assert.deepEqual(a.normalMap.image.data, b.normalMap.image.data);
  assert.equal(a.map.colorSpace, SRGBColorSpace);
  assert.equal(a.normalMap.colorSpace, NoColorSpace);
  assert.equal(a.map.wrapS, RepeatWrapping);
  assert.equal(a.map.repeat.x, 2.5);
  assert.equal(a.map.image.width, 64);
  assert.notDeepEqual(a.map.image.data.slice(0, 4), a.map.image.data.slice(272,276));
});

test('low profile retains its albedo texture but does not allocate a normal map', () => {
  for (const key of ['market-terrazzo','restroom-tile']) {
    const low = architecturalSurface(key, {low:true});
    const full = architecturalSurface(key);
    assert.equal(low.normalMap, null);
    assert.deepEqual(low.map.image.data, full.map.image.data);
    assert(full.normalMap);
  }
  assert.throws(()=>architecturalSurface('not-a-material'), /Unknown architectural surface/);
});
