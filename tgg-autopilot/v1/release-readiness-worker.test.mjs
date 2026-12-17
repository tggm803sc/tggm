import assert from 'node:assert/strict';
import test from 'node:test';
import { planReleaseWork } from './release-readiness-worker.mjs';
const head = 'a'.repeat(40), base = 'b'.repeat(40), other = 'c'.repeat(40);
const repo = 'tggm803sc/tggm', time='2026-12-15T20:00:00Z';
const releasePolicy = { checks:[{name:'Browser',appId:1}], artifacts:['receipt'], eligibleHumans:['Reviewer'] };
const entry = (number, overrides={}) => ({number,head,testedBase:base,intendedPublic:true,releasePolicy,retryWorkflow:'Browser',...overrides});
const snap = (number, overrides={}) => ({
  pr:{number,head,repo,testedBase:base,state:'open',isDraft:false,author:'builder',contributors:[]},
  currentBase:base,
  checks:[{head,name:'Browser',appId:1,status:'completed',conclusion:'success',updatedAt:time}],
  artifacts:[{head,name:'receipt',expired:false,verified:true}],
  reviews:[{head,login:'Reviewer',type:'User',state:'APPROVED',updatedAt:time}],...overrides,
});
const run = (q,s,bonus={}) => planReleaseWork({queue:q,snapshots:s,...bonus});
test('completion is a handoff, never a merge or approval',()=>{
  const p=run([entry(1)],[snap(1)]).next;
  assert.equal(p.decision,'handoff_ready');
  assert.equal(p.canApprove || p.canMerge || p.canPublish,false);
});
test('green with missing independent review remains held',()=>{
  const r=run([entry(1)],[snap(1,{reviews:[]})]);
  assert.equal(r.next,null);
  assert.deepEqual(r.plans[0].reasons,['independent_exact_head_review_missing']);
});
test('stale tested base and paused item are held, independent item advances',()=>{
  const r=run([entry(1),entry(2,{paused:true}),entry(3)],[snap(1,{currentBase:other}),snap(2),snap(3)]);
  assert.deepEqual(r.plans.slice(0,2).map(p=>p.reasons[0]),['base_or_state_changed','paused']);
  assert.equal(r.next.number,3);
});
test('dependency requires exact verified merge, not passed checks',()=>{
  const q=[entry(2,{dependencies:[{number:1,head}]})], s=[snap(2)];
  assert.equal(run(q,s).plans[0].reasons[0],'dependency_not_merged');
  assert.equal(run(q,s,{mergeReceipts:[{number:1,repo,branch:'main',mergedHead:other,verified:true}]}).next,null);
  assert.equal(run(q,s,{mergeReceipts:[{number:1,repo,branch:'main',mergedHead:head,verified:true}]}).next.number,2);
});
const failed = () => {
  const s=snap(1);
  s.pr.isDraft=true;
  s.reviews=[];
  s.checks[0]={...s.checks[0],conclusion:'failure',verifiedFailureKind:'runner_setup',runId:22};
  s.failure={run:{id:22,head,workflow:'Browser',status:'completed',conclusion:'failure'},failedJobs:[{
    id:14,name:'ci',complete:true,failedStep:'playwright install chromium',log:'Failed to fetch https://packages.microsoft.com/noble 403 Forbidden',
  }]};
  return s;
};
test('known setup error produces one candidate per exact revision and job name',()=>{
  const q=[entry(1)],s=[failed()], p=run(q,s).next;
  assert.equal(p.decision,'retry_candidate');
  assert.equal(p.jobId,14);
  s[0].failure.failedJobs[0].id=15;
  const r=run(q,s,{claimedRetries:[p.retryKey]});
  assert.equal(r.next,null);
  assert.ok(r.plans[0].reasons.includes('retry_budget_used'));
});
test('game failure and quota are not retry candidates',()=>{
  for(const kind of ['test_failure','artifact_storage_quota']){
    const s=failed();s.checks[0].verifiedFailureKind=kind;
    assert.equal(run([entry(1)],[s]).next,null);
  }
});
test('private, stale, or duplicate evidence cannot advance',()=>{
  assert.equal(run([entry(1,{intendedPublic:false})],[snap(1)]).next,null);
  assert.equal(run([entry(1,{head:other})],[snap(1)]).plans[0].reasons[0],'head_changed');
  assert.equal(run([entry(1)],[snap(1),snap(1)]).next,null);
});

test('a historical failure is not retried after a newer run',()=>{
  const s=failed();
  s.checks.push({...s.checks[0],runId:23,updatedAt:'2026-12-15T20:01:00Z'});
  assert.equal(run([entry(1)],[s]).next,null);
});
