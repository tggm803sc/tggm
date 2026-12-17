import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Box3, Vector3 } from 'three';
import { TGG_BUILD_CATEGORIES } from '../src/world/life/tgg-build-catalog.js';
import { TGG_NIGHT_CATALOG } from '../src/world/life/tgg-night-catalog.js';
import { createTggNightVisual } from '../src/world/game/tgg-night-props.js';

function meshesOf(group,predicate=()=>true){
 const result=[];
 group.traverse(o=>{if(o.isMesh&&predicate(o))result.push(o);});
 return result;
}
const definition=id=>TGG_NIGHT_CATALOG.find(item=>item.id==='tgg-night-'+id);
const item=id=>createTggNightVisual(definition(id));

test('42 original night items cover all six Build/Buy categories without treating recolors as new forms',()=>{
 assert.ok(TGG_NIGHT_CATALOG.length>=40);
 assert.equal(new Set(TGG_NIGHT_CATALOG.map(d=>d.id)).size,TGG_NIGHT_CATALOG.length);
 for(const category of TGG_BUILD_CATEGORIES)assert.ok(TGG_NIGHT_CATALOG.some(d=>d.category===category),category);
 const hashes=new Set();
 for(const d of TGG_NIGHT_CATALOG){
  const obj=createTggNightVisual(d),meshes=meshesOf(obj),hash=createHash('sha256');
  assert.ok(meshes.length>=2&&meshes.length<=12,`${d.id}: ${meshes.length} meshes`);
  for(const mesh of meshes){
   // Normalize by catalog dimensions and exclude material uniforms: changing
   // a tint or globally scaling the same form cannot increase the form count.
   hash.update(mesh.geometry.attributes.position.array
    .map((n,i)=>Math.round(n/[d.w,d.h,d.d][i%3]*2000)).join(','));
  }
  hashes.add(hash.digest('hex'));
 }
 assert.equal(hashes.size,TGG_NIGHT_CATALOG.length);
 assert.equal(createTggNightVisual({shape:'existing-prop'}),null);
});

test('every authored form sits above the floor, inside its collision footprint, with only outdoor items flagged for yards',()=>{
 for(const d of TGG_NIGHT_CATALOG){
  const box=new Box3().setFromObject(createTggNightVisual(d));
  const size=box.getSize(new Vector3()),error=Math.max(box.max.x-d.w/2,-box.min.x-d.w/2,
   box.max.z-d.d/2,-box.min.z-d.d/2,box.max.y-d.h,-box.min.y);
  assert.ok(error<.003,`${d.id} has geometry beyond its listed envelope: ${error.toFixed(4)}m`);
  assert.ok(size.y>.58*d.h&&box.min.y<.052*d.h,`${d.id}: no floating or false size`);
 }
 const outdoor=TGG_NIGHT_CATALOG.filter(d=>d.placement==='outdoor').map(d=>d.id.slice(10));
 assert.deepEqual(outdoor.sort(),['basketball-hoop','bbq-cart','bistro-table','garden-bench','patio-lounger']);
 assert.deepEqual(TGG_NIGHT_CATALOG.filter(d=>d.placement==='floor-cover').map(d=>d.id.slice(10)),['dance-floor','rug-night']);
});

test('powered furniture has independently owned emissive meshes, and articulated pieces retain named pivots',()=>{
 for(const id of ['canopy-bed','led-ring','sneaker-vitrine','rgb-totem','rgb-wall','wide-tv','arcade-upright']){
  const source=item(id),other=item(id);
  const [m]=meshesOf(source,o=>o.userData.nightEmitter);
  const [n]=meshesOf(other,o=>o.userData.nightEmitter);
  assert.ok(m?.material.emissiveIntensity>.3,id);
  assert.notEqual(m.material,n.material,`${id}: preview and live use separate materials`);
  const before=n.material.emissiveIntensity;
  m.material.emissiveIntensity=0;
  assert.equal(n.material.emissiveIntensity,before);
 }
 for(const [name,tag] of [
  ['double-fridge','fridge-left'],['vocal-suite','booth-door'],['studio-safe','safe-door'],
  ['bbq-cart','bbq-lid'],['basketball-hoop','basketball'],['dj-decks','deck-left'],
 ]){
  const source=item(name);
  let pivot;
  source.traverse(node=>{if(node.userData.nightMotion===tag)pivot=node;});
  assert.ok(pivot?.children.length,`${name}: geometric animation pivot ${tag}`);
 }
 for(const [id,use] of [
  ['studio-safe','store'],['sneaker-vitrine','lights'],['wrap-sectional','sit2'],
  ['garden-bench','sit2'],['vocal-suite','record'],['midi-station','mix'],
  ['wide-tv','watch'],['arcade-upright','play'],['double-fridge','drink'],['basketball-hoop','shoot'],
 ])assert.equal(definition(id).use,use);
});
