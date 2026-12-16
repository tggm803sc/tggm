import { pathToFileURL } from 'node:url';

const repo = 'tggm803sc/tggm';
const repoId = 1388398924;
const pr = 720;
const head = '2a4b0c7cfcb257f8a8695d99147adc6f859efea6';
const base = '99f889ef8bc4efad054c135c2e055f2579e131e0';
const trial = '894e5b5aa45edd7d2e23469915fc227bb06ac2bb';
const pagesRoot = 'https://tggm803sc.github.io/tggm/';
const page = pagesRoot + 'world/';
const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const when = value => typeof value === 'string' && value.length <= 30 ? Date.parse(value) : NaN;
const link = 'https://github.com/' + repo;
const api = 'https://api.github.com/repos/' + repo;
export const candidate = Object.freeze({repo, pr, head, base, trial, page, pagesRoot});
export const workflows = Object.freeze([
  [455061644,'Main-menu playlist'], [436121102,'FLOW Regression'], [443377167,'Live Preview'],
  [443380123,'Server Verification'], [367521107,'Framework Build Automation'], [421469931,'World Pages'],
  [442191944,'World App Check'], [455311288,'Sequence 01'],
  [444931651,'World Extended Beta'], [445846045,'Cinematic Studio Acceptance'], [450799365,'Opening Chapter QA'],
].map(Object.freeze));
const [sequenceWorkflow, sequenceRun, sequenceJob, sequenceArtifact] = [455311288,49607005106,152765594749,16911284153];
const artifactDigest = 'sha256:85402dc4e90d9c45dd2768354435a71523b48e100a3abe885263934961ca1915';
const trustedPR = p => p?.number === pr && p.head?.repo?.id === repoId && p.base?.repo?.id === repoId
  && p.base?.ref === 'main' && p.head.sha === head
  && Number.isSafeInteger(p.user?.id) && typeof p.merged === 'boolean';
const completed = item => item?.status === 'completed' && item.conclusion === 'success';
const step = (j, name) => j.steps?.filter(x => x.name === name).length === 1 && completed(j.steps.find(x => x.name === name));
const authIdentity = (who, allow) => who && Array.isArray(allow) && allow.some(x => x.id === who.id && x.login === who.login);

function reviewDecision(p, reviews, policy) {
  if (!trustedPR(p) || !Array.isArray(reviews)) return false;
  const seen = new Set();
  const latest = new Map();
  for (const r of reviews) {
    if (!r || r.user?.type !== 'User' || r.user.id === p.user.id ||
        !authIdentity(r.user, policy.reviewers) || !['APPROVED','CHANGES_REQUESTED','DISMISSED'].includes(r.state)) continue;
    if (!Number.isSafeInteger(r.id) || !Number.isFinite(when(r.submitted_at)) || seen.has(r.id)) return false;
    seen.add(r.id);
    const old = latest.get(r.user.id);
    if (!old || when(old.submitted_at) < when(r.submitted_at) ||
        (old.submitted_at === r.submitted_at && old.id < r.id)) latest.set(r.user.id, r);
  }
  const current = [...latest.values()];
  return current.some(x => x.state === 'APPROVED' && x.commit_id === head) &&
    !current.some(x => x.state === 'CHANGES_REQUESTED');
}

// All arguments below are an internal adapter boundary, never end-user input or PR prose.
// The shipped CLI pins its GitHub GET adapter and leaves the privileged receipt adapters unwired.
export function decision(evidence, policy = {}, {now = Date.now()} = {}) {
  const p = evidence.pull;
  const bound = trustedPR(p);
  const exact = bound && (p.merged || (p.base.sha === base && p.merge_commit_sha === trial));
  const selected = workflows.map(([id, label]) => {
    const runs = Array.isArray(evidence.runs) ? evidence.runs.filter(r => r.workflow_id === id &&
      r.head_sha === head && r.event === 'pull_request' && r.repository?.id === repoId &&
      r.head_repository?.id === repoId && Number.isSafeInteger(r.id) && Number.isSafeInteger(r.run_attempt)) : [];
    runs.sort((a,b) => b.id - a.id || b.run_attempt - a.run_attempt);
    const r = runs[0];
    const ambiguous = r && runs.filter(q => q.id === r.id && q.run_attempt === r.run_attempt).length !== 1;
    return {id,label,passed:!!r && !ambiguous && completed(r),
      state: ambiguous ? 'ambiguous' : (r?.conclusion ?? r?.status ?? 'missing'),
      runId: r?.id ?? null, attempt: r?.run_attempt ?? null,
      url: r ? link + '/actions/runs/' + r.id : null};
  });
  const sr = selected.find(r => r.id === sequenceWorkflow);
  const j = evidence.replayJob;
  const a = evidence.replayArtifact;
  const parents = evidence.trialCommit?.parents?.map?.(x => x.sha);
  const replay = !!(exact && sr.passed && sr.runId === sequenceRun &&
    evidence.trialCommit?.sha === trial && Array.isArray(parents) && parents.length === 2 &&
    parents[0] === base && parents[1] === head &&
    j?.id === sequenceJob && j.run_id === sequenceRun && j.run_attempt === sr.attempt &&
    j.head_sha === head && j.name === 'studio-808-touch' && completed(j) &&
    step(j, 'Play Chester to Studio 808, save Maya’s session, and Continue') &&
    step(j, 'Run actions/upload-artifact@v4') &&
    a?.id === sequenceArtifact && a.name === 'tgg-sequence01-studio-808-' + trial &&
    a.expired === false && now < when(a.expires_at) && a.digest === artifactDigest &&
    a.workflow_run?.id === sequenceRun && a.workflow_run.head_sha === head &&
    a.workflow_run.repository_id === repoId && a.workflow_run.head_repository_id === repoId);
  const verified = exact && selected.every(r => r.passed) && replay;
  const reviewed = reviewDecision(p, evidence.reviews, policy);
  const command = evidence.shipCommand;
  const commanded = !!(command?.source === 'authenticated-owner-command' &&
    command.text === 'Ship #720 ' + head && command.repo === repo && command.pr === pr &&
    command.head === head && authIdentity(command.actor, policy.owners) &&
    typeof command.receiptId === 'string' && command.receiptId.length > 0 &&
    when(command.at) <= now && command.revoked === false);
  const m = evidence.protectedMerge;
  const merged = !!(bound && p.merged && sha(p.merge_commit_sha) && p.merge_commit_sha !== trial && Number.isFinite(when(p.merged_at)));
  const protectedMerged = !!(merged && m?.source === 'github-protected-main' && m.protectionEnforced === true &&
    m.repo === repo && m.pr === pr && m.head === head && m.commit === p.merge_commit_sha &&
    m.mergedAt === p.merged_at && typeof m.receiptId === 'string' && !!m.receiptId);
  const d = evidence.publication;
  const published = !!(protectedMerged && d?.source === 'github-pages-deployment' && d.repo === repo &&
    d.commit === m.commit && d.environment === 'github-pages' && d.url === pagesRoot && d.status === 'success' &&
    Number.isSafeInteger(d.deploymentId) && d.deploymentId > 0 &&
    Number.isSafeInteger(d.runId) && d.runId > 0 && when(d.at) >= when(p.merged_at) && when(d.at) <= now);
  const s = evidence.publicSmoke;
  const live = !!(published && s?.source === 'independent-public-build-smoke' &&
    authIdentity(s.verifier, policy.smokeVerifiers) && s.commit === m.commit &&
    s.url === page && s.independent === true && s.httpStatus === 200 && s.bootSmoke === 'passed' &&
    s.observedBuild === m.commit && s.observedWorkflow === 'tgg-world-pages' &&
    s.observedRun === String(d.runId) && typeof s.receiptId === 'string' && !!s.receiptId &&
    when(s.at) >= when(d.at) && when(s.at) <= now && now - when(s.at) <= 15 * 60 * 1000);
  return {
    schema: 'tgg.autonext.ship.v1', candidate, readOnly: true,
    verified: {status: verified ? 'VERIFIED' : 'HOLD', exactHead: exact,
      passed: selected.filter(r => r.passed).length, required: workflows.length, workflows: selected,
      replay: {passed: replay, job: link + '/actions/runs/' + sequenceRun + '/job/' + sequenceJob,
        artifact: link + '/actions/runs/' + sequenceRun + '/artifacts/' + sequenceArtifact, trial}},
    approval: {status: reviewed && commanded ? 'APPROVED TO SHIP' : 'HOLD', independentReview: reviewed,
      exactOwnerCommand: commanded},
    actual: {status: live ? 'LIVE' : merged ? 'MERGED, NOT LIVE VERIFIED' : bound ? 'NOT MERGED / NOT LIVE' : 'NOT ESTABLISHED',
      merged, protectedMerge: protectedMerged, publication: published, publicSmoke: live},
    next: merged && !live ? 'Verify protected merge, publication and actual public build identity independently.' :
      live ? 'Public identity and smoke verified.' : !verified ? 'Resolve exact-head verification gaps.' :
      !reviewed ? 'Obtain a current exact-head review from an independently authorized human.' :
      !commanded ? 'Record the exact owner Ship command through an authenticated channel.' :
      'Read-only decision complete. Protected merge is a separate human-controlled step.',
  };
}

export async function githubGet(path, request = fetch) {
  if (!/^[a-z0-9/?&=_.-]+$/i.test(path) || path.includes('..')) throw Error('Invalid internal GitHub evidence path');
  const response = await request(api + '/' + path, {method:'GET', redirect:'error',
    headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}, signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw Error('GitHub HTTP ' + response.status);
  return {body:await response.json(), more:/rel="next"/.test(response.headers.get('link') ?? '')};
}
export async function collect(get = githubGet) {
  const partial = {};
  const gaps = [];
  const one = async (field, path) => {
    try { partial[field] = (await get(path)).body; }
    catch { gaps.push(field); }
  };
  const many = async (field, path, extract) => {
    try {
      const complete = [];
      for (let n=1; n<=10; n++) {
        const x = await get(path + (path.includes('?') ? '&' : '?') + 'per_page=100&page=' + n);
        const entries = extract(x.body);
        if (!Array.isArray(entries)) throw Error('Unexpected GitHub response shape');
        complete.push(...entries);
        if (!x.more) { partial[field] = complete; return; }
      }
      throw Error('Evidence paging limit');
    } catch { gaps.push(field); }
  };
  await Promise.all([
    one('pull','pulls/' + pr),
    many('runs','actions/runs?event=pull_request&head_sha=' + head,x=>x.workflow_runs),
    many('reviews','pulls/' + pr + '/reviews',x=>x),
    one('replayJob','actions/jobs/' + sequenceJob),
    one('replayArtifact','actions/artifacts/' + sequenceArtifact),
    one('trialCommit','commits/' + trial),
  ]);
  return {evidence:partial, unavailable:gaps.sort()};
}

export function card(report) {
  const v=report.verified, a=report.approval, l=report.actual;
  const lines = [
    'TGG Ship — Auto Next final gate, read only',
    '#' + pr + ' ' + head,
    'Verified: ' + v.status + ', ' + v.passed + '/' + v.required + ' required workflows; Sequence 01 ' + (v.replay.passed?'passed':'not established'),
    'Sequence 01: ' + v.replay.job,
    'Approved to ship: ' + a.status + ' (review ' + (a.independentReview?'recorded':'not verified') + ', exact owner command ' + (a.exactOwnerCommand?'recorded':'not verified') + ')',
    'Actually live: ' + l.status,
    'Next: ' + report.next,
  ];
  if (report.unavailable?.length) lines.push('Evidence unavailable: ' + report.unavailable.join(', '));
  return lines.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--json')) {
    console.error('Usage: node scripts/tgg-ship.mjs [--json] (pinned #720; no input receipts or write commands)');
    process.exitCode = 2;
  } else {
    const {evidence, unavailable} = await collect();
    // No authenticated owner command, policy, merge or external smoke wired in the read-only draft.
    const report = {...decision(evidence), unavailable};
    console.log(args.includes('--json') ? JSON.stringify(report,null,2) : card(report));
    // Verified is not approval. Never return pretend shipping success to an automation.
    process.exitCode = report.actual.publicSmoke ? 0 : 1;
  }
}
