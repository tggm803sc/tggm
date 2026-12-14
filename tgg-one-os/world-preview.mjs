// Read-only preview receipts. Publication and gameplay QA are separate.
import {REPOSITORY} from './registry.mjs';
export const WORLD_PR = 610;
const WORLD_BRANCH = 'codex/world-opening-touch-frontage';
const WORLD_BASE = 'dot/world-close-moving-day-2b';
const WORLD_HEAD = 'b4ac6f3c8d81bf29c7eea7acf0cadc72c1f487d8';
const PREVIEW_WORKFLOW = 443377167;
const OPENING_QA_WORKFLOW = 450799365;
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

export async function collectWorldPreview(readGithub) {
  const pr = await readGithub(API+'pulls/'+WORLD_PR);
  if (!isCandidate(pr)) return matchPreview(pr,[],[]);
  const runsFor = workflowId => readGithub(API+'actions/workflows/'+workflowId+
    '/runs?event=pull_request&head_sha='+pr.head.sha+'&per_page=30');
  const [{workflow_runs:runs = []}, {workflow_runs:qaRuns = []}] = await Promise.all([
    runsFor(PREVIEW_WORKFLOW), runsFor(OPENING_QA_WORKFLOW)
  ]);
  const seen = matchPreview(pr,runs,[],qaRuns);
  const {artifacts = []} = seen.status === 'no-current-artifact'
    ? await readGithub(API+'actions/runs/'+seen.runId+'/artifacts?name=tgg-live-preview&per_page=30')
    : {};
  // Confirm the draft still matches before returning either result.
  const current = await readGithub(API+'pulls/'+WORLD_PR);
  return matchPreview(current,runs,artifacts,qaRuns);
}
