/**
 * Read-only creative evidence intake: completed Chester #644 and keyless
 * Higgsfield #645. Separate stacked draft on Code Studio #643; does not
 * activate either provider or grant task execution.
 */
const HOST='https://api.github.com/repos/tggm803sc/tggm';
const PATHS=Object.freeze([
  '/pulls/644','/pulls/644/files?per_page=100',
  '/actions/runs/49242704391','/actions/runs/49242704391/jobs','/actions/runs/49242704391/artifacts',
  '/pulls/645','/actions/runs/49244146323',
  '/actions/runs/49244146323/artifacts',
]);
export const PROVENANCE=Object.freeze({
  chester:{pr:644,sha:'472b6b5138fa4e438cbb75c3a68f913a441ef0e7',
    run:49242704391,artifact:16729967251,artifactSha256:'d10d2f88533d45c048f4661ca95b03bfa47d86b1930abe3219fd0ff9cb6c2566'},
  higgsfield:{pr:645,sha:'c5c36458f26089057c69de70aa76ccd8748a27de',
    run:49244146323,prefix:'tgg-higgsfield-keyless-v1-'},
});
const ALLOWED_DIFF_FILES=new Set([
  'world/chester-perf.html','world/vite.config.js',
  'world/src/world/game/chester.js',
  'world/src/world/game/chester-grass-instancing.js',
  'world/src/world/game/chester-perf-page.js',
  'world/scripts/acceptance-chester-perf.mjs',
  'world/scripts/chester-matched-gate.mjs',
  'world/test/chester-matched-ab.test.js',
  'world/docs/CHESTER-MATCHED-AB-2026-12-14.md',
  '.github/workflows/tgg-world-chester-matched-ab.yml',
]);
const SECRET=/(?:bearer\s+[a-z0-9._-]{12,}|(?:token|password|secret|api[_-]?key)\s*[:=]\s*['"][^'"]{8,})/i;
export function filterCreativeDiffs(files){
  if(!Array.isArray(files)||files.length>100)throw Error('invalid_diff_list');
  return files.filter(f=>ALLOWED_DIFF_FILES.has(f?.filename)).slice(0,10).map(f=>{
    const raw=typeof f.patch==='string'?f.patch:'[no text diff, view GitHub source]';
    const patch=SECRET.test(raw)?'[potential credential content redacted]':raw.slice(0,3500);
    return {path:f.filename,status:f.status||'unknown',
      additions:Number.isInteger(f.additions)?f.additions:null,
      deletions:Number.isInteger(f.deletions)?f.deletions:null,patch};
  });
}
export async function readCreativeGithub(path,{fetchImpl=fetch,token=process.env.GITHUB_TOKEN}={}){
  if(!PATHS.includes(path))throw Error('github_creative_endpoint_forbidden');
  const ctrl=new AbortController();
  const stop=setTimeout(()=>ctrl.abort(),12000);
  try{
    const response=await fetchImpl(HOST+path,{method:'GET',redirect:'error',signal:ctrl.signal,
      headers:{Accept:'application/vnd.github+json',
        'X-GitHub-Api-Version':'2022-11-28',
        ...(token?{Authorization:'Bearer '+token}:{})},
    });
    if(!response.ok)throw Error('github_creative_read_'+response.status);
    const raw=await response.text();
    if(raw.length>900000)throw Error('creative_response_oversize');
    return JSON.parse(raw);
  }finally{clearTimeout(stop);}
}
export function summarizeCreativeEvidence(source){
  const {chesterPr,chesterFiles,chesterRun,chesterJobs,chesterArtifacts,higgsfieldPr,higgsfieldRun,higgsfieldArtifacts}=source;
  if(!chesterPr||!chesterRun||!chesterJobs||!chesterArtifacts||!higgsfieldPr||!higgsfieldRun||!higgsfieldArtifacts)
    throw Error('creative_source_missing');
  const ch=PROVENANCE.chester,hg=PROVENANCE.higgsfield;
  const chExact=chesterPr.head?.sha===ch.sha&&chesterRun.head_sha===ch.sha
    &&chesterPr.draft===true&&chesterPr.state==='open';
  const art=(chesterArtifacts.artifacts||[]).find(x=>x.id===ch.artifact&&!x.expired);
  const matchedJob=(chesterJobs.jobs||[]).find(j=>j.name==='matched-chester-benchmark');
  const normalTouchJob=(chesterJobs.jobs||[]).find(j=>j.name==='unmodified-normal-touch-functional');
  const benchmarkFailed=Boolean(chExact&&art&&matchedJob?.conclusion==='failure');
  const hgExact=higgsfieldPr.head?.sha===hg.sha&&higgsfieldRun.head_sha===hg.sha
    &&higgsfieldPr.draft===true&&higgsfieldPr.state==='open';
  const hga=(higgsfieldArtifacts.artifacts||[]).find(x=>x.name===hg.prefix+hg.sha&&!x.expired);
  const chReceipt={
    pr:644,sha:ch.sha,run:ch.run,headExact:chExact,
    runStatus:chesterRun.status||null,conclusion:chesterRun.conclusion||null,
    matchedJobConclusion:matchedJob?.conclusion||null,
    matchedJobStatus:matchedJob?.status||'unknown',
    normalTouchStatus:normalTouchJob?.status||'unknown',
    normalTouchConclusion:normalTouchJob?.conclusion||null,
    verifiedBenchmarkFailure:benchmarkFailed,artifactId:art?.id||null,
    artifactSha256:art?ch.artifactSha256:null,
    // This exact immutable ZIP was previously downloaded and inspected.
    measured:benchmarkFailed?{
      handoff:{baselineDraws:252,instancedDraws:241,saved:11,frames:240,pixelDelta:0},
      frontage:{baselineDraws:336,instancedDraws:289,saved:47,frames:240,pixelDelta:0},
      strictTarget:215,strictPass:false,staticRendererOnly:true,
    }:null,
    review:'failed-performance-gate-not-owner-approved',
  };
  const hgReceipt={
    pr:645,sha:hg.sha,run:hg.run,headExact:hgExact,
    conclusion:higgsfieldRun.conclusion||null,
    artifactId:hga?.id||null,
    adapter:'tgg-higgsfield-keyless-storyboard',
    status:hgExact&&higgsfieldRun.status==='completed'&&higgsfieldRun.conclusion==='success'
      &&hga?'hosted-verified-preview-only':'pending-or-blocked',
    ownerApproved:false,providerConnected:false,
  };
  return Object.freeze({
    schema:1,mode:'read-only-creative-evidence',repo:'tggm803sc/tggm',
    chester:chReceipt,higgsfield:hgReceipt,
    diffs:chExact?filterCreativeDiffs(chesterFiles):[],
    ownerGates:{merge:false,deploy:false,codeExecution:false,paidProvider:false,
      studioStartup:false,liveSaveWrite:false,securityApproval:false},
  });
}
export async function collectCreativeEvidence(options={}){
  const data=await Promise.all(PATHS.map(p=>readCreativeGithub(p,options)));
  return summarizeCreativeEvidence({
    chesterPr:data[0],chesterFiles:data[1],chesterRun:data[2],
    chesterJobs:data[3],chesterArtifacts:data[4],higgsfieldPr:data[5],
    higgsfieldRun:data[6],higgsfieldArtifacts:data[7],
  });
}
