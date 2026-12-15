import test from 'node:test';
import assert from 'node:assert/strict';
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