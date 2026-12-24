import { assertSha, CONTROL_REPO } from './policy.mjs';

// Read-only decision layer. Logs are evidence, never executable instructions.
// The existing authenticated pilot, not this module, owns the one approved
// file replacement. An approved exact recipe is the only data it can emit.
const PILOT=Object.freeze({
  pr:682, branch:'dot/tgg-house-to-studio-808-qa',
  workflow:'TGG combined house-to-city acceptance',
  path:'world/scripts/acceptance-continuous.mjs',
  beforeBlob:'e872883670e04c01481e3b5e3befacbc9a98ae9b',
  replacementBlob:'9b7173f2d65d5def350bfa61b599dad3d35c7f06',
  replacementCommit:'12955f6effbfba1d612c9097171036fcb82fb3ae',
  approvedWorkflowFrom:'d499a34a416bc02d02d9658baf3ca8f4c03001d5',
});
const result=(kind,detail,extra={})=>Object.freeze({kind,detail,publish:false,merge:false,...extra});
const evidenceEquals=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();

export function classifyDraftCheck({pr,run,failedJobs=[],prior={},pilotEvidence={}}={}){
  if(!pr||pr.repo!==CONTROL_REPO||!pr.isDraft||!run)return result('hold','Only an exact open draft in the game repo is eligible.');
  try { assertSha(pr.head); assertSha(run.head); } catch { return result('hold','Missing exact revision.'); }
  if(!evidenceEquals(pr.head,run.head))return result('hold','Stale evidence: the draft revision changed.');
  if(run.status!=='completed')return result('wait','The current checks have not finished.');
  if(run.conclusion==='success')return result('next','This exact workflow passed; do not rewrite or rerun it.');
  if(run.conclusion!=='failure'||!Array.isArray(failedJobs)||failedJobs.length!==1)
    return result('review','Canceled, skipped, or multiple failures require diagnosis first.');

  const job=failedJobs[0];
  if(!job.id||!job.failedStep||typeof job.log!=='string'||job.log.length>250000||job.complete!==true)
    return result('review','No complete failed job evidence.');
  if(/upload-artifact/i.test(job.failedStep) && /Failed to CreateArtifact: Artifact storage quota has been hit\b/i.test(job.log))
    return result('infrastructure-hold','GitHub artifact storage is full; do not edit game code, delete evidence, or retry unchanged.');
  if(/playwright install/i.test(job.failedStep) && /Failed to fetch https:\/\/packages\.microsoft\.com\/[^\s]*[\s\S]*403\s+Forbidden/i.test(job.log)){
    return prior.sameJobRetry
      ? result('infrastructure-hold','The browser setup failure repeated; stop rather than loop.')
      : result('retry-failed-job-once','The job failed during Chromium setup, not during gameplay.',{jobId:job.id});
  }

  const exactFailureLines=job.log.split(/\r?\n/).filter(line=>/\bFAIL\b/.test(line)&&!/\bRESULT FAIL\b/.test(line));
  if(pr.number===PILOT.pr && pr.branch===PILOT.branch && run.workflow===PILOT.workflow && job.name==='touch' &&
     !prior.pilotAttempt && pilotEvidence.keyboardPassed===true && pilotEvidence.actualStudioTap===true &&
     pilotEvidence.immediateFlagWasFalse===true &&
     pilotEvidence.beforeBlob===PILOT.beforeBlob &&
     pilotEvidence.unchangedWorkflowVerifiedFrom===PILOT.approvedWorkflowFrom &&
     exactFailureLines.length===1 && /\bFAIL apartment:studio recording corner did not set up$/.test(exactFailureLines[0])){
    return result('known-repair','Hand the existing pilot its one approved file replacement; retest the new commit.',{recipe:PILOT});
  }
  return result('review','No approved exact repair matches this failure. Keep the failing assertion intact.');
}

export function nextVerifiedTask(tasks,receipts){
  if(!Array.isArray(tasks)||!Array.isArray(receipts))return null;
  const proven=new Set();
  for(const item of tasks){
    try{assertSha(item.head);}catch{continue;}
    if(receipts.some(r=>r.id===item.id && evidenceEquals(r.head,item.head) &&
       r.requiredChecks==='success' && r.requiredEvidence==='present'))proven.add(item.id);
  }
  return tasks.filter(t=>t.status==='queued' && !proven.has(t.id) && typeof t.id==='string' &&
     (t.dependsOn??[]).every(id=>proven.has(id)))
    .sort((a,b)=>(b.priority??0)-(a.priority??0)||a.id.localeCompare(b.id))[0]?.id??null;
}
