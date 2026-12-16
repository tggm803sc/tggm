import test from 'node:test';
import assert from 'node:assert/strict';
import {filterDraftEvidence as run} from './draft-evidence-filter.mjs';
const head='a'.repeat(40), older='b'.repeat(40), updatedAt='2026-01-01T00:00:00Z';
const check={head,updatedAt,name:'CI',appId:123,status:'completed',conclusion:'success'};
const review={head,updatedAt,login:'Reviewer',type:'User',state:'APPROVED'};
const sample={expectedHead:head,pr:{head,author:'writer',contributors:['contributor']},policy:{checks:[{name:'CI',appId:123}],artifacts:['receipt'],eligibleHumans:['reviewer','writer','contributor']},checks:[check],artifacts:[{head,name:'receipt',verified:true,expired:false}],reviews:[review]};
const reasons=extra=>run({...sample,...extra}).blockers.map(x=>x.reason);
test('current complete evidence remains read-only and is not an approval',()=>assert.deepEqual(run(sample),{status:'evidence_complete',head,blockers:[],readOnly:true}));
test('reports missing runs, setup, quota, test failures separately',()=>{
  assert.deepEqual(reasons({checks:[{...check,head:older}]}),['missing_run']);
  for(const [kind,reason] of [['runner_setup','setup_failed'],['artifact_storage_quota','artifact_quota'],['test_failure','test_failed']]){
    assert.deepEqual(reasons({checks:[{...check,conclusion:'failure',verifiedFailureKind:kind}]}),[reason]);
  }
});
test('rejects wrong head/provider; newer failures override green',()=>{
  assert.deepEqual(reasons({expectedHead:older}),['head_unverified']);
  assert.deepEqual(reasons({checks:[{...check,appId:999}]}),['missing_run']);
  assert.deepEqual(reasons({checks:[check,{...check,conclusion:'failure',updatedAt:'2026-01-02T00:00:00Z'}]}),['check_not_successful']);
});
test('rejects stale, bot, contributor, and withdrawn human decisions; requires artifacts',()=>{
  for(const bad of [{...review,head:older},{...review,type:'Bot'},{...review,login:'contributor'}]){
    assert.deepEqual(reasons({reviews:[bad]}),['independent_exact_head_review_missing']);
  }
  assert.deepEqual(reasons({reviews:[review,{...review,state:'DISMISSED',updatedAt:'2026-01-02T00:00:00Z'}],artifacts:[]}),['artifact_unverified','independent_exact_head_review_missing']);
});
test('one eligible approval does not erase another eligible change request',()=>{
  assert.deepEqual(reasons({policy:{...sample.policy,eligibleHumans:['reviewer','second']},
    reviews:[review,{...review,login:'second',state:'CHANGES_REQUESTED'}]}),['independent_changes_requested']);
});

import './draft-evidence-filter-review-bridge.test.mjs';
