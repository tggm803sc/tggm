import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {STORES} from '../src/world/life/neighborhood.js';
import {buildChesterWalkInShop} from '../src/world/game/chester-shop-interiors.js';
import {hasStorefrontArt,masonryMaps,applyMasonryScale} from '../src/world/game/chester-storefront-art.js';

test('two storefronts only, original repeatable masonry maps and physical UV dimensions',()=>{
 assert.deepEqual(STORES.filter(s=>hasStorefrontArt(s.id)).map(s=>s.id).sort(),['chester-counter','eastside-hardware']);
 for(const id of ['chester-counter','eastside-hardware']){
  const a=masonryMaps(id),b=masonryMaps(id);
  assert.deepEqual(a.map.image.data,b.map.image.data);
  assert.equal(a.map.image.width,128);assert.equal(a.bumpMap.image.height,64);assert.equal(a.map.wrapS,T.RepeatWrapping);
  assert.notEqual(a.map.image.data[0],a.map.image.data[4*4+4*128*4]);
 }
 const geometry=new T.BoxGeometry(5.2,1.8,1.04);applyMasonryScale(geometry,5.2,1.8,1.04);
 const uv=geometry.attributes.uv;assert.equal(Math.max(...uv.array),10);
});
test('the existing shops add a single modest opaque detail batch and retain their exact local authored fixtures',()=>{
 for(const id of ['chester-counter','eastside-hardware']){
  const row=STORES.find(s=>s.id===id),root=new T.Group(),colliders=[];
  const shop=buildChesterWalkInShop(root,colliders,row,{settings:{mobile:true,dynamicLights:0}});
  assert.ok(shop.door.solidLeaf);assert.equal(shop.site.id,id);
  const batch=root.getObjectByName(id+'-storefront-art');assert.ok(batch?.isMesh);
  assert.ok(batch.geometry.attributes.color);assert.equal(batch.material.vertexColors,true);
  assert.equal(batch.userData.artReceipt.drawCalls,1);assert.ok(batch.userData.artReceipt.pieceCount>15);
  assert.ok(batch.userData.artReceipt.triangles<=780);
  assert.ok(colliders.every(c=>!c.tag.includes('storefront-art')));
  const bounds=new T.Box3().setFromObject(batch);
  assert.ok(bounds.min.x>=shop.site.minX-.16&&bounds.max.x<=shop.site.maxX+.16);
  assert.ok(bounds.min.z>=shop.site.minZ-.15&&bounds.max.z<=shop.site.maxZ+.15);
  assert.ok(bounds.min.y>=0&&bounds.max.y<=3.25);
  if(id==='eastside-hardware')assert.ok(batch.userData.artReceipt.details.includes('stock-label'));
  else assert.ok(batch.userData.artReceipt.details.includes('booth-stitch'));
  console.log(id,JSON.stringify(batch.userData.artReceipt));
 }
});
