/**
 * TGG AUTOPILOT V1 hosted read-only evidence pass.
 * This is not an unattended PR writer, approval service, browser agent or deployer.
 */
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {collectGithubEvidence} from './github-readonly.mjs';
import {CHESTER_REPAIR_RECIPE} from './chester-ab.mjs';
import {validateWorkOwnership,issueRepair,planNext} from './policy.mjs';
import {renderDashboard} from './dashboard.mjs';

export function buildControlTowerReport(evidence,{writerBranch='codex/tgg-autopilot-v1-control-tower-20261214'}={}){
  const c=evidence.chester;
  const work=validateWorkOwnership({targetBranch:'codex/world-chester-grass-instancing-20261214',
    writerBranch,headSha:c.headSha,operation:'propose-repair'});
  const retryState=c.verifiedFailure
    ?issueRepair({}, {defect:'chester-634-controlled-ab',headSha:c.headSha,branch:writerBranch})
    :{stage:'blocked',reason:'live_failure_not_verified',attempts:0,writeAllowed:false};
  const repair={...retryState,recipe:c.verifiedFailure?CHESTER_REPAIR_RECIPE:null,
    observedLogError:'not re-downloaded by V1: review GitHub job logs for exact thrown message'};
  const queue=planNext([
    {id:'chester-failed-run',state:c.verifiedFailure?'accepted':'blocked',priority:20},
    {id:'chester-matched-ab-proposal',state:c.verifiedFailure?'queued':'blocked',
      priority:10,dependsOn:['chester-failed-run']},
    {id:'connect-owner-review',state:evidence.connect.readyForIndependentReview?'queued':'blocked',
      priority:5,dependsOn:[]},
  ]);
  return {
    schema:1,product:'ONE TGG OS / TGG AUTOPILOT V1',mode:'read-only-review',
    codeWritingEnabled:false,gitHubWritingEnabled:false,
    autoApproveEnabled:false,automaticDispatchEnabled:false,
    evidence,ownership:work,repair,readyTasks:queue.map(t=>t.id),
    ownerGates:{merge:false,deploy:false,liveSaveWrites:false,studioStart:false,
      paidInfrastructure:false,securitySignoff:false,dockerNetworkProof:false},
    verification:{
      chesterMatchedAB:'not_run',
      chesterVisualDiff:'not_run',
      chesterHardwareAcceptance:'not_run',
      historicUncontrolledComparison:'failed',
      safeNextStep:'review_bounded_recipe_then_authorize_separate_draft',
    },
  };
}
export async function main(){
  const dir=path.resolve(process.env.TGG_AUTOPILOT_OUTPUT||'tgg-autopilot-evidence');
  await mkdir(dir,{recursive:true});
  try{
    const evidence=await collectGithubEvidence();
    const report=buildControlTowerReport(evidence);
    await writeFile(path.join(dir,'control-tower-report.json'),JSON.stringify(report,null,2)+'\n');
    await writeFile(path.join(dir,'index.html'),renderDashboard(report));
    console.log('TGG_AUTOPILOT_REPORT',JSON.stringify({
      mode:report.mode,chesterRun:evidence.chester.run,
      chesterVerifiedFailure:evidence.chester.verifiedFailure,
      connectReadyForReview:evidence.connect.readyForIndependentReview,
      next:report.readyTasks,writeEnabled:false,
    }));
    if(!evidence.chester.exactHead||!evidence.connect.exactHead)throw Error('stale_head_blocked');
    return report;
  }catch(error){
    const blocked={schema:1,status:'blocked',
      reason:String(error.message||'evidence_unavailable').replace(/[^a-zA-Z0-9_ -]/g,'').slice(0,100),
      noApproval:true,writeEnabled:false};
    await writeFile(path.join(dir,'control-tower-unavailable.json'),JSON.stringify(blocked,null,2)+'\n');
    throw error;
  }
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  main().catch(e=>{console.error('TGG_AUTOPILOT_BLOCKED',e.message);process.exitCode=1;});
}
