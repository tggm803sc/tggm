import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { makeFurnitureVisual } from '../src/world/game/apartment-furniture.js';
import { emptyRoom, FAMILY_BUILD_UNIT, MAX_ROOM_ITEMS, footprint, catalogFurniture,validateRoom,changeRoom } from '../src/world/life/furniture-room.js';
import { familyAiFurnishPockets } from '../src/world/life/family-furnishing-pockets.js';
import { applyFamilyFixtures } from '../src/world/life/family-fixtures.js';
import { createCareerSave } from '../src/world/save.js';
import { proposeFamilyFurnishing } from '../src/world/life/family-furnishing-proposal.js';

const scene=buildFamilyHome({settings:{mobile:true,dynamicLights:0},includeThresholdView:false});
const args={rooms:scene.rooms,colliders:scene.colliders,doors:scene.doors,seats:scene.furnitureSeats,cash:4000};
const original=Object.freeze({...emptyRoom(FAMILY_BUILD_UNIT),items:Object.freeze([])});
test('all ten house rooms accounted for; eight safe native candidates at current item cap, no save mutation',()=>{
 const before=JSON.stringify(original);
 const p=proposeFamilyFurnishing({...args,room:original});
 assert.equal(p.ok,true);assert.equal(p.previewOnly,true);assert.equal(p.nativeValidationRequired,true);
 assert.equal(p.additions.length,MAX_ROOM_ITEMS);assert.equal(p.report.length,10);
 assert.equal(p.report.filter(r=>r.state==='keep').map(r=>r.room).sort().join(','),'garage,sister-bedroom');
 assert.equal(p.route.newlyBlocked.length,0);assert.ok(p.route.baselineClear>1000);
 assert.equal(p.quotedCost,687);assert.equal(JSON.stringify(original),before);
 assert.equal(p.room.items.reduce((sum,i)=>sum+catalogFurniture(i.catalogId).price,0),p.quotedCost);
 let meshes=0,triangles=0;
 for(const item of p.additions){
  const box=footprint(item),visual=makeFurnitureVisual(item,FAMILY_BUILD_UNIT);
  const trueBox=new Box3().setFromObject(visual);
  assert.ok(trueBox.min.x>=box.minX-.0001&&trueBox.max.x<=box.maxX+.0001&&trueBox.min.z>=box.minZ-.0001&&trueBox.max.z<=box.maxZ+.0001);
  assert.ok(familyAiFurnishPockets(scene.rooms.find(r=>r.id==='living').minX).some(b=>b.minX<=box.minX&&b.maxX>=box.maxX&&b.minZ<=box.minZ&&b.maxZ>=box.maxZ));
  visual.traverse(n=>{if(n.isMesh){meshes++;triangles+=(n.geometry.index?.count??n.geometry.attributes.position.count)/3;}});
 }
 assert.equal(meshes,48);assert.equal(triangles,3044);
});
test('existing career layout stays, quote no more than remaining budget/current native item cap',()=>{
 const existing=Object.freeze({id:'my-record-crate',catalogId:'tgg-night-record-crate',x:-8.45,z:-4.95,rotation:90});
 const current=Object.freeze({...original,items:Object.freeze([existing])});
 const p=proposeFamilyFurnishing({...args,room:current,cash:150});
 assert.equal(p.ok,true);
 assert.strictEqual(p.room.items[0],existing);
 assert.ok(p.quotedCost<=150);assert.ok(p.room.items.length<=MAX_ROOM_ITEMS);
 assert.ok(!p.additions.some(i=>i.id==='ai-furnish-bedroom'));
 assert.equal(p.route.newlyBlocked.length,0);
 const noCash=proposeFamilyFurnishing({...args,room:current,cash:0});
 assert.equal(noCash.additions.length,0);assert.equal(noCash.quotedCost,0);
 assert.deepEqual(noCash.room.items,[existing]);
});
test('blocks occupied pockets, respects authoritative native validator callback, no arbitrary room input',()=>{
 const p=proposeFamilyFurnishing({...args,room:original,player:{x:-8.45,z:-4.95},
  validateDraft:draft=>({ok:!draft.items.some(i=>i.id==='ai-furnish-living')})});
 assert.ok(p.ok);assert.equal(p.nativeValidationRequired,false);
 assert.ok(!p.additions.some(i=>['ai-furnish-living','ai-furnish-bedroom'].includes(i.id)));
 assert.equal(p.route.newlyBlocked.length,0);
 assert.equal(proposeFamilyFurnishing({...args,room:original,colliders:[]}).ok,false);
 assert.equal(proposeFamilyFurnishing({...args,room:{...original,unit:'other'}}).ok,false);
});

test('whole-house plans pass the actual native validator/quote in both live-initialized widths, with no original cash mutation',()=>{
 for(const livingPreset of ['medium','wide']){
  const h=buildFamilyHome({settings:{mobile:true,dynamicLights:0},includeThresholdView:false,livingPreset});
  assert.ok(applyFamilyFixtures(h.root,{version:4,mirror:'original',coffeeTable:'south',sectional:'wall',livingPreset},h).ok);
  const opts={unit:FAMILY_BUILD_UNIT,colliders:h.colliders,livingMinX:h.rooms.find(r=>r.id==='living').minX};
  const proposal=proposeFamilyFurnishing({room:original,rooms:h.rooms,colliders:h.colliders,doors:h.doors,seats:h.furnitureSeats,cash:4000,validateDraft:draft=>validateRoom(draft,opts)});
  assert.equal(proposal.ok,true);assert.equal(proposal.nativeValidationRequired,false);
  assert.equal(proposal.additions.length,8,JSON.stringify(proposal.report));
  const {save}=createCareerSave({profile:{id:'whole-house-plan-qa',name:'Jordan QA',careerId:'producer',cash:4000}});
  const quote=changeRoom(save,proposal.room,opts);assert.ok(quote.ok,quote.reason);assert.equal(quote.cost,687);assert.equal(save.profile.cash,4000);assert.equal(quote.save.profile.cash,3313);
  assert.equal(validateRoom(proposal.room,opts).ok,true);
 }
});
