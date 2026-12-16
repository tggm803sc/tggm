import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewHandoff} from './draft-evidence-filter-review-bridge.mjs';

const head='2a4b0c7cfcb257f8a8695d99147adc6f859efea6',base='99f889ef8bc4efad054c135c2e055f2579e131e0';
const testedMerge='a'.repeat(40),pins={head,base,testedMerge};
const id={repository:'tggm803sc/tggm',number:720,target:'main',...pins};
function fixture(){
  return {candidate:{...id,currentMain:base,open:true,merged:false},
    autoNext:{...id,report:{head,status:'evidence_complete',blockers:[],readOnly:true}},
    shipper:{...id,report:{schema:'tgg.shipper.v1',number:720,head,state:'ready-for-protected-review',
      blockers:[],evidence:{tested:true,independentApproval:true,ownerShipInstruction:true,merged:false,liveVerified:false},
      did:{createsApproval:false,authorizesRelease:false,merged:false,deployed:false,mutated:false}}}};
}
test('Q720 synthetic holds propagate without pretending approvals or communications',()=>{
  const p=fixture();p.autoNext.report.status='held';
  p.shipper.report.state='tested-on-hold';p.shipper.report.blockers=['independent-approval-missing'];
  const r=reviewHandoff(p,pins);
  assert.equal(r.state,'hold');
  assert.deepEqual(r.blockers,['existing-auto-next-hold','existing-shipper-hold']);
  assert.deepEqual(r.next,{role:'bonnie',destination:'existing-auto-next',action:'record-existing-holds'});
  for(const k of ['approved','queued','merged','published'])assert.equal(r[k],false);
});
test('complete existing receipts yield an advisory handoff only',()=>{
  const r=reviewHandoff(fixture(),pins);
  assert.equal(r.state,'handoff-only');
  assert.equal(r.next.action,'point-to-existing-protected-review');
  assert.equal(r.approved,false);
});
test('exact contextual pins are required for candidate and both existing receipts',()=>{
  const p=fixture();p.autoNext.base='b'.repeat(40);
  p.shipper.testedMerge='c'.repeat(40);p.candidate.currentMain='d'.repeat(40);
  assert.deepEqual(reviewHandoff(p,pins).blockers,[
    'candidate-pins-unverified','auto-next-receipt-missing-or-stale','shipper-receipt-missing-or-stale']);
  const q=fixture();delete q.autoNext;
  assert.equal(reviewHandoff(q,pins).state,'hold');
});
test('head-only, live or mutated report cannot be treated as a pending handoff',()=>{
  const p=fixture();delete p.autoNext.testedMerge;p.shipper.report.state='live-verified';
  assert.deepEqual(reviewHandoff(p,pins).blockers,['auto-next-receipt-missing-or-stale','existing-shipper-hold']);
  const q=fixture();q.shipper.report.did.merged=true;
  assert.equal(reviewHandoff(q,pins).state,'hold');
});

const ai={appId:402,actorId:502,mode:'formal-review'};
const configured={...pins,ai};
const decision={id:99,commit_id:head,submitted_at:'2026-12-16T06:00:00Z',
  user:{id:502,type:'Bot'},state:'APPROVED'};
function aiFixture(){
  const p=fixture();
  p.candidate={...p.candidate,authorId:601,contributorIds:[602],authoringAppIds:[403]};
  p.autoNext.report.status='held';
  p.autoNext.report.blockers=[{reason:'independent_exact_head_review_missing',gate:'human_review'}];
  p.shipper.report.state='tested-on-hold';p.shipper.report.evidence.independentApproval=false;
  p.shipper.report.blockers=['independent-approval-missing'];
  p.aiEvidence={...id,source:'github-pull-request-reviews',mode:'formal-review',appId:402,actorId:502,
    events:[{...decision}]};
  return p;
}
test('opt-in exact formal bot review creates no human approval and only advisory handoff',()=>{
  const p=aiFixture();const r=reviewHandoff(p,configured);
  assert.equal(r.state,'handoff-only');assert.equal(r.reviewEvidence,'formal-review');
  assert.equal(r.approved,false);assert.equal(r.merged,false);
  assert.equal(reviewHandoff(p,pins).state,'hold');
});
test('comments, stale head/base/merge, wrong provider, author and dismissals hold',()=>{
  const cases=[
    p=>p.aiEvidence.events[0].state='COMMENTED',
    p=>p.aiEvidence.events[0].commit_id='b'.repeat(40),
    p=>p.aiEvidence.base='c'.repeat(40),
    p=>p.aiEvidence.testedMerge='d'.repeat(40),
    p=>p.aiEvidence.appId=404,
    p=>p.candidate.authorId=502,
    p=>p.candidate.authoringAppIds=[402],
    p=>p.aiEvidence.events.push({...decision,id:100,state:'DISMISSED',submitted_at:'2026-12-16T06:10:00Z'}),
  ];
  for(const apply of cases){const p=aiFixture();apply(p);assert.equal(reviewHandoff(p,configured).state,'hold');}
});
test('a pinned current required check is separate from a formal approving review',()=>{
  const p=aiFixture(),policy={...ai,mode:'required-check',name:'AI Review Required'};
  p.aiEvidence={...id,source:'github-required-check-run',mode:'required-check',appId:402,actorId:502,
    check:{id:111,head_sha:head,app:{id:402},name:policy.name,status:'completed',conclusion:'success'}};
  const r=reviewHandoff(p,{...pins,ai:policy});assert.equal(r.state,'handoff-only');
  assert.equal(r.reviewEvidence,'required-check');
  p.aiEvidence.check.app.id=403;
  assert.equal(reviewHandoff(p,{...pins,ai:policy}).state,'hold');
});
test('an AI receipt never clears product failures, unresolved changes or owner release hold',()=>{
  for(const other of ['test_failed','artifact_unverified','independent_changes_requested']){
    const p=aiFixture();p.autoNext.report.blockers.push({reason:other});
    assert.equal(reviewHandoff(p,configured).state,'hold');
  }
  const p=aiFixture();p.shipper.report.evidence.ownerShipInstruction=false;
  assert.equal(reviewHandoff(p,configured).state,'hold');
  const q=aiFixture();q.shipper.report.blockers.push('release-hold-active-or-unknown');
  assert.equal(reviewHandoff(q,configured).state,'hold');
});
test('future PR requires explicit same-repo main pin and #720 historical merge stays ineligible',()=>{
  const p=aiFixture();for(const row of Object.values(p))row.number=846;
  p.shipper.report.number=846;
  assert.equal(reviewHandoff(p,configured).state,'hold');
  assert.equal(reviewHandoff(p,{...configured,number:846}).state,'handoff-only');
  p.candidate.target='draft-base';
  assert.equal(reviewHandoff(p,{...configured,number:846}).state,'hold');
  const q=aiFixture();q.candidate.merged=true;
  assert.equal(reviewHandoff(q,configured).state,'hold');
});
