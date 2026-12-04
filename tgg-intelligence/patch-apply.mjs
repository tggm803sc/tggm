import {verifyPatchApproval} from './patch-approval.mjs';

function resultFailure(result, fallback){
  if(result?.ok===false)return result;
  if(!result)return {ok:false,status:502,code:fallback};
  return result;
}

/*
 * Applies an approved preview only to a fresh tgg/patch/<nonce> branch.
 * All I/O is injected so ordering and fail-closed behavior are testable.
 * The protected/base branch is never written or merged by this workflow.
 */
export async function applyApprovedPatch({
  repo,baseBranch='main',baseSha,patchBranch,files,token,secret,adapters
}={}){
  if(!adapters||typeof adapters!=='object')throw new Error('patch_apply_adapters_required');
  for(const name of ['preview','checkpoint','recordApproval','readBranchHead','createBranch','consumeApproval','commit','createPull']){
    if(typeof adapters[name]!=='function')throw new Error('patch_apply_adapter_missing_'+name);
  }
  const preview=await adapters.preview({repo,baseSha,branch:baseBranch,files});
  if(!preview?.ok)return resultFailure(preview,'patch_preview_failed');
  const plan={
    repo,
    branch:patchBranch,
    base_sha:String(baseSha).toLowerCase(),
    files:preview.files.map(({path,status,base_hash,proposed_hash})=>({path,status,base_hash,proposed_hash}))
  };
  const approval=verifyPatchApproval({token,plan,secret});
  if(patchBranch!=='tgg/patch/'+approval.nonce)throw new Error('approval_patch_branch_nonce_mismatch');

  const checkpoint=await adapters.checkpoint({
    repo,branch:baseBranch,sha:baseSha,patch_branch:patchBranch,
    approval_nonce:approval.nonce,patch_digest:approval.patch_digest,
    files:plan.files
  });
  if(!checkpoint?.ok)return resultFailure(checkpoint,'pre_apply_checkpoint_failed');

  const recorded=await adapters.recordApproval({token,plan});
  if(!recorded?.ok)return resultFailure(recorded,'approval_ledger_write_failed');

  const firstHead=await adapters.readBranchHead({repo,branch:baseBranch});
  if(!firstHead?.ok)return resultFailure(firstHead,'source_head_read_failed');
  if(String(firstHead.sha||'').toLowerCase()!==String(baseSha).toLowerCase()){
    return {ok:false,status:409,code:'stale_base',expected_base:baseSha,current_head:firstHead.sha||null,checkpoint:checkpoint.data||checkpoint};
  }

  const created=await adapters.createBranch({repo,branch:patchBranch,from:baseSha});
  if(!created?.ok)return resultFailure(created,'patch_branch_create_failed');
  if(String(created.sha||'').toLowerCase()!==String(baseSha).toLowerCase()){
    const cleanup=typeof adapters.cleanupBranch==='function'?await adapters.cleanupBranch({repo,branch:patchBranch,expectedHead:created.sha,baseSha,base:baseBranch}):null;
    return {ok:false,status:409,code:'patch_branch_base_mismatch',expected_base:baseSha,actual_head:created.sha||null,patch_branch:patchBranch,cleanup};
  }

  const finalHead=await adapters.readBranchHead({repo,branch:baseBranch});
  if(!finalHead?.ok)return resultFailure(finalHead,'source_head_recheck_failed');
  if(String(finalHead.sha||'').toLowerCase()!==String(baseSha).toLowerCase()){
    const cleanup=typeof adapters.cleanupBranch==='function'?await adapters.cleanupBranch({repo,branch:patchBranch,expectedHead:baseSha,baseSha,base:baseBranch}):null;
    return {ok:false,status:409,code:'stale_base',expected_base:baseSha,current_head:finalHead.sha||null,patch_branch:patchBranch,approval_consumed:false,cleanup};
  }

  const consumed=await adapters.consumeApproval({
    nonce:approval.nonce,repo,branch:patchBranch,base_sha:baseSha,
    patch_digest:approval.patch_digest,transaction_id:'tgg-patch-'+approval.nonce
  });
  if(!consumed?.ok){
    const cleanup=typeof adapters.cleanupBranch==='function'?await adapters.cleanupBranch({repo,branch:patchBranch,expectedHead:baseSha,baseSha,base:baseBranch}):null;
    return {...resultFailure(consumed,'approval_consumption_failed'),cleanup};
  }

  const committed=await adapters.commit({
    repo,branch:patchBranch,expectedHead:baseSha,
    message:'TGG Visual Intelligence patch '+approval.nonce,
    files
  });
  if(!committed?.ok){
    const cleanup=typeof adapters.cleanupBranch==='function'?await adapters.cleanupBranch({repo,branch:patchBranch,expectedHead:baseSha,baseSha,base:baseBranch}):null;
    return {ok:false,status:committed?.status||502,code:committed?.code||'patch_commit_failed',approval_consumed:true,checkpoint:checkpoint.data||checkpoint,patch_branch:patchBranch,commit:committed,cleanup};
  }

  const pull=await adapters.createPull({
    repo,head:patchBranch,base:baseBranch,
    title:'TGG patch: '+approval.nonce,
    body:'Automated, approval-bound patch. Base SHA: '+baseSha+'\nPatch digest: '+approval.patch_digest+'\nPre-apply checkpoint: '+(checkpoint.data?.snapshot?.id||checkpoint.data?.id||'recorded')+'\n\nReview and run required checks before merging.',
    draft:true
  });
  if(!pull?.ok){
    return {ok:false,status:pull?.status||502,code:pull?.code||'patch_pull_request_failed',approval_consumed:true,patch_branch:patchBranch,commit:committed.data||committed,pull};
  }

  return {
    ok:true,
    mode:'branch-only-patch-apply',
    apply_state:'committed-to-draft-pull-request',
    repo,base_branch:baseBranch,base_sha:baseSha,patch_branch:patchBranch,
    approval:{nonce:approval.nonce,approver:approval.approver,patch_digest:approval.patch_digest,consumed:true},
    checkpoint:checkpoint.data||checkpoint,
    commit:committed.data||committed,
    pull_request:pull.data||pull,
    main_modified:false,
    deployed:false
  };
}
