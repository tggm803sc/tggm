// Read-only handoff for the existing TGG World game and the existing draft build workflow.
export const GAME_REPO = 'tggm803sc/tggm';
const API = 'https://api.github.com/repos/' + GAME_REPO;
const WEB = 'https://github.com/' + GAME_REPO;
const WORKFLOW_PATH = '.github/workflows/tgg-live-preview.yml';
const SHA = /^[a-f0-9]{40}$/;
const AREAS = new Set(['audio','characters','environment','missions','controls','performance','studio']);
const safeId = value => Number.isSafeInteger(value) && value > 0;
const stamp = value => Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;

export function makeBuildBrief({ area, goal, done } = {}) {
  const request = String(goal ?? '').trim();
  const acceptance = String(done ?? '').trim();
  if (!AREAS.has(area) || request.length < 8 || request.length > 700 || acceptance.length < 8 || acceptance.length > 500) {
    throw new TypeError('Choose an area and write a short change request and a check that proves it worked.');
  }
  return {
    schema: 'tgg.world.draft-build-brief.v1',
    game: 'TGG World',
    source: { repository: GAME_REPO, directory: 'world/' },
    request: { area, change: request, acceptance },
    workflow: 'TGG Live Preview',
    handoffs: [
      { role: 'Director', deliverable: 'Approve scope, constraints, and acceptance before work begins.' },
      { role: 'Scriptwriter', deliverable: 'Outline the playable beat, dialogue, or accessibility copy as needed.' },
      { role: 'Builder', deliverable: 'Implement the approved brief on one draft branch, then return the PR number.' },
      { role: 'Supervisor / QA', deliverable: 'Review the exact build and report passing, failing, and unverified checks.' },
    ],
    guardrails: ['Use a new draft branch', 'Free GitHub-hosted checks only', 'Use disposable saves and original or cleared test assets', 'No production deploy, merge, phone pairing, live-save writes or paid services'],
    state: 'brief-only',
    next: 'Give this brief to your TGG AI builder. Return the draft PR number to the Build Desk.',
  };
}

export async function readDraftBuild(input, { fetcher = globalThis.fetch, signal, now = Date.now } = {}) {
  const raw = String(input ?? '').trim();
  if (!/^[1-9][0-9]{0,8}$/.test(raw)) throw new TypeError('Enter a GitHub draft pull request number.');
  const number = Number(raw);
  const get = async path => {
    const response = await fetcher(API + path, { credentials: 'omit', cache: 'no-store', redirect: 'error', signal,
      headers: { Accept: 'application/vnd.github+json' } });
    if (response.status === 403 || response.status === 429) throw new Error('GitHub cannot return the build information right now. Open the PR on GitHub or try later.');
    if (!response.ok) throw new Error('GitHub did not return the requested draft or build.');
    return response.json();
  };

  const pr = await get('/pulls/' + number);
  const head = pr?.head?.sha;
  if (pr?.number !== number || pr.state !== 'open' || pr.draft !== true || !SHA.test(head ?? '')
      || pr.head?.repo?.full_name?.toLowerCase() !== GAME_REPO
      || pr.base?.repo?.full_name?.toLowerCase() !== GAME_REPO) {
    throw new Error('Choose an open draft in the official TGG World repository, not a fork or a release PR.');
  }
  const base = { pr: number, head, prUrl: WEB + '/pull/' + number };
  const listing = await get('/actions/workflows/tgg-live-preview.yml/runs?event=pull_request&head_sha=' + head + '&per_page=20');
  const matching = (Array.isArray(listing?.workflow_runs) ? listing.workflow_runs : []).filter(run =>
    safeId(run?.id) && run.head_sha === head && run.event === 'pull_request'
    && run.head_branch === pr.head.ref && run.path?.split('@')[0] === WORKFLOW_PATH
    && run.head_repository?.full_name?.toLowerCase() === GAME_REPO
    && (!run.pull_requests?.length || run.pull_requests.some(request => request?.number === number)));
  matching.sort((a,b) => stamp(b.created_at)-stamp(a.created_at) || b.id-a.id || (b.run_attempt || 0)-(a.run_attempt || 0));
  const run = matching[0];
  if (!run) return { ...base, state: 'not-found' };

  const receipt = { ...base, run: run.id, runUrl: WEB + '/actions/runs/' + run.id };
  if (run.status !== 'completed') return { ...receipt, state: 'running' };
  if (run.conclusion !== 'success') return { ...receipt, state: 'not-passing' };

  const { artifacts } = await get('/actions/runs/' + run.id + '/artifacts?per_page=20');
  const valid = (Array.isArray(artifacts) ? artifacts : []).find(item =>
    item?.name === 'tgg-live-preview' && item.expired === false && safeId(item.id)
    && Number.isSafeInteger(item.size_in_bytes) && item.size_in_bytes > 0
    && stamp(item.expires_at) > now());
  // Do not label older outputs current if the branch moved while checking.
  const latest = await get('/pulls/' + number);
  if (latest?.head?.sha !== head || latest?.draft !== true || latest?.state !== 'open') {
    return { ...receipt, state: 'moved' };
  }
  return valid ? { ...receipt, state: 'artifact-found', artifactUrl: receipt.runUrl + '/artifacts/' + valid.id, expiresAt: valid.expires_at }
    : { ...receipt, state: 'no-artifact' };
}
