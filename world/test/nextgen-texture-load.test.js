import test from 'node:test';
import assert from 'node:assert/strict';
import { Texture, SRGBColorSpace } from 'three';
import { tiledTextureVariant } from '../src/world/game/street-kit.js';

test('pending PBR UV variants share a source without marking null image data for upload', () => {
  const base = new Texture();
  base.colorSpace = SRGBColorSpace;
  const pending = tiledTextureVariant(base,{repeat:[4,7],anisotropy:9});
  assert.equal(pending.source,base.source);
  assert.equal(pending.image,null);
  assert.equal(pending.version,0);
  assert.deepEqual(pending.repeat.toArray(),[4,7]);
  assert.equal(pending.anisotropy,9);
  assert.equal(pending.colorSpace,SRGBColorSpace);
  base.image = {width:16,height:16,complete:true};
  assert.equal(pending.image,base.image);
  assert.ok(tiledTextureVariant(base).version>0);
});
