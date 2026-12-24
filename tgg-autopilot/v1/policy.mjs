/**
 * TGG AUTOPILOT V1 -- pure control-plane guards.
 * Contract-aligned with Auto Next #533, Native Agents #592,
 * Review Suite #595 and ONE TGG OS Integration Hub #599.
 * NO GitHub mutations or command execution in this module.
 */
export const CONTROL_REPO='tggm803sc/tggm';
export const MAX_REPAIR_ATTEMPTS=2;
export const ALLOWED_OPERATIONS=Object.freeze([
  'watch','diagnose','propose-repair','verify','report',
]);
export const OWNER_GATES=Object.freeze([
  'merge','deploy','publish','release','spend','studio-start',
  'safe-recovery-exit','live-save-write','approval-grant',
  'workflow-permission-expand','secret-provision',
]);
const SHA=/^[a-f0-9]{40}$/i;
const UNSAFE_BRANCH=/^(?:main|master|star\/|freebuff\/|dot\/|release\/|prod\/)/i;
const AUTOPILOT_BRANCH=/^codex\/tgg-autopilot-[a-z0-9][a-z0-9-]{0,70}$/;
const IMMUTABLE_GATES=Object.freeze({
  'chester-grass': Object.freeze({frames:240,requiredDrawSavings:215,requireVisualDiff:true,
    sameSession:true,freezeTraffic:true,matchedCamera:true}),
});
export function assertSha(value) {
  if(typeof value!=='string'||!SHA.test(value))throw Error('exact_sha_required');
  return value.toLowerCase();
}
export function validateWorkOwnership({repo=CONTROL_REPO,targetBranch,writerBranch,headSha,operation}) {
  if(repo!==CONTROL_REPO)throw Error('repository_not_allowlisted');
  assertSha(headSha);
  if(!ALLOWED_OPERATIONS.includes(operation)||OWNER_GATES.includes(operation))throw Error('operation_forbidden');
  if(typeof targetBranch!=='string'||!targetBranch||targetBranch.length>180)throw Error('invalid_target_branch');
  if(typeof writerBranch!=='string'||!AUTOPILOT_BRANCH.test(writerBranch)||UNSAFE_BRANCH.test(writerBranch))
    throw Error('writer_branch_not_owned');
  if(targetBranch===writerBranch&&UNSAFE_BRANCH.test(targetBranch))throw Error('protected_branch');
  // Watching foreign-owned branches is allowed; writing to them is never allowed.
  return Object.freeze({repo,targetBranch,writerBranch,headSha:headSha.toLowerCase(),operation,
    writesAllowed:false,ownerApprovalGranted:false});
}
export function validateReview({base,headSha,observedSha,runStatus,conclusion,reviewState}) {
  assertSha(headSha);assertSha(observedSha);
  if(headSha.toLowerCase()!==observedSha.toLowerCase())return {state:'blocked',reason:'stale_head'};
  if(base==='main' && reviewState==='autopilot-approved')return {state:'blocked',reason:'self_approval_forbidden'};
  if(runStatus!=='completed')return {state:'watch',reason:'ci_incomplete'};
  if(conclusion!=='success')return {state:'diagnose',reason:'ci_not_green'};
  return {state:'review',reason:'owner_approval_pending'};
}
export function immutableBenchmarkGate(name,requested={}) {
  const expected=IMMUTABLE_GATES[name];if(!expected)throw Error('unknown_benchmark');
  if(Object.keys(requested).some(k=>!Object.hasOwn(expected,k)))throw Error('benchmark_gate_mutation');
  for(const [key,value] of Object.entries(requested)){
    if(value!==expected[key])throw Error('benchmark_gate_mutation');
  }
  return expected;
}
export function issueRepair(state,{defect,headSha,branch,hasApproval=false}={}) {
  if(hasApproval)throw Error('self_approval_forbidden');
  if(!defect||typeof defect!=='string'||defect.length>160)throw Error('invalid_defect');
  assertSha(headSha);
  if(!AUTOPILOT_BRANCH.test(branch))throw Error('writer_branch_not_owned');
  const prior=state&&typeof state==='object'?state:{};
  if(prior.defect&&prior.defect!==defect)throw Error('defect_mismatch');
  if(prior.headSha&&prior.headSha!==headSha)throw Error('head_sha_changed');
  const attempts=Number.isInteger(prior.attempts)?prior.attempts:0;
  if(attempts<0||attempts>=MAX_REPAIR_ATTEMPTS)return Object.freeze({
    defect,headSha,branch,attempts:Math.max(attempts,MAX_REPAIR_ATTEMPTS),
    stage:'blocked',reason:'repair_attempt_limit',writeAllowed:false});
  return Object.freeze({defect,headSha,branch,attempts:attempts+1,
    stage:'proposed',reason:'bounded_repair_recipe_only',writeAllowed:false});
}
export function planNext(tasks) {
  if(!Array.isArray(tasks)||tasks.length>100)throw Error('invalid_queue');
  const ids=new Set();
  for(const task of tasks){
    if(!task||typeof task.id!=='string'||!task.id||ids.has(task.id))throw Error('duplicate_or_invalid_task');
    ids.add(task.id);
  }
  const done=new Set(tasks.filter(t=>t.state==='accepted').map(t=>t.id));
  return tasks.filter(t=>t.state==='queued'&&(t.dependsOn||[]).every(id=>done.has(id)))
    .sort((a,b)=>(b.priority||0)-(a.priority||0)||a.id.localeCompare(b.id));
}
