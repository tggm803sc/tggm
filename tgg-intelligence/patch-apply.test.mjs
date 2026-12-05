import test from 'node:test';
import assert from 'node:assert/strict';
import {issuePatchApproval} from './patch-approval.mjs';
import {applyApprovedPatch} from './patch-apply.mjs';

const secret='tgg-controlled-apply-test-secret-over-32-bytes';
const baseSha='a'.repeat(40);
const files=[{path:'src/demo.mjs',content:'export const demo = true;\n'}];
const previewFiles=[{path:'src/demo.mjs',status:'added',base_hash:null,proposed_hash:'b'.repeat(64)}];

function setup(overrides={}){
  const nonce='123e4567-e89b-42d3-a456-426614174000';
  const patchBranch='tgg/patch/'+nonce;
  const plan={repo:'tggm',branch:patchBranch,base_sha:baseSha,files:previewFiles};
  const issued=issuePatchApproval({plan,approver:'tgg-owner-auto-approval',secret,nonce});
  const calls=[];
  const adapters={
    preview:async input=>{calls.push('preview');return {ok:true,files:previewFiles,branch:input.branch};},
    checkpoint:async input=>{calls.push('checkpoint');return {ok:true,data:{id:'checkpoint-1',input}};},
    recordApproval:async input=>{calls.push('record');assert.equal(input.plan.branch,patchBranch);return {ok:true,data:{id:'ledger-1'}};},
    readBranchHead:async()=>{calls.push('read-head');return {ok:true,sha:baseSha};},
    createBranch:async input=>{calls.push('create-branch');assert.equal(input.from,baseSha);return {ok:true,sha:baseSha};},
    consumeApproval:async input=>{calls.push('consume');assert.equal(input.nonce,nonce);return {ok:true,data:{status:'consumed'}};},
    commit:async input=>{calls.push('commit');assert.equal(input.expectedHead,baseSha);assert.equal(input.branch,patchBranch);return {ok:true,data:{head:'c'.repeat(40)}};},
    createPull:async input=>{calls.push('pull');assert.equal(input.draft,true);return {ok:true,data:{number:7,head:input.head,base:input.base}};},
    ...overrides
  };
  return {nonce,patchBranch,plan,issued,calls,adapters};
}

test('approved patch checkpoints, rechecks, consumes once and commits only to dedicated draft PR branch',async()=>{
  const s=setup();
  const result=await applyApprovedPatch({
    repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,
    files,token:s.issued.token,secret,adapters:s.adapters
  });
  assert.equal(result.ok,true);
  assert.equal(result.apply_state,'committed-to-draft-pull-request');
  assert.equal(result.main_modified,false);
  assert.equal(result.deployed,false);
  assert.deepEqual(s.calls,['preview','checkpoint','record','read-head','create-branch','read-head','consume','commit','pull']);
});

test('stale source head stops before branch creation and approval consumption',async()=>{
  const s=setup({readBranchHead:async()=>({ok:true,sha:'d'.repeat(40)})});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.code,'stale_base');
  assert.ok(!s.calls.includes('create-branch'));
  assert.ok(!s.calls.includes('consume'));
  assert.ok(!s.calls.includes('commit'));
});

test('approval ledger failure stops before any Source branch write',async()=>{
  const s=setup({recordApproval:async()=>({ok:false,status:503,code:'ledger_offline'})});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.code,'ledger_offline');
  assert.ok(!s.calls.includes('create-branch'));
  assert.ok(!s.calls.includes('commit'));
});

test('base drift after branch creation leaves approval unconsumed and patch uncommitted',async()=>{
  let reads=0;
  const s=setup({readBranchHead:async()=>({ok:true,sha:++reads===1?baseSha:'e'.repeat(40)})});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.code,'stale_base');
  assert.equal(result.approval_consumed,false);
  assert.ok(s.calls.includes('create-branch'));
  assert.ok(!s.calls.includes('consume'));
  assert.ok(!s.calls.includes('commit'));
});

test('consumed approval and checkpoint are reported if compare-and-commit fails',async()=>{
  const s=setup({commit:async()=>({ok:false,status:409,code:'stale_base'})});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.code,'stale_base');
  assert.equal(result.approval_consumed,true);
  assert.equal(result.patch_branch,s.patchBranch);
  assert.ok(s.calls.includes('consume'));
  assert.ok(!s.calls.includes('pull'));
});

test('rejects approval for another patch branch before creating checkpoint',async()=>{
  const s=setup();
  await assert.rejects(()=>applyApprovedPatch({
    repo:'tggm',baseBranch:'main',baseSha,patchBranch:'tgg/patch/not-the-nonce',
    files,token:s.issued.token,secret,adapters:s.adapters
  }),/approval_target_mismatch|approval_patch_branch_nonce_mismatch/);
  assert.ok(!s.calls.includes('checkpoint'));
});


test('checkpoint failure stops before approval recording or source writes',async()=>{
  const s=setup({checkpoint:async()=>({ok:false,status:503,code:'checkpoint_unavailable'})});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.code,'checkpoint_unavailable');
  assert.deepEqual(s.calls,['preview']);
  assert.ok(!s.calls.includes('record'));
  assert.ok(!s.calls.includes('create-branch'));
  assert.ok(!s.calls.includes('commit'));
});

test('patch branch creation failure leaves approval unconsumed and protected base untouched',async()=>{
  const s=setup({createBranch:async()=>({ok:false,status:409,code:'branch_create_conflict'})});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.code,'branch_create_conflict');
  assert.ok(!s.calls.includes('consume'));
  assert.ok(!s.calls.includes('commit'));
  assert.ok(!s.calls.includes('pull'));
});

test('draft pull request creation failure preserves committed patch branch as recovery evidence',async()=>{
  const s=setup({createPull:async()=>{s.calls.push('pull');return {ok:false,status:503,code:'pull_service_unavailable'};}});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.ok,false);
  assert.equal(result.code,'pull_service_unavailable');
  assert.equal(result.approval_consumed,true);
  assert.equal(result.patch_branch,s.patchBranch);
  assert.equal(result.commit.head,'c'.repeat(40));
  assert.ok(s.calls.includes('commit'));
  assert.ok(s.calls.includes('pull'));
  assert.ok(!s.calls.includes('deploy'));
});

test('source head read outage fails closed before branch creation',async()=>{
  const s=setup({readBranchHead:async()=>({ok:false,status:503,code:'source_unavailable'})});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.code,'source_unavailable');
  assert.ok(!s.calls.includes('create-branch'));
  assert.ok(!s.calls.includes('consume'));
  assert.ok(!s.calls.includes('commit'));
});

test('checkpoint failure stops before approval recording or source writes',async()=>{
  const s=setup({checkpoint:async()=>({ok:false,status:503,code:'checkpoint_unavailable'})});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.code,'checkpoint_unavailable');
  assert.deepEqual(s.calls,['preview']);
  assert.ok(!s.calls.includes('record'));
  assert.ok(!s.calls.includes('create-branch'));
  assert.ok(!s.calls.includes('commit'));
});

test('patch branch creation failure leaves approval unconsumed and protected base untouched',async()=>{
  const s=setup({createBranch:async()=>({ok:false,status:409,code:'branch_create_conflict'})});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.code,'branch_create_conflict');
  assert.ok(!s.calls.includes('consume'));
  assert.ok(!s.calls.includes('commit'));
  assert.ok(!s.calls.includes('pull'));
});

test('draft pull request creation failure preserves committed patch branch as recovery evidence',async()=>{
  const s=setup({createPull:async()=>{s.calls.push('pull');return {ok:false,status:503,code:'pull_service_unavailable'};}});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.ok,false);
  assert.equal(result.code,'pull_service_unavailable');
  assert.equal(result.approval_consumed,true);
  assert.equal(result.patch_branch,s.patchBranch);
  assert.equal(result.commit.head,'c'.repeat(40));
  assert.ok(s.calls.includes('commit'));
  assert.ok(s.calls.includes('pull'));
  assert.ok(!s.calls.includes('deploy'));
});

test('source head read outage fails closed before branch creation',async()=>{
  const s=setup({readBranchHead:async()=>({ok:false,status:503,code:'source_unavailable'})});
  const result=await applyApprovedPatch({repo:'tggm',baseBranch:'main',baseSha,patchBranch:s.patchBranch,files,token:s.issued.token,secret,adapters:s.adapters});
  assert.equal(result.code,'source_unavailable');
  assert.ok(!s.calls.includes('create-branch'));
  assert.ok(!s.calls.includes('consume'));
  assert.ok(!s.calls.includes('commit'));
});
