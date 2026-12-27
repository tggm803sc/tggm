import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {emptyRoom,FAMILY_BUILD_UNIT,FAMILY_YARD_UNIT,buildZone} from '../src/world/life/furniture-room.js';
import {makeFurnitureVisual} from '../src/world/game/apartment-furniture.js';
import {browserToUnreal,canonicalReviewSegments,createScenePackage,canonicalSceneJson} from '../src/world/studio/tgg-scene-package.js';

const unit=FAMILY_BUILD_UNIT;
const room=()=>({...emptyRoom(unit),items:[
 {id:'private-record-a',catalogId:'side-table',x:-7,z:5,rotation:90,swatch:'meridian-teal'},
 {id:'private-record-b',catalogId:'side-table',x:-5,z:5,rotation:0}
],finishes:{wall:'sage',floor:'oak'}});
const opts={reviewBudget:1000,reviewEdges:[{a:[-8,4],b:[-6,4]},{a:[-6,4],b:[-8,4]},{a:[-7,4],b:[-5,4]}]};
test('deterministic manifest and SHA-256 do not reveal private record identifiers or timestamp',async()=>{
 const input=room(),before=structuredClone(input),a=await createScenePackage(input,opts);
 input.items.reverse();input.items[0].id='new-source-record';
 const b=await createScenePackage(input,{...opts,reviewEdges:[...opts.reviewEdges].reverse()});
 assert.deepEqual(a,b);
 assert.equal(a.receipt.sha256,createHash('sha256').update(a.document).digest('hex'));
 assert.equal(a.receipt.bytes,Buffer.byteLength(a.document));
 assert.ok(!a.document.includes('private-record')&&!a.document.includes('new-source-record'));
 assert.deepEqual(before,room());
 const pkg=JSON.parse(a.document);
 assert.equal(pkg.schema,'tgg.scene.package.v1');
 assert.deepEqual(pkg.whole_unit_finishes,{floor:'oak',wall:'sage'});
 assert.deepEqual(pkg.budget,{kind:'disposable_fresh_purchase_estimate',starting:1000,catalog_total:130,remaining:870});
 assert.deepEqual(pkg.floor_tiles,[]);
 assert.equal(pkg.wall_segments.length,1);
 assert.equal(pkg.actors.length,2);
 for(const actor of pkg.actors){
  assert.equal(actor.native_asset_path,null);
  assert.equal(actor.native_status,'HOLD_NO_VERIFIED_NATIVE_ITEM_BINDING');
  assert.equal(actor.source_mapping.catalog_id,'side-table');
 }
});
test('validation refuses save containers, altered options, unknown item/swatches and insufficient demo funds',async()=>{
 const source=room(),before=structuredClone(source);
 await assert.rejects(createScenePackage({profile:{cash:10000},room:source},opts));
 await assert.rejects(createScenePackage(source,{...opts,save:{}}));
 await assert.rejects(createScenePackage(source,{...opts,reviewBudget:129}));
 await assert.rejects(createScenePackage(source,{...opts,reviewBudget:Infinity}));
 await assert.rejects(createScenePackage({...source,items:[{...source.items[0],catalogId:'imagined-bp'}]},opts));
 await assert.rejects(createScenePackage({...source,items:[{...source.items[0],swatch:'fake'}]},opts));
 assert.deepEqual(source,before);
});
test('exact transform basis maps position and authored yaw, yard elevation retained',async()=>{
 assert.deepEqual(browserToUnreal(-7,0,5,90),{location_cm:[-700,500,0],rotation_deg:[0,-90,0],scale:[1,1,1]});
 assert.deepEqual(browserToUnreal(1,0.064,2,0).location_cm,[100,200,6.4]);
 assert.deepEqual(browserToUnreal(1,0,2,270).rotation_deg,[0,-270,0]);
 assert.throws(()=>browserToUnreal(1,0,2,360));
 const pkg=JSON.parse((await createScenePackage(room(),opts)).document);
 const a=pkg.actors.find(row=>row.swatch_id==='meridian-teal');
 assert.deepEqual(a.transform,browserToUnreal(-7,0,5,90));
 const visual=makeFurnitureVisual(room().items[0],unit);
 assert.equal(visual.position.x,-7);
 assert.equal(visual.position.z,5);
 assert.equal(visual.rotation.y,Math.PI/2);
 let meshes=0;visual.traverse(n=>{if(n.isMesh){meshes++;n.geometry.dispose();n.material.dispose();}});
 assert.ok(meshes>0);
});
test('shared and overlapping review edges canonicalized; out-of-bounds/diagonal/zero rejected',()=>{
 const edges=canonicalReviewSegments(opts.reviewEdges,buildZone(unit));
 assert.deepEqual(edges,[{a_cm:[-800,400,0],b_cm:[-500,400,0],kind:'review_edge_not_physical_wall'}]);
 for(const e of [{a:[-9,4],b:[-5,4]},{a:[-8,4],b:[-5,5]},{a:[-8,4],b:[-8,4]}])
  assert.throws(()=>canonicalReviewSegments([e],buildZone(unit)));
});
test('v2 room preserves existing whole-unit finishes only; no invented walls or floor tiles',async()=>{
 const pkg=JSON.parse((await createScenePackage(emptyRoom(FAMILY_YARD_UNIT),{reviewBudget:0,reviewEdges:[]})).document);
 assert.equal(pkg.actors.length,0);assert.equal(pkg.wall_segments.length,0);assert.equal(pkg.floor_tiles.length,0);
 assert.deepEqual(pkg.whole_unit_finishes,{wall:'original',floor:'original'});
 assert.equal(pkg.holds.length,3);
});
test('Python preflight reads the real manifest and refuses unsafe contexts without touching project, files or Unreal',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'tgg-scene-review-'));
 try{
  const run='0123456789abcdef0123456789abcdef',name='TGGSceneReview_'+run,root=join(dir,name);
  mkdirSync(root);mkdirSync(join(root,'Content')); 
  const project=join(root,name+'.uproject'),marker=join(root,'.tgg-scene-review.json');
  writeFileSync(project,'{"FileVersion":3}');writeFileSync(marker,JSON.stringify({schema:'tgg.scene.review.target.v1',run_id:run,purpose:'review-only'}));
  const {document,receipt}=await createScenePackage(room(),opts);
  const p=join(dir,'scene.json'),r=join(dir,'receipt.json');writeFileSync(p,document);writeFileSync(r,JSON.stringify(receipt));
  const script=fileURLToPath(new URL('../../scripts/unreal/tgg_scene_package_preflight.py',import.meta.url));
  const target='/Game/TGGSceneReview/Review_'+run;
  const args=['--package',p,'--receipt',r,'--project',project,'--run-id',run,'--expected-sha256',receipt.sha256,'--target-map',target,'--confirm','isolated_review_no_write'];
  const invoke=(args)=>execFileSync(process.platform==='win32'?'python':'python3',[script,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  const result=JSON.parse(invoke(args));
  assert.equal(result.status,'HOLD_NO_NATIVE_IMPORT');assert.equal(result.actor_count,2);assert.equal(result.mutations,0);
  assert.equal(result.native_editor_launched,false);assert.equal(readFileSync(project,'utf8'),'{"FileVersion":3}');
  assert.deepEqual(readdirSync(join(root,'Content')),[]);
  const replace=(arg,value)=>args.map((v,i)=>args[i-1]===arg?value:v);
  for(const [key,value] of [['--target-map','/Game/Main'],['--confirm','yes'],['--expected-sha256','0'.repeat(64)],['--project',join(dir,'Production.uproject')]])
   assert.throws(()=>invoke(replace(key,value)));
  // Recompute a matching hash for a manifest with an invented class path.
  const altered=JSON.parse(document);altered.actors[0].native_asset_path='/Game/Unverified';
  const forged=canonicalSceneJson(altered),sha=createHash('sha256').update(forged).digest('hex');
  writeFileSync(p,forged);writeFileSync(r,JSON.stringify({...receipt,sha256:sha,bytes:Buffer.byteLength(forged)}));
  assert.throws(()=>invoke(replace('--expected-sha256',sha)));
  writeFileSync(p,document);writeFileSync(r,JSON.stringify(receipt));
  writeFileSync(join(root,'Content','Existing.umap'),'not disposable');
  assert.throws(()=>invoke(args));
  assert.equal(readFileSync(join(root,'Content','Existing.umap'),'utf8'),'not disposable');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
