import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shipperStatus } from './release-evidence-shipper.mjs';

// One read-only evidence handoff for Auto Next #754, not a task runner or another queue.
const repo = 'tggm803sc/tggm';
const ownerRepo = 1388398924;
const pr = 720;
const head = '2a4b0c7cfcb257f8a8695d99147adc6f859efea6';
const base = '99f889ef8bc4efad054c135c2e055f2579e131e0';
const integration = '894e5b5aa45edd7d2e23469915fc227bb06ac2bb';
const replay = Object.freeze({runId:49607005106, jobId:152765594749, artifactId:16911284153,
  artifactDigest:'sha256:85402dc4e90d9c45dd2768354435a71523b48e100a3abe885263934961ca1915',
  artifactExpiresAt:'2026-12-29T17:54:59Z'});
const required = new Map([
  [455061644,49607005452], [436121102,49607005045], [443377167,49607004990], [443380123,49607005281],
  [367521107,49607004951], [421469931,49607005028], [442191944,49607004959], [455311288,replay.runId],
  [444931651,49607005107], [445846045,49607005033], [450799365,49607005047],
]);
const url = 'https://github.com/' + repo;
const roles = Object.freeze([
  Object.freeze({label:'Bonnie', scope:'queue', handoff:'Keep #720 on hold in the existing #754 readout; no duplicate task.'}),
  Object.freeze({label:'Matrix',scope:'builder',handoff:'Attach exact-head workflow evidence; do not rerun passed jobs.'}),
  Object.freeze({label:'Superstar',scope:'visual-qa',handoff:'Use Sequence 01 replay evidence; distinguish hosted playback from a physical device check.'}),
]);
const never = Object.freeze({sent:false,wroteQueue:false,submittedReview:false,createdApproval:false,merged:false,deployed:false});
const waterline = 15 * 60 * 1000;
export const candidate = Object.freeze({repo,ownerRepo,pr,head,base,integration,replay});
const timestamp = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x) ? Date.parse(x) : NaN;
const count = x => Number.isSafeInteger(x) && x >= 0 && x < 1000;
const reportBase = () => ({schema:'tgg.bridge.evidence.v1',readOnly:true,
  subject:{repo,pr,head,base},queue:url+'/pull/754',canonicalShipper:url+'/pull/849',roles,did:never});
const sourceNames = {
  pull:'github_fetch_pr', main:'github_fetch_commit', workflows:'github_fetch_commit_workflow_runs',
  trial:'github_fetch_commit', job:'github_fetch_workflow_run_jobs',
  artifact:'github_fetch_workflow_run_artifacts', reviews:'github_list_pull_request_reviews',
};
export function handoff(packet,{now=Date.now()}={}) {
  const blank = reportBase();
  const problems = [];
  const fail = x => problems.push(x);
  if (packet?.schema !== 'tgg.bridge.connector-observation.v1' || packet.repo !== repo ||
      packet.repoId !== ownerRepo || packet.pr !== pr || packet.head !== head) fail('foreign-or-stale-subject');
  if (!Object.entries(sourceNames).every(([name,source])=>packet?.sources?.[name]===source)) fail('unattributed-metadata');
  const time = timestamp(packet?.observedAt);
  if (!Number.isFinite(now) || !(time <= now && now-time <= waterline)) fail('missing-or-stale-observation');
  const p=packet?.pull;
  if (p?.head !== head || p?.base !== base || p?.target !== 'main' || p?.trial !== integration ||
      p?.open !== true || p?.draft !== false || p?.merged !== false || p?.author !== 'tggm803sc' ||
      packet?.currentMain !== base) fail('pull-or-main-mismatch');

  const seen = new Set();
  const rows=packet?.workflows;
  if (!Array.isArray(rows) || rows.length !== required.size) fail('required-workflow-set-missing');
  if (Array.isArray(rows) && rows.length === required.size) for (const r of rows) {
    if (!r || required.get(r.workflowId) !== r.runId || !required.has(r.workflowId) ||
        seen.has(r.workflowId) || r.status !== 'completed' || r.conclusion !== 'success') fail('workflow-stale-failed-or-ambiguous');
    else seen.add(r.workflowId);
  }
  const trial=packet?.trial, j=packet?.job, a=packet?.artifact;
  if (trial?.sha !== integration || !Array.isArray(trial.parents) || trial.parents.length !== 2 ||
      trial.parents[0] !== base || trial.parents[1] !== head ||
      j?.runId !== replay.runId || j.jobId !== replay.jobId || j.status !== 'completed' || j.conclusion !== 'success' ||
      j.playAndContinue !== 'success' || j.upload !== 'success' ||
      a?.id !== replay.artifactId || a.runId !== replay.runId || a.head !== head ||
      a.repoId !== ownerRepo || a.headRepoId !== ownerRepo || a.digest !== replay.artifactDigest ||
      a.name !== 'tgg-sequence01-studio-808-' + integration ||
      a.expired !== false || a.expiresAt !== replay.artifactExpiresAt || !(now < timestamp(a.expiresAt))) fail('dedicated-replay-not-bound');
  const requested = packet?.reviews?.requested, submitted = packet?.reviews?.submitted;
  if (!count(requested) || !count(submitted)) fail('review-metadata-missing');

  const matched = problems.length === 0;
  const canonical = matched ? shipperStatus({
    repository:repo,number:pr,currentMain:base,releaseHold:true,
    evidence:{profile:'public-world',head,base,integration,target:'main',readyForReview:true,
      // A routing packet does not prove public intent/scope or confer authority.
      intendedPublic:false,publicScopeVerified:false,prAuthor:p.author,
      requiredChecks:['Exact workflow set and Sequence 01 replay'],
      checks:[{name:'Exact workflow set and Sequence 01 replay',head,status:'completed',conclusion:'success',testedMerge:integration}],
      proof:[{kind:'integration',commit:head,base,testedMerge:integration,confirmed:true}],reviews:[]},
    // No caller-supplied review records, ship instruction, merge or deploy are ever forwarded.
  }) : null;
  return {...blank,state:matched?'evidence-handoff-hold':'evidence-unavailable-hold',
    provenance:{kind:'connector-metadata-observation',matchedPinnedRecords:matched,receiptAuthenticatedHere:false,
      observedAt:matched?packet.observedAt:null},
    verifiedEvidence:{status:matched?'verified-metadata-match':'not-established',
      workflows:matched?seen.size:0,required:required.size,
      job:matched?url+'/actions/runs/'+replay.runId+'/job/'+replay.jobId:null,
      artifact:matched?url+'/actions/runs/'+replay.runId+'/artifacts/'+replay.artifactId:null},
    review:{requested:matched?requested:null,submitted:matched?submitted:null,approval:'requires-independent-GitHub-verification',
      source:matched?url+'/pull/'+pr+'/reviews':null,roleIsApproval:false},
    ship:{state:canonical?.state??'hold',blockers:canonical?.blockers??[],acknowledged:false},
    problems:[...new Set(problems)],
  };
}
if (process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length!==2) throw Error('stdin-only');
    const chunks=[];let length=0;
    for await (const chunk of process.stdin) {
      length+=chunk.length;
      if (length>32*1024) throw Error('receipt-too-large');
      chunks.push(chunk);
    }
    const result=handoff(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    console.log(JSON.stringify(result,null,2));
    process.exitCode=1; // A team handoff never turns a release gate green.
  } catch {
    console.error('TGG Bridge held: malformed, oversized or unsupported metadata input.');
    process.exitCode=2;
  }
}
