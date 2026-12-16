import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewHandoff} from './draft-evidence-filter-review-bridge.mjs';

const head='2a4b0c7cfcb257f8a8695d99147adc6f859efea6',base='99f889ef8bc4efad054c135c2e055f2579e131e0';
const testedMerge='a'.repeat(40),pins={head,base,testedMerge};
const id={repository:'tggm803sc/tggm',number:720,target:'main',...pins};
function fixture(){
  return {candidate:{...id,currentMain:base,open:true},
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
