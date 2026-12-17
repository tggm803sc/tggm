import test from 'node:test';
import assert from 'node:assert/strict';
import { TGG_NIGHT_CATALOG } from '../src/world/life/tgg-night-catalog.js';
import { TGG_PROCEDURAL_ARCHETYPES, TGG_PROCEDURAL_CATEGORIES } from '../src/world/life/tgg-procedural-archetypes.js';

test('125 independent base forms cover all ten authored categories before theme/variant expansion',()=>{
 assert.equal(TGG_PROCEDURAL_ARCHETYPES.length,125);
 assert.equal(new Set(TGG_PROCEDURAL_ARCHETYPES.map(row=>row.id)).size,125);
 assert.equal(new Set(TGG_PROCEDURAL_ARCHETYPES.map(row=>row.form)).size,125);
 assert.equal(new Set(TGG_PROCEDURAL_ARCHETYPES.map(row=>row.label)).size,125);
 assert.deepEqual(TGG_PROCEDURAL_CATEGORIES.map(cat=>TGG_PROCEDURAL_ARCHETYPES.filter(d=>d.category===cat).length),
  [23,16,9,15,10,14,9,10,11,8]);
 assert.equal(new Set(TGG_PROCEDURAL_ARCHETYPES.map(item=>item.category)).size,10);
});

test('the 42 Night entries retain their exact visual IDs and physics dimensions for old saves',()=>{
 const inherited=TGG_PROCEDURAL_ARCHETYPES.filter(row=>row.source==='night');
 assert.equal(inherited.length,42);
 for(const row of TGG_NIGHT_CATALOG){
  const expanded=inherited.find(entry=>entry.id===row.id);
  assert.ok(expanded,row.id);
  for(const key of ['shape','w','d','h','price','seatY','restY','placement','use'])assert.equal(expanded[key],row[key],row.id+' '+key);
 }
 const newModels=TGG_PROCEDURAL_ARCHETYPES.filter(row=>row.shape.startsWith('catalog-'));
 assert.equal(newModels.length,83);
 assert.equal(new Set(newModels.map(row=>row.shape)).size,14);
 assert.ok(newModels.every(row=>row.profile===row.form));
});

test('placements are bounded, yard-only equipment never enters indoor categories, and floor samples are walkable',()=>{
 for(const item of TGG_PROCEDURAL_ARCHETYPES){
  assert.ok([item.w,item.d,item.h,item.price].every(x=>Number.isFinite(x)&&x>0));
  assert.ok(item.color>=0&&item.color<=0xffffff&&Number.isInteger(item.color));
  assert.equal(item.category,item.dockCategory);
  assert.equal(item.placement==='outdoor',item.category==='Outdoor & Yard');
  if(item.placement==='floor-cover')assert.ok(item.h<.035,item.id);
  if(item.seatY!==undefined)assert.ok(item.seatY>0&&item.seatY<=item.h,item.id);
  if(item.restY!==undefined)assert.ok(item.restY>0&&item.restY<=item.h,item.id);
 }
 assert.equal(TGG_PROCEDURAL_ARCHETYPES.filter(row=>row.placement==='floor-cover').length,3);
});
