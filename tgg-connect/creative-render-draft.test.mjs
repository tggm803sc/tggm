import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createCreativeDraft,validateCreativeClaim,matchCreativeReceipt} from './creative-render-draft.mjs';
import {initCoreStore,registerAdapter,createTask,approveTask,claimTask} from './core-store.mjs';
const input={project_id:'fixture-chester',build_sha:'a'.repeat(40),engine:'blender',scene:'living_room',
  reference:{sha256:'b'.repeat(64),width:640,height:480,format:'png',rights:'original'}};
test('stable content identity, independent task IDs, original local board, fixed path and human gate',()=>{
  const a=createCreativeDraft(input),b=createCreativeDraft(input);
  assert.equal(a.proposal_sha256,b.proposal_sha256);assert.notEqual(a.task.task_id,b.task.task_id);
  assert.match(a.board.sha256,/^[a-f0-9]{64}$/);assert.equal(a.task.approval.required,true);
  assert.equal(a.task.inputs.proposal.reference.relative_path,'references/'+input.reference.sha256+'.png');
  assert.deepEqual(a.task.credential_refs,[]);
});
test('reject unknown operations, unsafe paths, arbitrary shell payloads, oversized and insecure metadata',()=>{
  for(const change of [{engine:'shell'},{engine:'constructor'},{scene:'__proto__'},{project_id:'../game'},
    {build_sha:'main'},{command:'anything'}, {reference:{...input.reference,path:'../save.dat'}},
    {reference:{...input.reference,width:9000}},{reference:{...input.reference,rights:'unknown'}},
    {reference:{...input.reference,format:'exe'}},{reference:{...input.reference,sha256:'../../a'}}])
    assert.throws(()=>createCreativeDraft({...input,...change}));
});
test('real Connect queue blocks claim before approval; verifies scoped identity and exact receipt',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'creative-contract-'));
  try {
    await initCoreStore(root);
    const d=createCreativeDraft(input);
    // This registration exists only in the isolated synthetic test fixture.
    await registerAdapter({schema:'tgg.connect.adapter.v1',adapter_id:d.task.target_adapter,
      display_name:'Fixture preview worker',version:'1.0.0',runtime:'fixture',
      capabilities:['blender.render.preview','unreal.render.preview'],auth_modes:[],scopes:[],limits:{}});
    const blocked=await createTask(d.task);
    assert.equal(blocked.status,'blocked');assert.equal(blocked.approval.approved,false);
    await assert.rejects(claimTask(blocked.task_id,d.task.target_adapter),/not_claimable/);
    await approveTask(blocked.task_id,'fixture-human');
    await assert.rejects(claimTask(blocked.task_id,'wrong-adapter'),/scope/);
    const claimed=await claimTask(blocked.task_id,d.task.target_adapter);
    assert.equal(validateCreativeClaim(claimed,claimed.claim_id),d.proposal_sha256);
    const receipt={schema:'tgg.creative.render.receipt.v1',task_id:claimed.task_id,claim_id:claimed.claim_id,
      proposal_sha256:d.proposal_sha256,build_sha:input.build_sha,engine:input.engine,
      output_relative_path:d.task.inputs.output_relative_path,output_sha256:'c'.repeat(64),status:'rendered'};
    assert.deepEqual(matchCreativeReceipt(claimed,claimed.claim_id,receipt),
      {metadata_matches:true,bytes_verified:false,visual_verified:false,play_tested:false});
    for(const change of [{build_sha:'d'.repeat(40)},{claim_id:'wrong'},{output_relative_path:'../save'},
      {proposal_sha256:'e'.repeat(64)},{status:'success'},{output_sha256:'bad'}])
      assert.throws(()=>matchCreativeReceipt(claimed,claimed.claim_id,{...receipt,...change}));
    for(const change of [{status:'queued'},{approval:{...claimed.approval,approved:false}},
      {lease_expires_at:'2000-01-01'},{credential_refs:['secret://fixture']},
      {inputs:{...claimed.inputs,command:'anything'}},{inputs:{...claimed.inputs,output_relative_path:'../save'}}])
      assert.throws(()=>validateCreativeClaim({...claimed,...change},claimed.claim_id));
  } finally {await rm(root,{recursive:true,force:true});}
});
test('Unreal has an explicit separate operation and bounded one-frame preview',()=>{
  const d=createCreativeDraft({...input,engine:'unreal',scene:'streetscape'});
  assert.equal(d.task.operation,'unreal.render.preview');assert.equal(d.proposal.render.frames,1);
});
