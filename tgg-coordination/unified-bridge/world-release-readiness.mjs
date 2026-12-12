/** Audit a World release candidate. This module only reads GitHub and never authorizes a merge. */
const REPO = 'tggm803sc/tggm';
const API = 'https://api.github.com/repos/' + REPO;
const sha = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
const WORKFLOWS = [
  ['tgg-world-app-check.yml', 'Test, build and prove the bundle', 'tgg-world-dist-'],
  ['tgg-world-extended-beta.yml', 'continuous', 'tgg-world-extended-beta-'],
];
export const WORLD_RELEASE_LANES = Object.freeze({
  world: Object.freeze(['visual']),
  route: Object.freeze(['visual', 'moving-day-touch']),
  'android-performance': Object.freeze(['visual', 'moving-day-touch', 'physical-android']),
});

export function githubReader({ fetchImpl = fetch, token = '' } = {}) {
  return async path => {
    // Fixed service and repository. Never follow redirects or send credentials to evidence links.
    const response = await fetchImpl(API + path, {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    });
    if (!response.ok) throw new Error('GitHub read failed: HTTP ' + response.status + ' (' + path.split('?')[0] + ')');
    return response.json();
  };
}

const prKey = p => JSON.stringify([p.head?.sha, p.base?.sha, p.merge_commit_sha, p.state, p.draft, p.mergeable, p.mergeable_state]);
const kinds = { visual: 'same-build-visual', 'moving-day-touch': 'normal-controls-touch', 'physical-android': 'physical-android-frame-timing' };

function acceptedEvidence(evidence, gate, candidate) {
  // Reviewer-supplied file only: this checks the declaration and binding, not whether the recording is genuine.
  const row = evidence?.gates?.[gate];
  if (evidence?.repository !== REPO || evidence?.pullRequest !== candidate.pr || evidence?.head !== candidate.head ||
      evidence?.base !== candidate.base || evidence?.candidate !== candidate.merge || row?.status !== 'passed' || row?.kind !== kinds[gate]) return false;
  try {
    const link = new URL(row.artifact);
    return link.protocol === 'https:' && !link.username && !link.password;
  } catch { return false; }
}

export async function auditWorldRelease({ number, lane = 'route', evidence = null, read = githubReader() }) {
  if (!Number.isSafeInteger(number) || number <= 0) throw new Error('Supply a positive pull request number.');
  if (!Object.hasOwn(WORLD_RELEASE_LANES, lane)) throw new Error('Unknown World release lane.');
  const blockers = [];
  const checks = [];
  const prPath = '/pulls/' + number;
  const mainPath = '/git/ref/heads/main';
  const readRef = async () => (await read(mainPath)).object?.sha;
  const [pr, main] = await Promise.all([read(prPath), readRef()]);
  const candidate = { pr: number, head: pr.head?.sha, base: main, merge: pr.merge_commit_sha };
  const finish = () => ({ lane, candidate, checks, blockers, mode: 'read-only',
    status: blockers.length ? 'blocked' : 'ready-for-maintainer-review',
    next: blockers[0]?.next || 'Send the evidence to the maintainer for release review. GitHub branch protections and approvals still apply.' });
  const block = (id, next) => blockers.push({ id, next });
  if (pr.state !== 'open' || pr.merged) {
    block('not-open', 'Use an open World pull request.'); return finish();
  }
  if (pr.head?.repo?.full_name?.toLowerCase() !== REPO || pr.base?.repo?.full_name?.toLowerCase() !== REPO ||
      pr.base?.ref !== 'main' || !sha(candidate.head) || !sha(main) || pr.base?.sha !== main) {
    block('wrong-or-stale-source', 'Refresh from the official repository and current main.'); return finish();
  }
  const ancestry = await read('/compare/' + main + '...' + candidate.head + '?per_page=1');
  if (ancestry.status !== 'ahead' || ancestry.merge_base_commit?.sha !== main || ancestry.behind_by !== 0) {
    block('main-not-in-head', 'Update the candidate branch from current main, then rerun CI and re-capture evidence.'); return finish();
  }
  if (pr.mergeable !== true || !sha(candidate.merge)) {
    block('merge-unverified', 'Resolve conflicts or wait for GitHub to calculate the candidate merge SHA.'); return finish();
  }

  await Promise.all(WORKFLOWS.map(async ([file, job, artifactPrefix], index) => {
    const path = '.github/workflows/' + file;
    const list = await read('/actions/workflows/' + file + '/runs?event=pull_request&head_sha=' + candidate.head + '&per_page=100');
    // Do not let an old success hide a new cancellation/re-run; a full page could hide a newer association.
    const rows = (list.workflow_runs || []).filter(r => r.head_sha === candidate.head && r.event === 'pull_request' &&
      r.path === path && r.head_repository?.id === pr.head.repo.id &&
      r.head_branch === pr.head.ref && (!(r.pull_requests || []).length ||
      r.pull_requests.some(p => p.number === number && p.head?.sha === candidate.head && p.base?.sha === main)));
    const run = rows.sort((a, b) => b.run_number - a.run_number || b.run_attempt - a.run_attempt)[0];
    const check = checks[index] = { file, run: run?.id ?? null, expectedArtifact: artifactPrefix + candidate.merge, state: 'missing' };
    if (!run || list.total_count > 100) return;
    check.state = run.status !== 'completed' ? 'pending' : run.conclusion;
    if (check.state !== 'success') return;
    if (!Number.isSafeInteger(run.id) || !Number.isSafeInteger(run.run_attempt)) { check.state = 'incomplete'; return; }
    const [jobs, artifacts, freshRun] = await Promise.all([
      read('/actions/runs/' + run.id + '/attempts/' + run.run_attempt + '/jobs?per_page=100'),
      read('/actions/runs/' + run.id + '/artifacts?per_page=100'),
      read('/actions/runs/' + run.id),
    ]);
    if (freshRun.run_attempt !== run.run_attempt || freshRun.status !== 'completed' || freshRun.conclusion !== 'success') {
      check.state = 'rerun-changed'; return;
    }
    const exactJobs = (jobs.jobs || []).filter(j => j.name === job);
    if (exactJobs.length !== 1 || exactJobs[0].conclusion !== 'success' || exactJobs[0].head_sha !== candidate.head || jobs.total_count > 100) {
      check.state = 'job-not-proven'; return;
    }
    const proof = (artifacts.artifacts || []).filter(a => a.name === check.expectedArtifact && a.expired === false && a.size_in_bytes > 0);
    if (proof.length !== 1 || artifacts.total_count > 100) { check.state = 'artifact-not-proven'; return; }
    check.artifactId = proof[0].id;
  }));
  for (const check of checks) if (check.state !== 'success') {
    block(check.file, 'Verify ' + check.file + ' on the current PR candidate (' + check.state + ').');
  }
  for (const gate of WORLD_RELEASE_LANES[lane]) if (!acceptedEvidence(evidence, gate, candidate)) {
    block(gate, 'Record reviewer-verified ' + gate + ' evidence for this exact candidate.');
  }
  if (pr.draft || pr.mergeable_state !== 'clean') block('github-review', 'Keep GitHub review and branch protection requirements in force; check draft or blocked status.');
  const [latest, latestMain] = await Promise.all([read(prPath), readRef()]);
  if (prKey(pr) !== prKey(latest) || main !== latestMain) block('candidate-changed', 'Candidate changed during the audit. Restart from the current head.');
  return finish();
}
