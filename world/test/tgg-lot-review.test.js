import test from 'node:test';
import assert from 'node:assert/strict';
import {createCareerSave} from '../src/world/save.js';
import {emptyRoom,FAMILY_BUILD_UNIT,PRO_ROOM_FORMAT,changeRoom,readRoom,validateRoom} from '../src/world/life/furniture-room.js';
import {evaluateLotReview,exportLotReview,importLotReview} from '../src/world/life/tgg-lot-review.js';
import {buildBuyHistory} from '../src/world/ui/build-buy-history.js';
const unit=FAMILY_BUILD_UNIT,options={unit,colliders:[]};
const makeSave=(cash=4000)=>createCareerSave({profile:{id:'lot-qa',name:'Fixture',cash,careerId:'producer'}}).save;
const item=(id='table-a',x=-7,z=5,rotation=0)=>({id,catalogId:'side-table',x,z,rotation});
const lot=(items=[item()])=>({format:PRO_ROOM_FORMAT,unit,items});
const quote=(save,room=lot(),opts={})=>evaluateLotReview(save,room,{options,condition:50,markup:25,...opts});
test('appraisal and retail quote use real catalog and leave save unchanged',()=>{
 const save=makeSave(),before=structuredClone(save),result=quote(save);
 assert.equal(result.ok,true,result.reason);
 assert.deepEqual(result.report.budget,{startingCash:4000,layoutCost:65,afterApply:3935});
 assert.equal(result.report.valuation.actualResale,32);
 assert.equal(result.report.valuation.proposedResale,16);
 assert.equal(result.report.valuation.retailValue,82);
 assert.equal(result.report.previewOnly,true);assert.deepEqual(save,before);
 const applied=changeRoom(save,result.room,options);
 assert.equal(applied.save.profile.cash,3935);
 const resale=changeRoom(applied.save,lot([]),options);
 assert.equal(resale.cost,-32);assert.equal(resale.save.profile.cash,3967);
});
test('duplicate model diminishes weighting even for cosmetic variant',()=>{
 const r=quote(makeSave(),lot([item(),{...item('table-b',-5,5),swatch:'amber-oak'}]));
 assert.equal(r.ok,true,r.reason);
 assert.equal(r.report.environment.distinctModels,1);
 assert.equal(r.report.environment.weightedCount,1.5);
 assert.deepEqual(r.report.items.map(i=>i.duplicateWeight),[1,.5]);
});
test('every rotated orientation is accepted only when within canonical bounds',()=>{
 for(const rotation of [0,90,180,270]){
  assert.equal(quote(makeSave(),lot([item('test',-7,5,rotation)])).ok,true);
  assert.equal(quote(makeSave(),lot([item('test',-100,5,rotation)])).ok,false);
 }
});
test('export determinism, validated staged snapshot and existing history undo/redo',()=>{
 const save=makeSave();const history=buildBuyHistory(emptyRoom(unit));
 const a=exportLotReview(save,lot(),{options,condition:50,markup:25});
 const b=exportLotReview(save,lot(),{options,condition:50,markup:25});
 assert.equal(a.ok,true,a.reason);assert.equal(a.document,b.document);
 const result=importLotReview(save,a.document,options);
 assert.equal(result.ok,true,result.reason);
 assert.equal(history.stage(result.room).items.length,1);
 assert.equal(history.undo().items.length,0);
 assert.equal(history.redo().items.length,1);
 assert.equal(readRoom(save,unit).items.length,0);assert.equal(save.profile.cash,4000);
});
test('tampered amounts, stale cash, duplicates, orphan parents, invalid slots and collision refused',()=>{
 const save=makeSave(),a=exportLotReview(save,lot(),{options,condition:50,markup:25});
 assert.equal(a.ok,true,a.reason);
 function rejects(edit,opts=options,otherSave=save){
  const doc=JSON.parse(a.document);edit(doc);
  assert.equal(importLotReview(otherSave,JSON.stringify(doc),opts).ok,false);
 }
 rejects(d=>d.budget.afterApply=-10);rejects(d=>d.budget.layoutCost=0);
 rejects(d=>d.review.markup=-1);rejects(d=>d.review.condition=101);
 rejects(d=>d.room.items.push({...d.room.items[0],x:-5}));
 rejects(d=>d.room.items[0].parentId='missing-parent');
 rejects(d=>d.room.items[0].slot='invented-slot');
 rejects(d=>d.room.items[0].x=500);rejects(d=>d.room.items[0].swatch='fake');
 rejects(d=>d.room.items[0].price=-1);
 rejects(d=>{}, {unit,colliders:[{minX:-7.4,maxX:-6.6,minZ:4.6,maxZ:5.4}]});
 rejects(d=>{},options,makeSave(3900));
 assert.equal(quote(makeSave(10)).ok,false);
 assert.deepEqual(readRoom(save,unit).items,[]);
});
