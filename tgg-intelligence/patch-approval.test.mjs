import test from 'node:test';
import assert from 'node:assert/strict';
import {issuePatchApproval,verifyPatchApproval,patchPlanDigest} from './patch-approval.mjs';

const secret='tgg-test-approval-secret-with-more-than-32-bytes';
const plan={
  repo:'tggm',
  branch:'tgg/patch/visual-intelligence-demo',
  base_sha:'a'.repeat(40),
  files:[
    {path:'src/a.mjs',status:'modified',base_hash:'b'.repeat(64),proposed_hash:'c'.repeat(64)},
    {path:'docs/notes.md',status:'added',base_hash:null,proposed_hash:'d'.repeat(64)}
  ]
};

test('approval is signed and scoped to exact repo, branch, base and patch',()=>{
  const issued=issuePatchApproval({plan,approver:'owner',secret,now:100000});
  const verified=verifyPatchApproval({token:issued.token,plan,secret,now:101000});
  assert.equal(verified.ok,true);
  assert.equal(verified.approved,true);
  assert.equal(verified.repo,'tggm');
  assert.equal(verified.branch,plan.branch);
  assert.equal(verified.base_sha,plan.base_sha);
  assert.equal(verified.approver,'owner');
  assert.equal(verified.patch_digest,patchPlanDigest(plan));
});

test('patch digest is stable when file order changes',()=>{
  const reordered={...plan,files:[...plan.files].reverse()};
  assert.equal(patchPlanDigest(plan),patchPlanDigest(reordered));
});

test('approval rejects modified content and target changes',()=>{
  const issued=issuePatchApproval({plan,approver:'owner',secret,now:100000});
  const changed={...plan,files:plan.files.map((file,index)=>index===0?{...file,proposed_hash:'e'.repeat(64)}:file)};
  assert.throws(()=>verifyPatchApproval({token:issued.token,plan:changed,secret,now:101000}),/approval_patch_mismatch/);
  assert.throws(()=>verifyPatchApproval({token:issued.token,plan:{...plan,branch:'tgg/patch/other'},secret,now:101000}),/approval_target_mismatch/);
});

test('approval rejects tampering, wrong secrets and expired tokens',()=>{
  const issued=issuePatchApproval({plan,approver:'owner',secret,now:100000,ttlMs:5000});
  assert.throws(()=>verifyPatchApproval({token:issued.token+'x',plan,secret,now:101000}),/invalid_approval_signature/);
  assert.throws(()=>verifyPatchApproval({token:issued.token,plan,secret:'wrong-secret-with-enough-bytes-to-pass-check',now:101000}),/invalid_approval_signature/);
  assert.throws(()=>verifyPatchApproval({token:issued.token,plan,secret,now:105000}),/approval_expired/);
});

test('approval requires explicit approver and bounded TTL',()=>{
  assert.throws(()=>issuePatchApproval({plan,secret}),/approval_actor_required/);
  assert.throws(()=>issuePatchApproval({plan,approver:'owner',decision:'deny',secret}),/patch_approval_not_granted/);
  assert.throws(()=>issuePatchApproval({plan,approver:'owner',secret,ttlMs:Number.MAX_SAFE_INTEGER}),/invalid_approval_ttl/);
  assert.throws(()=>issuePatchApproval({plan,approver:'owner',secret:'short'}),/approval_secret_too_short/);
});

test('protected branches and unsafe paths cannot receive approvals',()=>{
  assert.throws(()=>issuePatchApproval({plan:{...plan,branch:'main'},approver:'owner',secret}),/patch_branch_required/);
  assert.throws(()=>issuePatchApproval({plan:{...plan,files:[{path:'../secret',status:'modified',base_hash:'a'.repeat(64),proposed_hash:'b'.repeat(64)}]},approver:'owner',secret}),/path_traversal/);
});
