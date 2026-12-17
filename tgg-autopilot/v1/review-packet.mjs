import { superviseAndDirect } from './supervise-and-direct.mjs';
import { CONTROL_REPO } from './policy.mjs';

const official='https://github.com/'+CONTROL_REPO;
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const id=v=>Number.isSafeInteger(v)&&v>0;
const when=v=>typeof v==='string'?Date.parse(v):NaN;
const label=v=>typeof v==='string'&&/^[\w .:()/-]{1,100}$/u.test(v)?v:'required check';

function checkLinks(configured, checked, head){
  if (!Array.isArray(configured)||!Array.isArray(checked)||configured.length>100||checked.length>200) return [];
  return configured.map(gate=>{
    if(!gate?.name||!gate.appId) return {name:'required check',state:'unverified',url:null};
    const matches=checked.filter(c=>c?.head===head&&c.name===gate.name&&c.appId===gate.appId);
    const latest=matches.every(c=>Number.isFinite(when(c.updatedAt))) ?
      matches.sort((a,b)=>when(b.updatedAt)-when(a.updatedAt)) : [];
    const c=latest[0];
    if(!c||latest[1]&&when(latest[1].updatedAt)===when(c.updatedAt)) return {name:label(gate.name),state:'unverified',url:null};
    const state=c.status!=='completed'?'pending':c.conclusion==='success'?'passed':'not_passed';
    return {name:label(gate.name),state,url:id(c.runId)?official+'/actions/runs/'+c.runId:null};
  });
}

export function buildReviewPacket(input={}){
  const {star,superstar}=superviseAndDirect(input);
  const packets=star.evidence.map(p=>{
    const task=input.queue.find(q=>q.number===p.number);
    const rows=input.snapshots.filter(s=>s?.pr?.repo===CONTROL_REPO&&s.pr.number===p.number);
    const s=rows.length===1&&rows[0].pr.head===p.head?rows[0]:null;
    const prUrl=official+'/pull/'+p.number;
    const approvalOnly=p.decision==='held'&&p.reasons.length===1&&p.reasons[0]==='independent_exact_head_review_missing';
    const state=s&&!s.pr.isDraft&&approvalOnly?'needs_independent_review':
      p.decision==='handoff_ready'?'approval_recorded_hold':
      s?.pr.isDraft&&['review_ready'].includes(p.decision)?'draft_not_ready':'held';
    // No PR descriptions, reviewers, logs, arbitrary URLs or raw artifact names.
    return {
      number:p.number, head:sha(p.head)?p.head:null, state, reasons:p.reasons,
      changesUrl:prUrl+'/files', reviewUrl:prUrl, checks:checkLinks(task.releasePolicy?.checks,s?.checks,p.head),
    };
  });
  return {status:star.status, releaseHold:true, recommendation:superstar.recommendation,
    canSendReviewRequest:false, canApprove:false, canMerge:false, canPublish:false, packets};
}
