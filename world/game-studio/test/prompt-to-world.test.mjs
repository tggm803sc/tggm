import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFamilyHome} from '../../src/world/game/family-home.js';
import {FAMILY_BUILD_UNIT,emptyRoom,validateRoom,catalogFurniture,footprint,buildZones} from '../../src/world/life/furniture-room.js';
import {parseWorldPrompt,compileWorldPrompt,validateEditedPrompt,PROMPT_EXAMPLE} from '../src/prompt-to-world.js';

const home=buildFamilyHome({settings:{mobile:true,detail:'low',dynamicLights:0},includeThresholdView:false});
const contexts=(room=emptyRoom(FAMILY_BUILD_UNIT),availableCash=4000)=>({room,colliders:home.colliders,availableCash});
test('bounded prompt resolves real pocket, catalog aliases, canonical finishes/swatches, integer budget and existing preset vocabulary',()=>{
 const parsed=parseWorldPrompt(PROMPT_EXAMPLE);
 assert.deepEqual(parsed.request,{zoneId:'living',items:['side-table','warm-floor-lamp'],floor:'oak',wall:'sage',budget:400});
 assert.deepEqual(parseWorldPrompt('build bedroom desk with recording workspace; budget $1,000').request.items,['studio-stool','side-table']);
 assert.deepEqual(parseWorldPrompt('living room: 2 chairs; swatch meridian-teal; budget $500').request.items,['lounge-chair','lounge-chair']);
 assert.equal(parseWorldPrompt('living room with '+catalogFurniture('flat-screen-tv').id).ok,true);
});
test('unsupported, ambiguous, negative, destructive, unknown catalog or finish and malformed budget requests fail closed',()=>{
 for(const input of ['generate entire city terrain and NPC AI','living room with chair; terrain sculpt hill','living room with chair; floor made-up','living room with chair; budget $1.52','living room with chair; budget $100; budget $200','living room with chair and delete sofa','living room with unknown model','living room with 5 chairs','unknown room with lamp','living room with chair; swatch unknown','living room with chair; AI run command'])
  assert.equal(parseWorldPrompt(input).ok,false,input);
});
test('actual authored house colliders and canonical catalog produce stable detached additive plan and original provenance',()=>{
 const context=contexts(),before=structuredClone(context.room),colliders=structuredClone(context.colliders);
 const a=compileWorldPrompt(PROMPT_EXAMPLE,context),b=compileWorldPrompt(PROMPT_EXAMPLE,context);
 assert.ok(a.ok,a.reason);assert.deepEqual(a,b);assert.equal(a.plan.cost,129);
 assert.equal(a.plan.budget,400);assert.equal(a.plan.room.items.length,2);
 assert.deepEqual(a.plan.room.finishes,{wall:'sage',floor:'oak'});
 const checked=validateRoom(a.plan.room,{unit:FAMILY_BUILD_UNIT,colliders:home.colliders});
 assert.ok(checked.ok,checked.reason);
 const pocket=buildZones(FAMILY_BUILD_UNIT).find(z=>z.id==='living');
 for(const i of a.plan.room.items){
  assert.ok(catalogFurniture(i.catalogId));const f=footprint(i);assert.ok(f.minX>=pocket.minX&&f.maxX<=pocket.maxX&&f.minZ>=pocket.minZ&&f.maxZ<=pocket.maxZ);
 }
 assert.deepEqual(context.room,before);assert.deepEqual(context.colliders,colliders);
 assert.equal(a.plan.tasks.find(t=>t.id==='navigation').status,'not-tested');
 assert.ok(a.plan.sourcePaths.renderer.endsWith('apartment-furniture.js'));
});
test('budget/collision or missing scene evidence refuse whole proposal with no partial layout',()=>{
 for(const context of [contexts(undefined,100),{...contexts(),colliders:[]},{...contexts(),colliders:[{minX:-99,maxX:99,minZ:-99,maxZ:99}]}]){
  const r=compileWorldPrompt(PROMPT_EXAMPLE,context);assert.equal(r.ok,false);assert.equal(r.plan,undefined);
 }
});
test('edited layout revalidates swatch/placement and retains every existing item; stale draft and invented additions refused',()=>{
 const first=compileWorldPrompt(PROMPT_EXAMPLE,contexts());assert.ok(first.ok,first.reason);
 const context=contexts(first.plan.room),next=compileWorldPrompt('living room with rug; budget $100',context);
 assert.ok(next.ok,next.reason);
 const edited=structuredClone(next.plan.room),added=edited.items.find(i=>next.plan.added.some(a=>a.id===i.id));
 added.swatch='meridian-teal';
 assert.equal(validateEditedPrompt(next.plan,edited,context).ok,true);
 assert.equal(validateEditedPrompt(next.plan,JSON.stringify(edited),context).cost,45);
 const moved=structuredClone(edited);moved.items[0].x+=.25;
 assert.equal(validateEditedPrompt(next.plan,moved,context).ok,false);
 const off=structuredClone(edited);off.items.find(i=>i.id===added.id).x=999;
 assert.equal(validateEditedPrompt(next.plan,off,context).ok,false);
 const injected=structuredClone(edited);injected.items.push({...added,id:'injected'});
 assert.equal(validateEditedPrompt(next.plan,injected,context).ok,false);
 assert.equal(validateEditedPrompt(next.plan,edited,contexts()).ok,false);
 assert.equal(validateEditedPrompt(next.plan,edited,contexts(context.room,20)).ok,false);
});
