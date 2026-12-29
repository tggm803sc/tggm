import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BUILD_KITS, KIT_FURNITURE, BUILD_CATEGORIES, BUILD_THEMES, filterBuildItems } from '../src/world/life/build-kits.js';
import { TGG_PROCEDURAL_ITEMS } from '../src/world/life/tgg-procedural-catalog.js';
import { TGG_NIGHT_CATALOG } from '../src/world/life/tgg-night-catalog.js';
import { FURNITURE_CATALOG, BUILD_ZONE, emptyRoom, validateRoom, changeRoom, furnitureSlots } from '../src/world/life/furniture-room.js';
import { TGG_BUILD_CATALOG, TGG_BUILD_CATEGORIES } from '../src/world/life/tgg-build-catalog.js';
import { refreshApartmentFurniture } from '../src/world/game/apartment-furniture.js';

function fittingItem(c){
 for(let x=BUILD_ZONE.minX;x<=BUILD_ZONE.maxX;x+=.25)
  for(let z=BUILD_ZONE.minZ;z<=BUILD_ZONE.maxZ;z+=.25)
   for(const rotation of [0,90,180,270]){
    const item={id:'kit-test',catalogId:c.id,x,z,rotation};
    if(validateRoom({...emptyRoom(),items:[item]}).ok)return item;
   }
 return null;
}

test('120 built-in data kits provide 240 stable variants across 12 collections and 10 forms',()=>{
 assert.equal(BUILD_KITS.length,120);
 assert.equal(KIT_FURNITURE.length,240);
 const authoredIds=['tgg-studio-808-rear-loveseat','lounge-chair','studio-stool','side-table','two-seat-sofa','tgg-dining-booth-seat','tgg-compact-fridge',
  'flat-screen-tv','woven-area-rug','warm-floor-lamp','studio-monitor-stand','framed-floor-art',
  ...[...TGG_BUILD_CATALOG,...TGG_NIGHT_CATALOG,...TGG_PROCEDURAL_ITEMS].map(item=>item.id)];
 assert.equal(TGG_BUILD_CATALOG.length,30);
 assert.deepEqual(new Set(TGG_BUILD_CATALOG.map(item=>item.category)),new Set(TGG_BUILD_CATEGORIES));
 const kitIds=KIT_FURNITURE.map(i=>i.id);
 assert.equal(FURNITURE_CATALOG.length,kitIds.length+authoredIds.length);
 assert.deepEqual(FURNITURE_CATALOG.map(i=>i.id).sort(),[...kitIds,...authoredIds].sort());
 assert.equal(BUILD_THEMES.length,12);
 assert.equal(new Set(BUILD_KITS.map(k=>k.id)).size,120);
 assert.equal(new Set(FURNITURE_CATALOG.map(i=>i.id)).size,FURNITURE_CATALOG.length);
 assert.equal(new Set(KIT_FURNITURE.map(i=>i.shape)).size,10);
 for(const k of BUILD_KITS){
  assert.equal(k.format,'tgg.build-kit.v1');
  assert.equal(k.items.length,2);
  assert.notEqual(k.items[0].color,k.items[1].color);
  for(const item of k.items){
   assert.equal(item.packId,k.id);
   assert.ok(item.price>0&&item.w>0&&item.d>0&&item.h>0);
   assert.ok(fittingItem(item),item.id+' must fit the empty reserved zone');
  }
 }
});
test('catalog filters preserve identity and combine collection, category and search',()=>{
 const result=filterBuildItems(FURNITURE_CATALOG,{theme:'modern',category:'Bedroom',query:'bed'});
 assert.equal(result.length,2);
 assert.ok(result.every(i=>i.shape==='bed'));
 assert.equal(filterBuildItems(FURNITURE_CATALOG,{theme:'missing'}).length,0);
 assert.ok(BUILD_CATEGORIES.includes('Seating'));
});
test('every furniture form has actual scene geometry and purchase/save/collision integration',()=>{
 const reps=[...KIT_FURNITURE.filter(i=>i.theme==='modern'&&i.finish==='A'),FURNITURE_CATALOG.find(i=>i.id==='tgg-compact-fridge')];
 for(const c of reps){
  const item=fittingItem(c);assert.ok(item,c.id);
  const save={profile:{cash:1000},world:{life:{apartment:{lease:{unitId:'2b'},keys:true}}}};
  const bought=changeRoom(save,{...emptyRoom(),items:[item]});
  assert.ok(bought.ok,bought.reason);
  assert.equal(bought.save.profile.cash,1000-c.price);
  const scene={root:new THREE.Group(),colliders:[],furnitureSeats:[]};
  refreshApartmentFurniture(scene,bought.save);
  const node=scene.playerFurniture.group.children[0];
  assert.ok(node,c.id);
  if(c.shape==='fridge')assert.ok(node.getObjectByName('tgg-generated-fridge'));
  let meshes=0;
  node.traverse(m=>{if(m.isMesh){meshes++;assert.ok(m.geometry.attributes.position.count>0);}});
  assert.ok(meshes>=1&&meshes<=12,c.id+' mesh count '+meshes);
  assert.equal(scene.colliders.length,1);
  const slots=furnitureSlots(bought.room);
  assert.equal(slots.length,c.shape==='sofa'?2:c.seatY||c.shape==='bed'?1:0);
  assert.equal(scene.furnitureSeats.length,slots.length);
  scene.root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});
 }
});
