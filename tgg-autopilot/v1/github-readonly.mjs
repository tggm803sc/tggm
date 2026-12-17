/**
 * GitHub-only evidence collector. Fixed REST GET allowlist, minimal Actions
 * token permissions, exact PR head SHA, and no repository mutation APIs.
 */
import {assertSha,CONTROL_REPO} from './policy.mjs';
const HOST='https://api.github.com';
const REPO=CONTROL_REPO;
const INPUT=Object.freeze({
  chesterPr:634,chesterRun:49236901401,chesterArtifact:16727998158,
  chesterHead:'f5b9f87fa03ff5f6867b3510a5dfbbd692e9ea92',
  connectPr:637,connectRun:49239003216,
  connectHead:'ddc3feee1a46715e35f8a19a5150ae93e429db0f',
});
const READ_PATHS=Object.freeze([
  '/pulls/634','/actions/runs/49236901401',
  '/actions/runs/49236901401/jobs','/actions/runs/49236901401/artifacts',
  '/pulls/637','/actions/runs/49239003216',
]);
export async function readGithub(pathname,{fetchImpl=fetch,token=process.env.GITHUB_TOKEN}={}){
  if(!READ_PATHS.includes(pathname))throw Error('github_endpoint_not_allowlisted');
  const controller=new AbortController();
  // Workflow supplies its own overall timeout; per-read bound is defensive.
  const timeout=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetchImpl(HOST+'/repos/'+REPO+pathname,{
      method:'GET',redirect:'error',signal:controller.signal,
      headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',
        ...(token?{Authorization:'Bearer '+token}:{})},
    });
    if(!response.ok)throw Error('github_read_failed_'+response.status);
    const text=await response.text();
    if(text.length>800000)throw Error('github_evidence_oversize');
    return JSON.parse(text);
  }finally{clearTimeout(timeout);}
}
export function summarizeGithubEvidence(records){
  const {chesterPr,chesterRun,chesterJobs,chesterArtifacts,connectPr,connectRun}=records;
  if(!chesterPr||!chesterRun||!chesterJobs||!chesterArtifacts||!connectPr||!connectRun)
    throw Error('missing_github_evidence');
  const chesterHead=chesterPr.head?.sha,connectHead=connectPr.head?.sha;
  assertSha(chesterHead);assertSha(connectHead);
  const chesterExact=chesterHead===INPUT.chesterHead&&chesterRun.head_sha===chesterHead;
  const connectExact=connectHead===INPUT.connectHead&&connectRun.head_sha===connectHead;
  const jobs=Array.isArray(chesterJobs.jobs)?chesterJobs.jobs:[];
  const browserJob=jobs.find(j=>j.name==='chester-240-frame-before-after');
  const failedSteps=(browserJob?.steps||[])
    .filter(s=>s.conclusion==='failure').map(s=>s.name).slice(0,6);
  const artifacts=(chesterArtifacts.artifacts||[]).filter(a=>a?.workflow_run?.id===INPUT.chesterRun||a?.name?.startsWith('tgg-chester-grass-before-after-'))
    .map(a=>({id:a.id,name:a.name,bytes:a.size_in_bytes,expired:a.expired})).slice(0,10);
  const expectedArtifact=artifacts.find(a=>a.id===INPUT.chesterArtifact&&!a.expired);
  const chester={
    pr:634,headSha:chesterHead,exactHead:chesterExact,draft:chesterPr.draft===true,
    run:INPUT.chesterRun,runStatus:chesterRun.status,conclusion:chesterRun.conclusion,
    browserJobStatus:browserJob?.status||'unknown',
    browserJobConclusion:browserJob?.conclusion||null,
    failureSteps:failedSteps,artifacts,
    verifiedFailure:chesterExact&&chesterPr.draft===true
      &&chesterRun.status==='completed'&&chesterRun.conclusion==='failure'
      &&failedSteps.includes('Compare baseline draw calls, 240-frame pacing and visual screenshots')
      &&Boolean(expectedArtifact),
  };
  const connect={
    pr:637,headSha:connectHead,exactHead:connectExact,draft:connectPr.draft===true,
    run:INPUT.connectRun,runStatus:connectRun.status,conclusion:connectRun.conclusion,
    readyForIndependentReview:connectExact&&connectPr.draft===true
      &&connectRun.status==='completed'&&connectRun.conclusion==='success',
    securityApproved:false,dockerSandboxProven:false,
  };
  return Object.freeze({
    schema:1,source:'GitHub REST read-only',repo:REPO,chester,connect,
    upstreamContracts:[
      {pr:533,purpose:'Auto Next state machine',status:'unmerged reference'},
      {pr:592,purpose:'Bounded coding recipes',status:'unmerged reference'},
      {pr:595,purpose:'Deterministic review gates',status:'unmerged reference'},
      {pr:599,purpose:'ONE TGG OS offline dashboard',status:'unmerged reference'},
    ],
  });
}
export async function collectGithubEvidence(options={}){
  // All calls are GET and scoped to the exact public-repo resources above.
  const paths=READ_PATHS;
  const data=await Promise.all(paths.map(p=>readGithub(p,options)));
  return summarizeGithubEvidence({
    chesterPr:data[0],chesterRun:data[1],chesterJobs:data[2],
    chesterArtifacts:data[3],connectPr:data[4],connectRun:data[5],
  });
}
