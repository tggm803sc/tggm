// Read-only preview receipts. Publication and gameplay QA are separate.
import {REPOSITORY} from './registry.mjs';
export const WORLD_PR = 610;
const WORLD_BRANCH = 'codex/world-opening-touch-frontage';
const WORLD_BASE = 'dot/world-close-moving-day-2b';
const WORLD_HEAD = 'b4ac6f3c8d81bf29c7eea7acf0cadc72c1f487d8';
const PREVIEW_WORKFLOW = 443377167;
const OPENING_QA_WORKFLOW = 450799365;
// #615 is the CI-only trigger. Its workflow checks out WORLD_HEAD in all jobs.
const BETA_RUN = 49224224869;
const BETA_WORKFLOW = 444931651;
const BETA_RUNNER_HEAD = '830e415a0b6c2d74a073068a8f7bd14974d419ba';
const BETA_BRANCH = 'codex/verify-610-extended-beta-b4ac6f3';
const ORIGIN = 'https://github.com/'+REPOSITORY;
const API = 'https://api.github.com/repos/'+REPOSITORY+'/';
const digest = /^sha256:[a-f0-9]{64}$/;
const positive = x => Number.isSafeInteger(x) && x > 0;

function isCandidate(pr) {
  return pr?.number === WORLD_PR && pr.state === 'open' && pr.draft === true &&
    pr.head?.repo?.full_name === REPOSITORY && pr.head?.ref === WORLD_BRANCH &&
    pr.base?.ref === WORLD_BASE && pr.head?.sha === WORLD_HEAD;
}

function latestRun(runs, workflowId) {
  return runs.filter(run => run?.head_sha === WORLD_HEAD && run.head_branch === WORLD_BRANCH &&
    run.event === 'pull_request' && run.workflow_id === workflowId && positive(run.id))
    .sort((a,b) => b.id-a.id)[0];
}

export function matchPreview(pr, runs, artifacts, qaRuns = [], now = Date.now()) {
  const result = {pr: WORLD_PR, prUrl: ORIGIN+'/pull/'+WORLD_PR, status:'unavailable', head:null, runUrl:null};
  if (!isCandidate(pr)) return result;
  result.head = pr.head.sha;
  const qa = latestRun(qaRuns, OPENING_QA_WORKFLOW);
  result.openingChapterQa = qa ? {
    status: qa.status !== 'completed' ? 'pending' : qa.conclusion === 'success' ? 'passed' : 'not-passing',
    runUrl: ORIGIN+'/actions/runs/'+qa.id,
  } : {status:'unavailable'};
  const run = latestRun(runs, PREVIEW_WORKFLOW);
  if (!run) return result;
  result.runId = run.id;
  result.runUrl = ORIGIN+'/actions/runs/'+run.id;
  if (run.status !== 'completed') return {...result,status:'building'};
  if (run.conclusion !== 'success') return {...result,status:'build-not-passing'};
  const candidates = artifacts.filter(a => a?.name === 'tgg-live-preview' && a.expired === false &&
    Date.parse(a.expires_at) > now && positive(a.id) && positive(a.size_in_bytes) &&
    digest.test(a.digest || '') && a.workflow_run?.id === run.id &&
    a.workflow_run.head_sha === result.head && a.workflow_run.head_branch === WORLD_BRANCH);
  if (candidates.length !== 1) return {...result,status:'no-current-artifact'};
  const a = candidates[0];
  return {...result,status:'download-available', artifactUrl:result.runUrl+'/artifacts/'+a.id,
    artifactDigest:a.digest, bytes:a.size_in_bytes,
    note:'Downloadable draft build. Not a public playable URL or a release approval.'};
}

export function matchExtendedBeta(run, jobs, artifacts, now = Date.now()) {
  const unavailable = {status:'unavailable'};
  if (run?.id !== BETA_RUN || run.workflow_id !== BETA_WORKFLOW ||
      run.head_sha !== BETA_RUNNER_HEAD || run.head_branch !== BETA_BRANCH ||
      run.event !== 'pull_request' || run.head_repository?.full_name !== REPOSITORY) return unavailable;
  const runUrl = ORIGIN+'/actions/runs/'+BETA_RUN;
  const passed = (name, step) => jobs.some(job => job.run_id === BETA_RUN &&
    job.name === name && job.status === 'completed' && job.conclusion === 'success' &&
    job.steps?.some(item => item.name === step && item.conclusion === 'success'));
  const checksum = 'Verify and unpack the exact beta candidate';
  const keyboard = passed('Beta routes (keyboard)',checksum);
  const touch = passed('Beta routes (touch)',checksum);
  const built = passed('Build exact beta candidate','Package the exact production bytes for both shards');
  const aggregated = passed('continuous','Collect both shards and require all four routes to pass');
  const artifactsNamed = name => artifacts.filter(artifact => artifact?.name === name &&
    positive(artifact.id) && artifact.workflow_run?.id === BETA_RUN &&
    artifact.workflow_run.head_sha === BETA_RUNNER_HEAD && digest.test(artifact.digest || ''));
  const builds = artifactsNamed('tgg-beta-build-'+WORLD_HEAD);
  const reports = artifactsNamed('tgg-world-extended-beta-'+WORLD_HEAD);
  const status = run.status !== 'completed' ? 'pending' :
    run.conclusion !== 'success' ? 'not-passing' :
    built && keyboard && touch && aggregated && builds.length === 1 ? 'passed' : 'unavailable';
  const result = {status,head:WORLD_HEAD,runUrl,
    keyboard:keyboard?'passed':'unverified',touch:touch?'passed':'unverified'};
  if (status === 'passed') result.sharedBuild = {artifactId:builds[0].id,digest:builds[0].digest};
  if (reports.length === 1 && reports[0].expired === false && Date.parse(reports[0].expires_at) > now)
    result.evidenceUrl = runUrl+'/artifacts/'+reports[0].id;
  return result;
}

async function collectExtendedBeta(readGithub) {
  const runApi = API+'actions/runs/'+BETA_RUN;
  const [run, {jobs=[]}, {artifacts=[]}] = await Promise.all([
    readGithub(runApi), readGithub(runApi+'/jobs?per_page=30'), readGithub(runApi+'/artifacts?per_page=30')
  ]);
  return matchExtendedBeta(run,jobs,artifacts);
}

export async function collectWorldPreview(readGithub) {
  const pr = await readGithub(API+'pulls/'+WORLD_PR);
  if (!isCandidate(pr)) return matchPreview(pr,[],[]);
  const runsFor = workflowId => readGithub(API+'actions/workflows/'+workflowId+
    '/runs?event=pull_request&head_sha='+pr.head.sha+'&per_page=30');
  const [{workflow_runs:runs = []}, {workflow_runs:qaRuns = []}, extendedBeta] = await Promise.all([
    runsFor(PREVIEW_WORKFLOW), runsFor(OPENING_QA_WORKFLOW),
    collectExtendedBeta(readGithub).catch(()=>({status:'unavailable'}))
  ]);
  const seen = matchPreview(pr,runs,[],qaRuns);
  const {artifacts = []} = seen.status === 'no-current-artifact'
    ? await readGithub(API+'actions/runs/'+seen.runId+'/artifacts?name=tgg-live-preview&per_page=30')
    : {};
  // Confirm the draft still matches before returning either result.
  const current = await readGithub(API+'pulls/'+WORLD_PR);
  const preview = matchPreview(current,runs,artifacts,qaRuns);
  return isCandidate(current) ? {...preview,extendedBeta} : preview;
}
