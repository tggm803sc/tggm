import test from 'node:test';
import assert from 'node:assert/strict';
import { FURNITURE_CATALOG, catalogFurniture } from '../src/world/life/furniture-room.js';
import {
 furnitureThumbnailUrl, furnitureThumbnailCacheSize, FURNITURE_THUMB_CACHE_LIMIT,
} from '../src/world/ui/furniture-thumbnail.js';

function svg(url){
 assert.ok(url.startsWith('data:image/svg+xml,'));
 return decodeURIComponent(url.slice(url.indexOf(',')+1));
}

test('every authored and generated catalog card gets a valid, bounded, original inline SVG',()=>{
 assert.ok(FURNITURE_CATALOG.length>=5000);
 for(const item of FURNITURE_CATALOG){
  const data=furnitureThumbnailUrl(item),markup=svg(data);
  assert.match(markup,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 96 64">/);
  const paths=[...markup.matchAll(/<path d="([^"]+)"/g)];
  assert.ok(paths.length>=3,item.id+' has drawn faces');
  assert.ok(data.length<15000,item.id+' lightweight SVG URL '+data.length);
  for(const {1:points} of paths){
   const values=(points.match(/-?\d+(?:\.\d+)?/g)??[]).map(Number);
   assert.ok(values.length>=4&&values.length%2===0&&
    values.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=(i%2?64:96)),item.id+' is framed within thumbnail');
  }
 }
 assert.equal(furnitureThumbnailCacheSize(),FURNITURE_THUMB_CACHE_LIMIT);
});

test('major furniture families have different geometry, not one preview with a tinted color',()=>{
 const ids=['tgg-build-sectional','tgg-build-bed','tgg-build-fridge','warm-floor-lamp','tgg-build-coffee-table',
  'tgg-night-drum-pads','tgg-night-basketball-hoop','tgg-build-window','tgg-build-plant','woven-area-rug','tgg-build-stove',
  'tgg-build-sink','tgg-build-shower','tgg-build-neon','tgg-build-dining-chair','tgg-build-turntable','tgg-night-vocal-suite'];
 const silhouettes=new Set();
 for(const id of ids){
  const item=catalogFurniture(id);
  assert.ok(item,id);
  silhouettes.add(svg(furnitureThumbnailUrl(item,'#7c8290')).match(/d="M[^"]+/g).join(';'));
 }
 assert.equal(silhouettes.size,ids.length);
});

test('catalog swatches and material finish are reflected in the image without changing geometry',()=>{
 const item=catalogFurniture('two-seat-sofa');
 const oak=svg(furnitureThumbnailUrl(item,'amber-oak')), teal=svg(furnitureThumbnailUrl(item,'meridian-teal'));
 assert.notEqual(oak,teal);
 const geo=markup=>markup.match(/d="M[^"]+/g);
 assert.deepEqual(geo(oak),geo(teal));
 const generated=FURNITURE_CATALOG.find(card=>card.generated&&card.form==='canopy-bed');
 const signature=generated.finishOptions[0];
 assert.equal(furnitureThumbnailUrl(generated,signature.id),furnitureThumbnailUrl(generated,signature));
 assert.notEqual(
  furnitureThumbnailUrl(item,{color:'#76838b',roughness:.9,metalness:0}),
  furnitureThumbnailUrl(item,{color:'#76838b',roughness:.2,metalness:.75}),
 );
});

test('hostile-shaped text never becomes markup and repeat requests are stable and bounded',()=>{
 const payload='"><image href="https://bad.invalid/img"/><script>alert()</script>';
 const item={id:payload,shape:payload,label:payload,w:Infinity,d:Number.NaN,h:-2,color:payload};
 const url=furnitureThumbnailUrl(item,{color:payload,roughness:'x',metalness:Infinity});
 assert.equal(url,furnitureThumbnailUrl(item,{color:payload,roughness:'x',metalness:Infinity}));
 assert.doesNotMatch(svg(url),/bad\.invalid|<script|<image|NaN|Infinity/);
 for(let i=0;i<FURNITURE_THUMB_CACHE_LIMIT*3;i++){
  furnitureThumbnailUrl({shape:'chair',w:.8,d:.6,h:.86,color:i});
  assert.ok(furnitureThumbnailCacheSize()<=FURNITURE_THUMB_CACHE_LIMIT);
 }
 assert.equal(url,furnitureThumbnailUrl(item,{color:payload,roughness:'x',metalness:Infinity}),'same original art after cache eviction');
});
