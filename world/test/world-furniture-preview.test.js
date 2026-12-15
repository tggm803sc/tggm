import test from 'node:test';
import assert from 'node:assert/strict';
import {nearestPreviewTile} from '../src/world/ui/furniture-build.js';
import {createApartmentFurnitureGhost} from '../src/world/game/apartment-furniture.js';

test('the in-room ghost uses real catalog geometry, respects rotation, and is never mounted as a purchase',()=>{
 const item=Object.freeze({id:'preview',catalogId:'tgg-compact-fridge',x:12.5,z:6.75,rotation:90});
 for(const valid of [true,false]){
  const node=createApartmentFurnitureGhost(item,valid);
  assert.equal(node.name,'2b-furniture-preview');
  assert.equal(node.parent,null);
  assert.equal(node.rotation.y,Math.PI/2);
  assert.equal(node.userData.placementValid,valid);
  const meshes=[];node.traverse(m=>{if(m.isMesh){meshes.push(m);assert.equal(m.material.depthWrite,false);assert.equal(m.material.opacity,.55);}});
  assert(meshes.length>1);
  for(const m of meshes){m.geometry.dispose();m.material.dispose();}
 }
 assert.equal(createApartmentFurnitureGhost({...item,catalogId:'unknown'},true),null);
});

test('a blocked edge suggests the closest valid fridge tile without changing the draft',()=>{
 const room=Object.freeze({format:'tgg.room-blueprint.v1',unit:'2b',items:Object.freeze([])});
 const item=Object.freeze({id:'preview',catalogId:'tgg-compact-fridge',x:11.75,z:6,rotation:270});
 assert.deepEqual(nearestPreviewTile(room,item,[]),{x:12,z:6.25});
 assert.deepEqual(nearestPreviewTile(room,item,[{minX:11,maxX:15,minZ:5,maxZ:9}]),null);
 assert.deepEqual(room.items,[]);
 assert.equal(item.rotation,270);
});
