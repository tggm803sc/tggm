import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {studioSurface,studioMaterial,studioContactTexture} from '../src/world/game/studio-material-kit.js';

test('original studio material maps are deterministic with a smaller mobile budget',()=>{
 for(const kind of ['floor','walnut','graphite','brushed','acoustic','leather','plaster']){
  const options={mobile:true,repeat:[2,3]},a=studioSurface(kind,options),b=studioSurface(kind,options);
  for(const name of ['map','roughnessMap','normalMap']){
   const t=a[name];assert.equal(t.image.width,128);assert.equal(t.image.height,128);
   assert.equal(t.image.data.length,128*128*4);assert.deepEqual(t.image.data,b[name].image.data);
   assert.deepEqual(t.repeat.toArray(),[2,3]);assert.equal(t.wrapS,THREE.RepeatWrapping);
   assert.equal(t.image.data[3],255);assert.notEqual(Math.max(...t.image.data.subarray(0,1024)),0);
  }
  assert.equal(a.map.colorSpace,THREE.SRGBColorSpace);assert.equal(a.normalMap.colorSpace,THREE.NoColorSpace);
  const material=studioMaterial(kind);assert.equal(material.map.image.width,kind==='floor'?512:256);
 }
});
test('contact shadow is a small alpha-blended texture',()=>{
 const map=studioContactTexture(),{width,height,data}=map.image;
 assert.equal(width,64);assert.equal(height,64);assert.equal(data[3],0);
 assert.ok(data[(32*64+32)*4+3]>90);
});
