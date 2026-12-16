import test from 'node:test';
import assert from 'node:assert/strict';
import { furnitureAdvertisements, suggestFurnitureAction } from '../src/world/life/furniture-advertisements.js';
import { FURNITURE_CATALOG } from '../src/world/life/furniture-room.js';
import { DEFAULT_NEEDS } from '../src/world/life/needs.js';
const room={items:[
  {id:'fridge',catalogId:'tgg-compact-fridge',x:13.25,z:6.25,rotation:0},
  {id:'chair',catalogId:'lounge-chair',x:12.25,z:7,rotation:180},
]};
test('low hunger previews a reachable fridge and recognizes the live snack action',()=>{
  const before=JSON.stringify(room);
  const options=furnitureAdvertisements(room);
  assert.equal(options.filter(o=>o.clear).length,2);
  const needs={...DEFAULT_NEEDS,hunger:12};
  assert.equal(suggestFurnitureAction(needs,options).option.action,'snack');
  const suggestion=suggestFurnitureAction(needs,options,{planned:true});
  assert.equal(suggestion.option.action,'snack');
  assert.equal(suggestion.option.availableInLive,true);
  assert.equal(suggestion.need,'hunger');
  assert.equal(JSON.stringify(room),before);
  assert.equal(needs.hunger,12);
});
test('rotated fridge has an authored approach and blocked items do not get picked',()=>{
  const [fridge]=furnitureAdvertisements({items:[{...room.items[0],rotation:90}]});
  assert.equal(fridge.slot.approachX,14.02);
  assert.equal(fridge.slot.approachZ,6.25);
  const options=furnitureAdvertisements(room,{colliders:[{minX:13,maxX:13.5,minZ:6.8,maxZ:7.35,tag:'wall'}]});
  assert.equal(options.find(o=>o.action==='snack').clear,false);
  assert.equal(suggestFurnitureAction({...DEFAULT_NEEDS,hunger:2,comfort:10},options,{planned:true}).option.action,'sit');
  assert.equal(suggestFurnitureAction(DEFAULT_NEEDS,options,{planned:true}),null);
});

test('registers the authored compact fridge once in the real 2B catalog',()=>{
  const matches=FURNITURE_CATALOG.filter(item=>item.id==='tgg-compact-fridge');
  assert.equal(matches.length,1);
  assert.deepEqual([matches[0].category,matches[0].shape,matches[0].w,matches[0].d,matches[0].h,matches[0].price],['Appliances','fridge',.5,.5,.88,145]);
});
