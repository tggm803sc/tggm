/*
 * Roll back an unmerged generated patch by closing its draft pull request and
 * deleting only the exact, still-unmerged tgg/patch branch. Never revert or
 * modify the base branch. All side effects are injected for deterministic tests.
 */
export async function rollbackApprovedPatch({
  repo,baseBranch='main',patchBranch,baseSha,expectedHead,pullNumber,adapters
}={}){
  if(!adapters||typeof adapters!=='object')throw new Error('patch_rollback_adapters_required');
  for(const name of ['getPull','readBranchHead','closePull','deleteBranch']){
    if(typeof adapters[name]!=='function')throw new Error('patch_rollback_adapter_missing_'+name);
  }
  if(!/^tgg\/patch\/[A-Za-z0-9._-]{1,80}$/.test(String(patchBranch||'')))throw new Error('patch_branch_required');
  if(!/^[a-f0-9]{40}$/i.test(String(baseSha||''))||!/^[a-f0-9]{40}$/i.test(String(expectedHead||'')))throw new Error('invalid_rollback_sha');

  const branch=await adapters.readBranchHead({repo,branch:patchBranch});
  if(!branch?.ok)return branch||{ok:false,status:502,code:'patch_branch_read_failed'};
  if(String(branch.sha||'').toLowerCase()!==String(expectedHead).toLowerCase()){
    return {ok:false,status:409,code:'patch_branch_head_changed',expected_head:expectedHead,current_head:branch.sha||null};
  }

  let pull=null;
  if(pullNumber!==null&&pullNumber!==undefined){
    const found=await adapters.getPull({repo,pullNumber});
    if(!found?.ok)return found||{ok:false,status:502,code:'pull_request_read_failed'};
    pull=found.data?.pull||found.pull||found.data||found;
    if(pull.merged===true||pull.state==='merged')return {ok:false,status:409,code:'patch_already_merged'};
    if(pull.head!==patchBranch||pull.base!==baseBranch)return {ok:false,status:409,code:'pull_request_target_mismatch'};
    if(pull.state==='open'){
      const closed=await adapters.closePull({repo,pullNumber});
      if(!closed?.ok)return closed||{ok:false,status:502,code:'pull_request_close_failed'};
    }else if(pull.state!=='closed'){
      return {ok:false,status:409,code:'pull_request_not_rollbackable'};
    }
  }

  const deleted=await adapters.deleteBranch({repo,branch:patchBranch,expectedHead,baseSha,base:baseBranch});
  if(!deleted?.ok)return deleted||{ok:false,status:502,code:'patch_branch_delete_failed'};

  let audit=null;
  if(typeof adapters.recordEvent==='function'){
    audit=await adapters.recordEvent({
      repo,branch:patchBranch,base_sha:baseSha,expected_head:expectedHead,
      pull_number:pullNumber??null,reason:'approved-patch-rollback'
    });
  }
  return {
    ok:true,
    mode:'unmerged-patch-rollback',
    rolled_back:true,
    repo,base_branch:baseBranch,base_sha:baseSha,patch_branch:patchBranch,
    pull_request_closed:pull?.state==='open'||pull?.state==='closed',
    branch_deleted:true,
    main_modified:false,
    deployed:false,
    audit_recorded:audit?.ok===true,
    audit
  };
}
