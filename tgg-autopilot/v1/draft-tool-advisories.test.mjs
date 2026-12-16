import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {filterDraftEvidence as filter} from './draft-evidence-filter.mjs';
import {normalizeAdvisories,runAdvisoryTools,validateAdvisoriesForHead} from './draft-tool-advisories.mjs';

const head='a'.repeat(40),older='b'.repeat(40),base='c'.repeat(40),updatedAt='2026-01-01T00:00:00Z';
const specSha='d'.repeat(64),artifactSha='e'.repeat(64);
const review={schema:'tgg.review-guide.v1',base,head,chapters:[{name:'TGG World',files:[{path:'world/a.js',kind:'source-and-config'}],findings:[{severity:'high',rule:'review-rule',path:'world/a.js',line:2,id:'x'}],partialFiles:0}],comparison:null,limitations:'Advisory only.'};
const specPass={schema:'tgg.spec-check.v1',specId:'tgg-beta',revision:head,specSha256:specSha,status:'pass',requirements:[{id:'g101',kind:'gameplay',check:'garage',result:'matched'}],reasons:[],approved:false,scope:'Matches supplied receipts only.'};
const specHold={...specPass,status:'hold',requirements:[{id:'g101',kind:'gameplay',check:'garage',result:'missing-evidence'}],reasons:['missing']};
const plan={schema:'tgg.deploy.plan.v1',status:'PLAN_ONLY',services:[{id:'world-preview',state:'REVIEW_ONLY',revision:head,blockers:[]}],receiptTrust:'caller supplied',effect:'none',applyExecuted:false,productionPromoted:false};
const heldPlan={...plan,status:'HELD',services:[{id:'world-preview',state:'HELD',revision:head,blockers:[{code:'NO_RECEIPT'}]}]};
const complete={expectedHead:head,pr:{head,author:'writer',contributors:[]},policy:{checks:[{name:'CI',appId:123}],artifacts:['receipt'],eligibleHumans:['reviewer']},checks:[{head,updatedAt,name:'CI',appId:123,status:'completed',conclusion:'success'}],artifacts:[{head,name:'receipt',verified:true,expired:false}],reviews:[{head,updatedAt,login:'Reviewer',type:'User',state:'APPROVED'}]};

test('normalizes all three advisory tools and preserves exact-head read-only flags',()=>{
  const a=normalizeAdvisories({expectedHead:head,reviewGuide:review,specCheck:specPass,deployBlueprint:plan});
  assert.equal(a.status,'advisory_clear');
  assert.equal(a.advisoryOnly,true);assert.equal(a.deployFree,true);assert.equal(a.approved,false);
  assert.deepEqual(a.inputs.map(i=>[i.tool,i.status]),[['review-guide','reported'],['spec-check','pass'],['deploy-blueprint','plan_only']]);
  assert.equal(a.inputs[0].high,1);
});
test('tool holds are advisory attention, not approval',()=>{
  const a=normalizeAdvisories({expectedHead:head,reviewGuide:review,specCheck:specHold,deployBlueprint:heldPlan});
  assert.equal(a.status,'advisory_attention');
  assert.equal(a.approved,false);
  assert.ok(a.holds.includes('missing'));
  assert.ok(a.holds.includes('NO_RECEIPT'));
});
test('stale heads and revisions are rejected as advisory blockers',()=>{
  const a=normalizeAdvisories({expectedHead:head,reviewGuide:{...review,head:older},specCheck:{...specPass,revision:older},deployBlueprint:{...plan,services:[{...plan.services[0],revision:older}]}});
  assert.deepEqual(a.advisoryBlockers.sort(),['blueprint_revision_mismatch','review_guide_head_mismatch','spec_check_revision_mismatch']);
  assert.equal(a.status,'advisory_attention');
});
test('approval or deploy claims inside receipts are rejected',()=>{
  const spec=normalizeAdvisories({expectedHead:head,specCheck:{...specPass,approved:true}});
  assert.ok(spec.advisoryBlockers.includes('spec_check_must_not_approve'));
  const planBad=normalizeAdvisories({expectedHead:head,deployBlueprint:{...plan,applyExecuted:true}});
  assert.ok(planBad.advisoryBlockers.includes('blueprint_not_deploy_free'));
  assert.equal(planBad.deployFree,false);
});
test('filter accepts advisory inputs without treating them as independent approval',()=>{
  const a=normalizeAdvisories({expectedHead:head,reviewGuide:review,specCheck:specPass,deployBlueprint:plan});
  const held=filter({...complete,reviews:[],advisories:a});
  assert.equal(held.status,'held');
  assert.deepEqual(held.blockers.map(b=>b.reason),['independent_exact_head_review_missing']);
  assert.equal(held.advisories.approved,false);
  assert.equal(held.advisories.advisoryOnly,true);
  const ok=filter({...complete,advisories:a});
  assert.equal(ok.status,'evidence_complete');
  assert.equal(ok.readOnly,true);
  assert.equal(ok.advisories.deployFree,true);
});
test('filter flags stale or unsafe advisory input without changing the human evidence gate',()=>{
  const stale=filter({...complete,advisories:normalizeAdvisories({expectedHead:older,reviewGuide:review,specCheck:specPass,deployBlueprint:plan})});
  assert.ok(stale.advisories.advisoryBlockers.includes('advisory_head_mismatch'));
  assert.equal(stale.advisories.status,'advisory_attention');
  const unsafe=filter({...complete,advisories:{...normalizeAdvisories({expectedHead:head,reviewGuide:review,specCheck:specPass,deployBlueprint:plan}),approved:true}});
  assert.ok(unsafe.advisories.advisoryBlockers.includes('advisory_must_not_approve'));
  assert.equal(unsafe.advisories.deployFree,false);
  assert.equal(unsafe.status,'evidence_complete');
});
test('validate rejects non-advisory or deploy-capable receipts',()=>{
  const a=validateAdvisoriesForHead({schema:'tgg.autopilot.draft-advisories.v1',head,advisoryOnly:false,deployFree:false,approved:true,inputs:[]},head);
  assert.equal(a.approved,false);
  assert.ok(a.advisoryBlockers.includes('advisory_only_flag_missing'));
  assert.ok(a.advisoryBlockers.includes('advisory_not_deploy_free'));
  assert.ok(a.advisoryBlockers.includes('advisory_must_not_approve'));
});
test('runner invokes only allowed local tool scripts and returns normalized advisories',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tgg-advisory-test-'));
  try{
    fs.writeFileSync(path.join(dir,'cli.mjs'),`import fs from 'node:fs';import path from 'node:path';const a=process.argv.slice(2);const o=a[a.indexOf('--out')+1];const h=a[a.indexOf('--head')+1];const b=a[a.indexOf('--base')+1];fs.writeFileSync(path.join(o,'review-guide.json'),JSON.stringify({schema:'tgg.review-guide.v1',base:b,head:h,chapters:[],comparison:null,limitations:'fixture'}));\n`);
    fs.writeFileSync(path.join(dir,'spec-check.mjs'),`import fs from 'node:fs';const p=JSON.parse(fs.readFileSync(0,'utf8'));process.stdout.write(JSON.stringify({schema:'tgg.spec-check.v1',specId:p.spec.id,revision:process.argv[3],specSha256:process.argv[4],status:'hold',requirements:[],reasons:['fixture-hold'],approved:false,scope:'fixture'}));process.exitCode=1;\n`);
    fs.writeFileSync(path.join(dir,'blueprint-plan.mjs'),`process.stdout.write(JSON.stringify({schema:'tgg.deploy.plan.v1',status:'HELD',services:[{id:'s',state:'HELD',revision:'${head}',blockers:[{code:'NO_RECEIPT'}]}],receiptTrust:'fixture',effect:'none',applyExecuted:false,productionPromoted:false}));process.exitCode=2;\n`);
    const out=runAdvisoryTools({expectedHead:head,baseHead:base,reviewGuide:{cliPath:path.join(dir,'cli.mjs')},specCheck:{scriptPath:path.join(dir,'spec-check.mjs'),specSha256:specSha,packet:{spec:{id:'s'},evidence:[]}},deployBlueprint:{scriptPath:path.join(dir,'blueprint-plan.mjs'),blueprint:{schema:'tgg.deploy.blueprint.v1'}}});
    assert.equal(out.status,'advisory_attention');
    assert.equal(out.approved,false);assert.equal(out.deployFree,true);
    assert.equal(out.inputs[0].status,'reported');
    assert.equal(out.inputs[1].status,'hold');
    assert.equal(out.inputs[2].status,'held');
    const bad=runAdvisoryTools({expectedHead:head,baseHead:base,deployBlueprint:{scriptPath:path.join(dir,'missing','blueprint-plan.mjs'),blueprint:{}}});
    assert.equal(bad.inputs[2].status,'unavailable');
    const notAllowed=runAdvisoryTools({expectedHead:head,baseHead:base,deployBlueprint:{scriptPath:path.join(dir,'package.json'),blueprint:{}}});
    assert.equal(notAllowed.inputs[2].status,'invalid');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('committed example config names all three local tools without fetching branches',()=>{
  const config=JSON.parse(fs.readFileSync(new URL('./draft-tool-advisories.example.json',import.meta.url),'utf8'));
  assert.equal(config.reviewGuide.cliPath.endsWith('/review-guide-824/tgg-review/cli.mjs'),true);
  assert.equal(config.specCheck.scriptPath.endsWith('/spec-check-831/tgg-review/spec-check.mjs'),true);
  assert.equal(config.deployBlueprint.scriptPath.endsWith('/deploy-blueprints-832/tgg-deploy/blueprint-plan.mjs'),true);
  assert.equal(/^https?:/.test(JSON.stringify(config)),false);
  assert.equal(config.specCheck.packet.evidence.length,0);
  assert.equal(config.deployBlueprint.blueprint.receipts.length,0);
});
