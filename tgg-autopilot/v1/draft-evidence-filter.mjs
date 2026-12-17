// Pure evidence filter. Inputs must come from the trusted GitHub read adapter
// and owner-supplied policy, not from PR text or worker receipts.
import {validateAdvisoriesForHead} from './draft-tool-advisories.mjs';
const sha=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const actor=value=>typeof value==='string'?value.toLowerCase():'';
const time=value=>typeof value==='string'?Date.parse(value):NaN;
const issues=(reason,gate)=>({reason,gate});
function latest(rows){
  if(!rows.length||rows.some(row=>!Number.isFinite(time(row.updatedAt))))return null;
  const sorted=[...rows].sort((a,b)=>time(b.updatedAt)-time(a.updatedAt));
  return sorted.length>1&&time(sorted[0].updatedAt)===time(sorted[1].updatedAt)?null:sorted[0];
}
const causes=new Map([
  ['runner_setup','setup_failed'],['artifact_storage_quota','artifact_quota'],
  ['test_failure','test_failed'],
]);
export function filterDraftEvidence({expectedHead,pr,policy={},checks=[],artifacts=[],reviews=[],advisories=null}={}){
  const blockers=[];
  const finish=()=>{
    const result={status:blockers.length?'held':'evidence_complete',head:sha(expectedHead)?expectedHead:null,blockers,readOnly:true};
    if(advisories!==null)result.advisories=validateAdvisoriesForHead(advisories,expectedHead);
    return result;
  };
  if(!sha(expectedHead)||pr?.head!==expectedHead){blockers.push(issues('head_unverified','identity'));return finish();}
  if(!actor(pr.author)||!Array.isArray(pr.contributors)||!Array.isArray(policy.checks)||!policy.checks.length||
    !Array.isArray(policy.artifacts)||!policy.artifacts.length||!Array.isArray(policy.eligibleHumans)||
    !Array.isArray(checks)||!Array.isArray(artifacts)||!Array.isArray(reviews)){
    blockers.push(issues('trusted_policy_missing','policy'));return finish();
  }
  for(const required of policy.checks){
    if(!required?.name||!required.appId){blockers.push(issues('trusted_policy_missing','check'));continue;}
    const candidates=checks.filter(x=>x?.head===expectedHead&&x.name===required.name&&x.appId===required.appId);
    const evidence=latest(candidates);
    if(!evidence){blockers.push(issues(candidates.length?'ambiguous_run':'missing_run',required.name));continue;}
    if(evidence.status!=='completed'){blockers.push(issues('run_pending',required.name));continue;}
    if(evidence.conclusion!=='success')blockers.push(issues(causes.get(evidence.verifiedFailureKind)||'check_not_successful',required.name));
  }
  for(const name of policy.artifacts){
    const matches=artifacts.filter(x=>x?.head===expectedHead&&x.name===name&&x.verified===true&&x.expired===false);
    if(typeof name!=='string'||!name||matches.length!==1)blockers.push(issues('artifact_unverified',typeof name==='string'?name:'artifact'));
  }
  const excluded=new Set([actor(pr.author),...(Array.isArray(pr.contributors)?pr.contributors.map(actor):[])]);
  const allowed=new Set(policy.eligibleHumans.map(actor).filter(Boolean));
  const decisionStates=new Set(['APPROVED','CHANGES_REQUESTED','DISMISSED']);
  let changesRequested=false;
  const decisions=[...allowed].map(name=>{
    if(!name||excluded.has(name))return false;
    const decision=latest(reviews.filter(x=>x?.type==='User'&&actor(x.login)===name&&decisionStates.has(x.state)));
    if(decision?.head===expectedHead&&decision.state==='CHANGES_REQUESTED')changesRequested=true;
    return decision?.head===expectedHead&&decision.state==='APPROVED';
  });
  if(changesRequested)blockers.push(issues('independent_changes_requested','human_review'));
  if(!decisions.includes(true))blockers.push(issues('independent_exact_head_review_missing','human_review'));
  return finish();
}
