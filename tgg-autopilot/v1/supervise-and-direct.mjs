import { createHash } from 'node:crypto';
import { planReleaseWork } from './release-readiness-worker.mjs';

const reviewReasons=new Set(['independent_exact_head_review_missing','independent_changes_requested','still_draft']);
const actionReasons=new Set(['setup_failed','artifact_quota','test_failed','check_not_successful','retry_budget_used','head_changed','base_or_state_changed','dependency_not_merged','artifact_unverified']);
const canNever={canApprove:false,canMerge:false,canPublish:false,canInstall:false,canStartPhoneTest:false,canChangeNetwork:false};
const fingerprint=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const observed=(p)=>({
  number:p.number,head:p.head,decision:p.decision,reasons:[...p.reasons].sort(),
  ...Array.isArray(p.dependencyNumbers)?{dependencyNumbers:[...p.dependencyNumbers].sort((a,b)=>a-b)}:{},
});

export function superviseAndDirect(snapshot, { previousFingerprint } = {}) {
  const worker=planReleaseWork(snapshot);
  const evidence=worker.plans.map(observed);
  // The ledger keys off exact build identity and decision, not task titles,
  // timestamps, raw logs, reviewer names, or a change in list order.
  const digest=fingerprint([worker.status,[...evidence].sort((a,b)=>a.number-b.number)]);
  const changed=digest!==previousFingerprint;
  const significant=evidence.some(p=>p.decision!=='held'||p.reasons.some(r=>actionReasons.has(r)));
  const star={
    role:'Star', status:worker.status==='read_only'?'observed':'invalid_snapshot',
    evidence, fingerprint:digest, changed,
    report:typeof previousFingerprint==='string'&&changed&&significant?'review_changed_evidence':'quiet',
  };
  const retry=worker.plans.find(p=>p.decision==='retry_candidate');
  const triage=worker.plans.find(p=>p.decision==='held'&&p.reasons.some(r=>['test_failed','check_not_successful','artifact_quota','retry_budget_used','head_changed','base_or_state_changed'].includes(r)));
  const review=worker.plans.find(p=>p.decision==='review_ready'||p.decision==='handoff_ready'||
    p.decision==='held'&&p.reasons.length>0&&p.reasons.every(r=>reviewReasons.has(r)));
  const choice=retry?['check_one_retry_eligibility',retry]:triage?['inspect_draft_blocker',triage]:review?['prepare_independent_review',review]:['wait',null];
  return {
    star,
    superstar:{role:'Superstar', recommendation:choice[0],
      number:choice[1]?.number??null,head:choice[1]?.head??null,
      releaseHold:true, mode:'recommend_only', ...canNever},
  };
}
