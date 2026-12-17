import test from 'node:test';
import assert from 'node:assert/strict';
import { TGG_PROCEDURAL_ARCHETYPES } from '../src/world/life/tgg-procedural-archetypes.js';
import { TGG_CATALOG_SECTIONS,TGG_STYLE_THEMES,TGG_SIGNATURE_VARIANTS,
 TGG_PROCEDURAL_ITEMS,TGG_VISUAL_COMBINATION_COUNT } from '../src/world/life/tgg-procedural-catalog.js';
import { catalogFurniture,emptyRoom,changeRoom,readRoom,FAMILY_BUILD_UNIT,FAMILY_YARD_UNIT } from '../src/world/life/furniture-room.js';
import { nearestPreviewTile } from '../src/world/ui/furniture-build.js';
import { makeFurnitureVisual } from '../src/world/game/apartment-furniture.js';
import { Box3 } from 'three';

test('125 exact model recipes, 5,000 named checkout items, 25,000 per-item finishes',()=>{
 assert.equal(TGG_PROCEDURAL_ARCHETYPES.length,125);
 assert.equal(TGG_STYLE_THEMES.length,8);
 assert.equal(TGG_SIGNATURE_VARIANTS.length,5);
 assert.equal(TGG_PROCEDURAL_ITEMS.length,5000);
 assert.equal(TGG_VISUAL_COMBINATION_COUNT,25000);
 assert.equal(new Set(TGG_PROCEDURAL_ITEMS.map(i=>i.id)).size,5000);
 assert.equal(new Set(TGG_PROCEDURAL_ITEMS.map(i=>i.label)).size,5000);
 assert.deepEqual(new Set(TGG_PROCEDURAL_ARCHETYPES.map(i=>i.category)),new Set(TGG_CATALOG_SECTIONS));
 const byKey=new Map();
 for(const item of TGG_PROCEDURAL_ITEMS){
  assert.equal(catalogFurniture(item.id),item);
  assert.ok(item.price>0&&item.bonuses.comfort>=0);
  assert.equal(item.finishOptions.length,5);
  const colors=byKey.get(item.archetypeId)??new Set();
  for(const f of item.finishOptions){
   assert.match(f.color,/^#[a-f0-9]{6}$/);
   assert.ok(!colors.has(f.color),item.id+':'+f.id);
   colors.add(f.color);
  }
  byKey.set(item.archetypeId,colors);
 }
 assert.ok([...byKey.values()].every(colors=>colors.size===200));
});

test('all 125 recipes generate real geometry within their footprint, mount, and are eligible for placement',()=>{
 const samples=TGG_PROCEDURAL_ITEMS.filter(v=>v.theme===TGG_STYLE_THEMES[0].id&&v.colorId===TGG_SIGNATURE_VARIANTS[0].id);
 assert.equal(samples.length,125);
 for(const c of samples){
  const unit=c.placement==='outdoor'?FAMILY_YARD_UNIT:FAMILY_BUILD_UNIT;
  const item={id:'test-item',catalogId:c.id,x:-5.5,z:unit===FAMILY_YARD_UNIT?-9:5.5,rotation:0,swatch:'catalog-patina'};
  assert.ok(nearestPreviewTile(emptyRoom(unit),item,[]),c.id+' has a legal tile');
  const o=makeFurnitureVisual({...item,x:0,z:0},unit), box=new Box3().setFromObject(o), pad=.049;
  const floor=unit===FAMILY_YARD_UNIT?.02:0;
  assert.ok(!box.isEmpty()&&o.children.length,c.id+' missing mesh');
  assert.ok(box.min.x>=-c.w/2-pad&&box.max.x<=c.w/2+pad&&box.min.z>=-c.d/2-pad&&box.max.z<=c.d/2+pad,c.id+' exceeds footprint');
  assert.ok(box.min.y>=floor-.009&&box.max.y<=floor+c.h+pad,c.id+' exceeds height');
  o.traverse(n=>{if(n.isMesh)n.geometry?.dispose();});
 }
});
test('purchase and Continue preserve a generated identity and its custom finish, not a duplicate charge',()=>{
 const c=TGG_PROCEDURAL_ITEMS.find(i=>i.archetypeId==='tgg-night-rgb-totem'&&i.theme==='neon-cyberpunk'&&i.colorId==='mint');
 const save={profile:{cash:3000},world:{entry:{chapterOneKit:false}}};
 const r=emptyRoom(FAMILY_BUILD_UNIT);
 const item={id:'rgb',catalogId:c.id,x:-5,z:5.5,rotation:90,swatch:'catalog-ink'};
 const tile=nearestPreviewTile(r,item,[]);
 const next={...item,...tile};
 const buy=changeRoom(save,{...r,items:[next]},{unit:r.unit});
 assert.ok(buy.ok,buy.reason);
 const continued=JSON.parse(JSON.stringify(buy.save));
 assert.deepEqual(readRoom(continued,r.unit).items,[next]);
 assert.equal(continued.profile.cash,save.profile.cash-c.price);
 assert.equal(changeRoom(continued,readRoom(continued,r.unit),{unit:r.unit}).cost,0);
 assert.equal(changeRoom(save,{...r,items:[{...next,swatch:'electric-cyan'}]},{unit:r.unit}).ok,false);
});
