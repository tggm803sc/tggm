import test from 'node:test';
import assert from 'node:assert/strict';
import {rollbackApprovedPatch} from './patch-rollback.mjs';

const baseSha='a'.repeat(40);
const expectedHead='b'.repeat(40);
const pull={number:8,state:'open',merged:false,head:'tgg/patch/123e4567-e89b-42d3-a456-426614174000',base:'main'};

function setup(overrides={}){
  const calls=[];
  const adapters={
    getPull:async()=>{calls.push('get-pull');return {ok:true,data:{pull}};},
    readBranchHead:async()=>{calls.push('read-head');return {ok:true,sha:expectedHead};},
    closePull:async()=>{calls.push('close-pull');return {ok:true};},
    deleteBranch:async input=>{calls.push('delete-branch');assert.equal(input.expectedHead,expectedHead);assert.equal(input.baseSha,baseSha);return {ok:true};},
    recordEvent:async()=>{calls.push('record-event');return {ok:true};},
    ...overrides
  };
  return {calls,adapters};
}

test('rollback closes the unmerged PR, deletes only its exact patch branch and records evidence',async()=>{
  const s=setup();
  const result=await rollbackApprovedPatch({repo:'tggm',baseBranch:'main',patchBranch:pull.head,baseSha,expectedHead,pullNumber:8,adapters:s.adapters});
  assert.equal(result.ok,true);
  assert.equal(result.rolled_back,true);
  assert.equal(result.pull_request_closed,true);
  assert.equal(result.branch_deleted,true);
  assert.equal(result.main_modified,false);
  assert.equal(result.deployed,false);
  assert.equal(result.audit_recorded,true);
  assert.deepEqual(s.calls,['read-head','get-pull','close-pull','delete-branch','record-event']);
});

test('rollback refuses a changed branch head before closing the pull request',async()=>{
  const s=setup({readBranchHead:async()=>({ok:true,sha:'c'.repeat(40)})});
  const result=await rollbackApprovedPatch({repo:'tggm',baseBranch:'main',patchBranch:pull.head,baseSha,expectedHead,pullNumber:8,adapters:s.adapters});
  assert.equal(result.code,'patch_branch_head_changed');
  assert.ok(!s.calls.includes('close-pull'));
  assert.ok(!s.calls.includes('delete-branch'));
});

test('rollback refuses a merged pull request',async()=>{
  const s=setup({getPull:async()=>({ok:true,data:{pull:{...pull,state:'closed',merged:true}}})});
  const result=await rollbackApprovedPatch({repo:'tggm',baseBranch:'main',patchBranch:pull.head,baseSha,expectedHead,pullNumber:8,adapters:s.adapters});
  assert.equal(result.code,'patch_already_merged');
  assert.ok(!s.calls.includes('delete-branch'));
});

test('rollback refuses a pull request for another base or head',async()=>{
  const s=setup({getPull:async()=>({ok:true,data:{pull:{...pull,base:'release'}}})});
  const result=await rollbackApprovedPatch({repo:'tggm',baseBranch:'main',patchBranch:pull.head,baseSha,expectedHead,pullNumber:8,adapters:s.adapters});
  assert.equal(result.code,'pull_request_target_mismatch');
  assert.ok(!s.calls.includes('delete-branch'));
});

test('rollback rejects non-patch branches and invalid revisions',async()=>{
  const s=setup();
  await assert.rejects(()=>rollbackApprovedPatch({repo:'tggm',baseBranch:'main',patchBranch:'main',baseSha,expectedHead,pullNumber:8,adapters:s.adapters}),/patch_branch_required/);
  await assert.rejects(()=>rollbackApprovedPatch({repo:'tggm',baseBranch:'main',patchBranch:pull.head,baseSha:'bad',expectedHead,pullNumber:8,adapters:s.adapters}),/invalid_rollback_sha/);
});
