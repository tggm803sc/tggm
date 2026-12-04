import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const root=await fs.mkdtemp(path.join(os.tmpdir(),'tgg-projects-approval-'));
process.env.TGG_PROJECTS_ROOT=root;
const store=await import('./state-store.mjs');

const fixture=()=>({
  nonce:crypto.randomUUID(),
  repo:'tggm',
  branch:'tgg/patch/approval-ledger-test',
  base_sha:'a'.repeat(40),
  patch_digest:'b'.repeat(64),
  approver:'test-owner',
  issued_at:Date.now(),
  expires_at:Date.now()+60000
});

test('TGG Projects durably records an exact approval without storing its bearer token',async()=>{
  const input=fixture();
  const row=await store.createPatchApprovalRecord(input);
  assert.equal(row.status,'approved');
  assert.equal(row.nonce,input.nonce);
  assert.equal(row.patch_digest,input.patch_digest);
  assert.equal(row.consumed_at,null);
  const loaded=await store.getPatchApprovalRecord(input.nonce);
  assert.deepEqual(loaded,row);
  assert.equal('token' in loaded,false);
});

test('approval consumption is exact-target and one-time under concurrent requests',async()=>{
  const input=fixture();
  await store.createPatchApprovalRecord(input);
  await assert.rejects(()=>store.consumePatchApprovalRecord({...input,transaction_id:'wrong-target',base_sha:'c'.repeat(40)}),/approval_target_mismatch/);
  const outcomes=await Promise.allSettled([
    store.consumePatchApprovalRecord({...input,transaction_id:'apply-transaction-1'}),
    store.consumePatchApprovalRecord({...input,transaction_id:'apply-transaction-2'})
  ]);
  assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(outcomes.filter(x=>x.status==='rejected').length,1);
  const consumed=await store.getPatchApprovalRecord(input.nonce);
  assert.equal(consumed.status,'consumed');
  assert.ok(consumed.consumed_at);
  assert.match(consumed.transaction_id,/^apply-transaction-/);
  await assert.rejects(()=>store.consumePatchApprovalRecord({...input,transaction_id:'apply-transaction-3'}),/already_consumed/);
});

test('approval consumption rejects a different patch digest and expired records',async()=>{
  const changed=fixture();
  await store.createPatchApprovalRecord(changed);
  await assert.rejects(()=>store.consumePatchApprovalRecord({...changed,transaction_id:'apply-1',patch_digest:'d'.repeat(64)}),/approval_patch_mismatch/);
  const expired={...fixture(),issued_at:Date.now()-10000,expires_at:Date.now()-1};
  await store.createPatchApprovalRecord(expired);
  await assert.rejects(()=>store.consumePatchApprovalRecord({...expired,transaction_id:'apply-2'}),/approval_expired/);
});

test('approval ledger validates nonce, patch branch, digest and approval window',async()=>{
  const base=fixture();
  await assert.rejects(()=>store.createPatchApprovalRecord({...base,nonce:'not-a-uuid'}),/invalid_approval_nonce/);
  await assert.rejects(()=>store.createPatchApprovalRecord({...base,branch:'main'}),/patch_branch_required/);
  await assert.rejects(()=>store.createPatchApprovalRecord({...base,patch_digest:'bad'}),/invalid_patch_digest/);
  await assert.rejects(()=>store.createPatchApprovalRecord({...base,expires_at:base.issued_at+16*60*1000}),/invalid_approval_window/);
});

test('approval ledger list returns durable records without modifying them',async()=>{
  const input=fixture();
  await store.createPatchApprovalRecord(input);
  const rows=await store.listPatchApprovalRecords({limit:10});
  assert.ok(rows.some(row=>row.nonce===input.nonce));
});
