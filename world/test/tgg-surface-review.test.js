import test from 'node:test';
import assert from 'node:assert/strict';
import {createCareerSave} from '../src/world/save.js';
import {emptyRoom,FAMILY_BUILD_UNIT,FAMILY_YARD_UNIT,changeRoom,readRoom} from '../src/world/life/furniture-room.js';
import {surfaceReviewGrid,planSurfaceReview,stageWholeUnitFinish} from '../src/world/life/tgg-surface-review.js';
import {resolveCatalogAsset,createPreviewHydrator} from '../src/world/ui/tgg-catalog-asset-map.js';
import {furnitureThumbnailCacheSize,FURNITURE_THUMB_CACHE_LIMIT} from '../src/world/ui/furniture-thumbnail.js';
import {makeFurnitureVisual,createApartmentFurnitureGhost,setApartmentFurnitureGhostValidity} from '../src/world/game/apartment-furniture.js';
import {buildBuyHistory} from '../src/world/ui/build-buy-history.js';
const unit=FAMILY_BUILD_UNIT,options={unit,colliders:[]},save=()=>createCareerSave({profile:{id:'surface-qa',cash:4000}}).save;
const base={options,zoneId:'living',kind:'floor',finish:'oak',mode:'stroke'};
test('duplicate floor keys counted once; out of zone and unknown finishes rejected',()=>{
 const s=save(),room=emptyRoom(unit),before=structuredClone(s);
 let r=planSurfaceReview(s,room,{...base,points:[{x:0,z:0},{x:0,z:0},{x:1,z:0}]});
 assert.equal(r.ok,true,r.reason);assert.equal(r.report.changed,2);assert.equal(r.report.estimatedCost,8);assert.equal(r.report.actualCashEffect,0);
 assert.equal(planSurfaceReview(s,room,{...base,points:[{x:999,z:0}]}).ok,false);
 assert.equal(planSurfaceReview(s,room,{...base,finish:'invented'}).ok,false);
 assert.equal(planSurfaceReview(s,room,{...base,zoneId:'missing'}).ok,false);
 assert.deepEqual(s,before);
});
test('fill limited to one real furnishing pocket; perimeter edges unique',()=>{
 const s=save(),room=emptyRoom(unit),g=surfaceReviewGrid(unit,'living');
 const f=planSurfaceReview(s,room,{...base,mode:'fill'});
 assert.equal(f.report.selection,g.cols*g.rows);
 const w=planSurfaceReview(s,room,{...base,kind:'wall',finish:'sage',mode:'fill'});
 assert.equal(w.report.selection,2*(g.cols+g.rows));
 assert.equal(planSurfaceReview(s,room,{...base,kind:'wall',finish:'sage',points:[{x:1,z:1,edge:'N'}]}).ok,false);
 assert.equal(surfaceReviewGrid(FAMILY_YARD_UNIT,'yard'),null);
});
test('existing whole-unit material only: staging, undo, redo, budget and apply',()=>{
 const s=save(),room=emptyRoom(unit),history=buildBuyHistory(room);
 const r=stageWholeUnitFinish(s,room,{options,kind:'floor',finish:'oak'});
 assert.equal(r.ok,true,r.reason);assert.deepEqual(r.room.finishes,{floor:'oak'});assert.equal(r.budget.layoutCost,0);
 assert.equal(history.stage(r.room).finishes.floor,'oak');assert.equal(history.undo().finishes,undefined);
 assert.equal(history.redo().finishes.floor,'oak');assert.equal(s.profile.cash,4000);
 assert.equal(planSurfaceReview(s,r.room,{...base,mode:'fill'}).report.estimatedCost,0);
 const saved=changeRoom(s,r.room,options);assert.equal(saved.save.profile.cash,4000);assert.deepEqual(readRoom(saved.save,unit).finishes,{floor:'oak'});
 assert.equal(stageWholeUnitFinish(s,room,{options,kind:'floor',finish:'fake'}).ok,false);
});
test('actual canonical asset mapping, real swatch thumbnail and unavailable asset rejection',()=>{
 const a=resolveCatalogAsset('side-table','original',unit),b=resolveCatalogAsset('side-table','meridian-teal',unit);
 assert.ok(a.available&&b.available);assert.notEqual(a.thumbnail,b.thumbnail);assert.equal(a.thumbnail,resolveCatalogAsset('side-table','original',unit).thumbnail);
 assert.equal(resolveCatalogAsset('unmapped-glb','original',unit).available,false);
 assert.equal(resolveCatalogAsset('side-table','fake',unit).available,false);
 assert.ok(furnitureThumbnailCacheSize()<=FURNITURE_THUMB_CACHE_LIMIT);
});
test('real procedural mesh materials are isolated from another instance and placement ghost',()=>{
 const item={id:'table-a',catalogId:'side-table',x:-7,z:5,rotation:0,swatch:'meridian-teal'};
 const a=makeFurnitureVisual(item,unit),b=makeFurnitureVisual({...item,id:'table-b'},unit);
 const mat=node=>{let first;node.traverse(n=>{if(!first&&n.isMesh)first=n.material;});return first;};
 const am=mat(a),bm=mat(b);assert.notEqual(am,bm);const color=bm.color.getHex();
 am.color.set('#ff0000');assert.equal(bm.color.getHex(),color);
 const ghost=createApartmentFurnitureGhost(item,true,unit),gm=mat(ghost);
 setApartmentFurnitureGhostValidity(ghost,false);assert.notEqual(gm,bm);assert.equal(bm.color.getHex(),color);
 for(const node of [a,b,ghost])node.traverse(n=>{if(n.isMesh){n.geometry.dispose();n.material.dispose();}});
});
test('stale async hydration and closed editor results discarded',async()=>{
 let resolveA,resolveB;const seen=[],discarded=[];
 const hydration=createPreviewHydrator({load:k=>new Promise(resolve=>k==='a'?resolveA=resolve:resolveB=resolve),present:r=>seen.push(r),discard:r=>discarded.push(r)});
 const a=hydration.select('a'),b=hydration.select('b');resolveB('B');assert.equal(await b,true);resolveA('A');assert.equal(await a,false);
 const pending=hydration.select('a');hydration.dispose();resolveA('after close');assert.equal(await pending,false);
 assert.deepEqual(seen,['B']);assert.deepEqual(discarded,['A','after close']);
});
