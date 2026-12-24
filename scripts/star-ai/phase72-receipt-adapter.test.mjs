import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { verifyNativeRun, reconcilePhase72To77, publishReview } from './phase72-receipt-adapter.mjs';
import { listProductionTargets } from '../../world/src/integrations/production-pipeline.js';

const digest=x=>createHash('sha256').update(x).digest('hex');
const runId='a'.repeat(32), inner='b'.repeat(32), assetRunId='c'.repeat(32);
const context={runId,branch:'qa/tgg-native-import-fixture',commit:'d'.repeat(40),fence:7,qaRoot:'isolated_qa/'+runId};
const source={
 ...Object.fromEntries(listProductionTargets().filter(x=>x.source).map(x=>[x.source.glb_path,x.source.sha256])),
 'chester-family-house-layout.json':'60618f410b03df47b798049a5b6c5c6386427bf4a3b0ebcad21cb3cbd5b5bd4b',
 'export-receipt.json':'808c494822c946ce3a3aea4d39fde5ff85d2b32101ffd9d3b6e4e3421f0d0b69'
};
function fixture(t) {
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'tgg-phase72-test-'));
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const qa=path.join(tmp,'isolated_qa'),root=path.join(qa,runId);
 fs.mkdirSync(root,{recursive:true});
 const ref='/Game/TGGWorld/IsolatedImport/QA_'+inner;
 const imp={run_id:inner,native_import:'SCENE_IMPORT_SAVED',native_gameplay:'NOT_VERIFIED',content_root:ref,
  preflight:{asset_sha256:source},house:{map:ref+'/FamilyHouse/FamilyHouse_Preview',new_actors:1,static_mesh_components:1,transform_parity:'NOT_VERIFIED',collision:'NOT_VERIFIED'},
  car:{map:ref+'/MeridianHorizon/MeridianHorizon_Preview',new_actors:1,static_mesh_components:1,transform_parity:'NOT_VERIFIED',collision:'NOT_VERIFIED'}};
 const rr={format:'tgg.phase73-75.native-run.v1',run_id:runId,branch:context.branch,commit:context.commit,
  fence:context.fence,qa_root:context.qaRoot,source_sha256:source,project_before_sha256:'0'.repeat(64),project_after_sha256:'1'.repeat(64),
  importer_exit:0,importer_run_id:inner,startup_exit:0,compile:'BUILD_RECEIPTS_PRESENT',asset_import:'SCENE_IMPORT_RECEIPT_PRESENT',
  startup:'REPORT_PRESENT_REVIEW_REQUIRED',gameplay:'NOT_VERIFIED',play_tested:false,status:'NATIVE_RECEIPTS_REVIEW_REQUIRED',files:[]};
 const put=(name,value)=>{
  const bytes=Buffer.from(typeof value==='string'?value:JSON.stringify(value));
  const p=path.join(root,name);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,bytes);
  rr.files=rr.files.filter(f=>f.path!==name);
  rr.files.push({path:name,bytes:bytes.length,sha256:digest(bytes)});
 };
 const report={tests:['TGG.Native.Startup.ExplicitOptIn','TGG.Native.Startup.OperatorIsolation'].map(fullTestPath=>({fullTestPath,state:'Success',errors:0}))};
 for(const n of ['importer-console.log','ubt-before-plugin.log','ubt-with-python-plugin.log','editor-import.log','startup-editor.log','startup-console.log']) put(n,'synthetic fixture only');
 put('ubt-build-receipt.json',{run_id:inner,branch:context.branch,exit_code:0,plugin_rebuild_exit_code:0});
 put('native-import-receipt.json',imp);
 put('automation-report/index.json',report);
 const save=()=>fs.writeFileSync(path.join(root,'native-qa-receipt.json'),JSON.stringify(rr));
 save();return {qa,root,rr,save,put,report,imp};
}
test('synthetic successful native receipt remains review only',t=>{
 const f=fixture(t);const r=verifyNativeRun(f.qa,context);
 assert.equal(r.status,'NATIVE_BUILD_IMPORT_STARTUP_RECEIPTS_REVIEW_REQUIRED');assert.equal(r.playTested,false);
});
test('missing native receipt stays pending',t=>{
 const f=fixture(t);fs.unlinkSync(path.join(f.root,'native-qa-receipt.json'));
 assert.equal(verifyNativeRun(f.qa,context).status,'UNVERIFIED_LOCAL_EXECUTION_REQUIRED');
});
test('stale fence/commit and protected branch rejected',t=>{
 const f=fixture(t);
 assert.throws(()=>verifyNativeRun(f.qa,{...context,fence:8}),/Stale/);
 assert.throws(()=>verifyNativeRun(f.qa,{...context,commit:'e'.repeat(40)}),/Stale/);
 assert.throws(()=>verifyNativeRun(f.qa,{...context,branch:'main'}),/Invalid expected context/);
});
test('modified log rejected, not just exit code',t=>{
 const f=fixture(t);fs.appendFileSync(path.join(f.root,'ubt-before-plugin.log'),'tampered');
 assert.throws(()=>verifyNativeRun(f.qa,context),/Payload SHA/);
});
test('skipped or missing actual startup test rejected even with recomputed hashes',t=>{
 const f=fixture(t);f.report.tests[0].state='NotRun';f.put('automation-report/index.json',f.report);f.save();
 assert.throws(()=>verifyNativeRun(f.qa,context),/Startup automation/);
 f.report.tests.shift();f.put('automation-report/index.json',f.report);f.save();
 assert.throws(()=>verifyNativeRun(f.qa,context),/Startup automation/);
});
test('receipt claiming PLAY-TESTED rejected',t=>{
 const f=fixture(t);f.rr.play_tested=true;f.save();assert.throws(()=>verifyNativeRun(f.qa,context),/promoted/);
});
test('wrong native map or source rejected',t=>{
 const f=fixture(t);f.imp.house.map='/Game/Maps/Production';f.put('native-import-receipt.json',f.imp);f.save();
 assert.throws(()=>verifyNativeRun(f.qa,context),/scene evidence/);
});
test('path traversal and linked log rejected',t=>{
 const f=fixture(t);f.rr.files.push({path:'../personal-save',bytes:5,sha256:'0'.repeat(64)});f.save();
 assert.throws(()=>verifyNativeRun(f.qa,context),/file pin/);
 f.rr.files.pop();f.save();
 fs.unlinkSync(path.join(f.root,'startup-editor.log'));
 fs.symlinkSync(path.join(f.root,'startup-console.log'),path.join(f.root,'startup-editor.log'));
 assert.throws(()=>verifyNativeRun(f.qa,context),/Redirected/);
});
test('failed native receipt cannot promote and missing real assets HOLD',async t=>{
 const f=fixture(t);f.rr.status='HOLD';f.rr.importer_exit=1;f.save();
 const r=await reconcilePhase72To77({qaRoot:f.qa,assetRunId,context,expectedFence:7});
 assert.equal(r.native.status,'HOLD_NATIVE_FAILED_OR_INCOMPLETE');assert.equal(r.playTested,false);
 assert.ok(r.repairs.every(x=>x.status==='HOLD_REPAIR'));
 await assert.rejects(reconcilePhase72To77({qaRoot:f.qa,assetRunId,context,expectedFence:8}),/Stale/);
});
test('optional review output is no-clobber, does not advance fence',async t=>{
 const f=fixture(t);
 const r=await reconcilePhase72To77({qaRoot:f.qa,assetRunId,context,expectedFence:7});
 const p=publishReview(f.qa,r);assert.equal(JSON.parse(fs.readFileSync(p)).context.fence,7);
 assert.throws(()=>publishReview(f.qa,r),/EEXIST/);
 assert.equal(JSON.parse(fs.readFileSync(p)).playTested,false);
});
test('committed observed receipts document both LOD budgets, no native promotion',()=>{
 for(const a of listProductionTargets().filter(x=>x.source)){
  const r=JSON.parse(fs.readFileSync(new URL('../../assets/phase72-evidence/'+a.asset_id+'.json',import.meta.url),'utf8'));
  assert.equal(r.source_sha256,a.source.sha256);assert.equal(r.required_uv_missing,0);
  assert.equal(r.play_tested,false);assert.ok(r.lods.lod1.triangles<=a.budget.mobile_triangles);
  assert.ok(r.lods.lod2.triangles<r.lods.lod1.triangles);assert.equal(r.collision_native_binding,'NOT_TESTED');
 }
});
