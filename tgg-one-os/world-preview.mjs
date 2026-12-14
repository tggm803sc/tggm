// Read-only preview receipts. Publication and gameplay QA are separate.
import {REPOSITORY} from './registry.mjs';
const WORLD_PR = 561;
const WORLD_BRANCH = 'dot/world-close-moving-day-2b';
const WORKFLOW_ID = 443377167;
const ORIGIN = 'https://github.com/'+REPOSITORY;
const API = 'https://api.github.com/repos/'+REPOSITORY+'/';
const sha = /^[a-f0-9]{40}$/;
const digest = /^sha256:[a-f0-9]{64}$/;
const positive = x => Number.isSafeInteger(x) && x > 0;

export function matchPreview(pr, runs, artifacts, now = Date.now()) {
  const result = {pr: WORLD_PR, prUrl: ORIGIN+'/pull/'+WORLD_PR, status:'unavailable', head:null, runUrl:null};
  if (pr?.number !== WORLD_PR || pr.state !== 'open' || pr.draft !== true ||
      pr.head?.repo?.full_name !== REPOSITORY || pr.head?.ref !== WORLD_BRANCH ||
      pr.base?.ref !== 'main' || !sha.test(pr.head?.sha || '')) return result;
  result.head = pr.head.sha;
  const run = runs.filter(x => x?.head_sha === result.head && x.head_branch === WORLD_BRANCH &&
    x.event === 'pull_request' && x.workflow_id === WORKFLOW_ID && positive(x.id))
    .sort((a,b) => b.id-a.id)[0];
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
  if (!sha.test(pr?.head?.sha || '')) return matchPreview(pr,[],[]);
  const {workflow_runs:runs = []} = await readGithub(API+'actions/workflows/'+WORKFLOW_ID+
    '/runs?event=pull_request&head_sha='+pr.head.sha+'&per_page=30');
  const seen = matchPreview(pr,runs,[]);
  if (seen.status !== 'no-current-artifact') return seen;
  const {artifacts=[]} = await readGithub(API+'actions/runs/'+seen.runId+
    '/artifacts?name=tgg-live-preview&per_page=30');
  // A push during collection invalidates the receipt.
  const current = await readGithub(API+'pulls/'+WORLD_PR);
  if (current.head?.sha !== pr.head.sha) return matchPreview(current,[],[]);
  return matchPreview(current,runs,artifacts);
}
