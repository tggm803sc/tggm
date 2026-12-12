import test from 'node:test';
import assert from 'node:assert/strict';
import { auditWorldRelease, githubReader } from './world-release-readiness.mjs';

const [base, head, merge] = ['a', 'b', 'c'].map(c => c.repeat(40));
const repo = { full_name: 'tggm803sc/tggm', id: 56 };
const pr = { state: 'open', merged: false, mergeable: true, mergeable_state: 'clean', draft: false, merge_commit_sha: merge,
  base: { ref: 'main', sha: base, repo }, head: { ref: 'dot/example', sha: head, repo } };
const gates = {
  visual: { status: 'passed', kind: 'same-build-visual', artifact: 'https://example.com/visual' },
  'moving-day-touch': { status: 'passed', kind: 'normal-controls-touch', artifact: 'https://example.com/route' },
  'physical-android': { status: 'passed', kind: 'physical-android-frame-timing', artifact: 'https://example.com/device' },
};
const evidence = { repository: repo.full_name, pullRequest: 427, head, base, candidate: merge, gates };
function fixture({ changed = x => x, runChanged = x => x, artifact = x => x, behind = false, extraRun = null, after = false } = {}) {
  let prRequests = 0;
  return async path => {
    if (path === '/pulls/427') return after && ++prRequests > 1 ? { ...pr, merge_commit_sha: head } : changed(pr);
    if (path === '/git/ref/heads/main') return { object: { sha: base } };
    if (path.startsWith('/compare/')) return { status: behind ? 'diverged' : 'ahead', merge_base_commit: { sha: base }, behind_by: behind ? 4 : 0 };
    const world = !/extended-beta|\/92(?:\/|$)/.test(path);
    const file = world ? 'tgg-world-app-check.yml' : 'tgg-world-extended-beta.yml';
    const id = world ? 91 : 92;
    const run = { id, head_sha: head, head_repository: repo, head_branch: pr.head.ref,
      run_number: 5, run_attempt: 1, event: 'pull_request', path: '.github/workflows/' + file,
      status: 'completed', conclusion: 'success', pull_requests: [] };
    if (path.includes('/workflows/')) return { total_count: 1, workflow_runs: extraRun && world ? [run, { ...run, ...extraRun }] : [run] };
    if (path.endsWith('/jobs?per_page=100')) return { total_count: 1, jobs: [
      { name: world ? 'Test, build and prove the bundle' : 'continuous', conclusion: 'success', head_sha: head },
    ] };
    if (path.includes('/artifacts?')) return { total_count: 1, artifacts: [
      artifact({ id, expired: false, size_in_bytes: 100, name: (world ? 'tgg-world-dist-' : 'tgg-world-extended-beta-') + merge }),
    ] };
    if (path === '/actions/runs/' + id) return runChanged(run);
    throw new Error(path);
  };
}
const audit = (read, proof = evidence, lane = 'route') => auditWorldRelease({ read, lane, number: 427, evidence: proof });

test('current head, current merge artifacts and exact reviewer evidence give a non-authorizing review report', async () => {
  const r = await audit(fixture());
  assert.equal(r.status, 'ready-for-maintainer-review');
  assert.equal(r.mode, 'read-only');
  assert.deepEqual(r.checks.map(c => c.artifactId), [91, 92]);
});
test('a newer cancelled run blocks instead of falling back to old success', async () => {
  const r = await audit(fixture({ extraRun: { id: 93, run_number: 6, conclusion: 'cancelled' } }));
  assert.equal(r.status, 'blocked');
  assert.equal(r.checks[0].state, 'cancelled');
});
test('behind main or a changed candidate cannot reach review', async () => {
  assert.equal((await audit(fixture({ behind: true }))).blockers[0].id, 'main-not-in-head');
  assert.equal((await audit(fixture({ after: true }))).blockers.at(-1).id, 'candidate-changed');
});
test('stale merge artifacts and in-progress re-runs are not successes', async () => {
  const r = await audit(fixture({ artifact: a => ({ ...a, name: a.name.replace(merge, head) }) }));
  assert.deepEqual(r.checks.map(c => c.state), ['artifact-not-proven', 'artifact-not-proven']);
  const rr = await audit(fixture({ runChanged: run => ({ ...run, run_attempt: 2, status: 'in_progress' }) }));
  assert.deepEqual(rr.checks.map(c => c.state), ['rerun-changed', 'rerun-changed']);
});
test('physical Android cannot be replaced by emulation or evidence from another candidate', async () => {
  const r = await audit(fixture(), { ...evidence, gates: { ...gates, 'physical-android': {
    ...gates['physical-android'], kind: 'emulated-android',
  } } }, 'android-performance');
  assert.deepEqual(r.blockers.map(b => b.id), ['physical-android']);
  const bound = await audit(fixture(), { ...evidence, candidate: head }, 'android-performance');
  assert.deepEqual(bound.blockers.map(b => b.id), ['visual', 'moving-day-touch', 'physical-android']);
});
test('drafts and branch protections stay in force even with successful gates', async () => {
  assert.deepEqual((await audit(fixture({ changed: p => ({ ...p, draft: true }) }))).blockers.map(b => b.id), ['github-review']);
  assert.deepEqual((await audit(fixture({ changed: p => ({ ...p, mergeable_state: 'blocked' }) }))).blockers.map(b => b.id), ['github-review']);
});
test('foreign, stale and explicitly different PR runs cannot satisfy this candidate', async () => {
  const r = await audit(fixture({ extraRun: { id: 94, run_number: 6, conclusion: 'failure',
    pull_requests: [{ number: 999, base: { sha: base }, head: { sha: head } }],
  } }));
  assert.equal(r.status, 'ready-for-maintainer-review');
  const outsider = await audit(fixture({ changed: p => ({ ...p, head: { ...p.head, repo: { full_name: 'someone/fork' } } }) }));
  assert.equal(outsider.blockers[0].id, 'wrong-or-stale-source');
});
test('GitHub reader sends GET, forbids redirects and never echoes the token in failures', async () => {
  const reader = githubReader({ token: 'secret-example', fetchImpl: async (url, options) => {
    assert.match(url, /^https:\/\/api\.github\.com\/repos\/tggm803sc\/tggm\//);
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    return { ok: false, status: 403 };
  } });
  await assert.rejects(() => reader('/pulls/427'), error => error.message.includes('403') && !error.message.includes('secret-example'));
});
