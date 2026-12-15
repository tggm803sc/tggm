import { filterDraftEvidence } from './draft-evidence-filter.mjs';
import { classifyDraftCheck } from './test-failure-triage.mjs';
import { CONTROL_REPO } from './policy.mjs';

const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const prNumber = n => Number.isSafeInteger(n) && n > 0;
const token = s => typeof s === 'string' && /^[A-Za-z0-9._ -]{1,100}$/.test(s);
function latestRequiredRetryCheck(checks, head, required) {
  const candidates=checks.filter(c=>c?.head===head && c.name===required.name && c.appId===required.appId);
  if (!candidates.length || candidates.some(c=>!Number.isFinite(Date.parse(c.updatedAt)))) return null;
  candidates.sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt));
  if (candidates.length>1 && Date.parse(candidates[0].updatedAt)===Date.parse(candidates[1].updatedAt)) return null;
  return candidates[0];
}
const rows = a => Array.isArray(a) && a.length <= 200;
const plan = (number, head, decision, reasons = [], extra = {}) => ({
  number, head, decision, reasons, ...extra, canApprove: false, canMerge: false, canPublish: false,
});

// An owner-configured allowlist and a trusted read snapshot feed the existing
// policy modules. This worker returns suggestions; it has no write credentials.
export function planReleaseWork({ queue, snapshots, mergeReceipts = [], claimedRetries = [] } = {}) {
  if (![queue, snapshots, mergeReceipts, claimedRetries].every(rows) ||
      queue.some(q => !q || !prNumber(q.number)) ||
      new Set(queue.map(q => q.number)).size !== queue.length) {
    return { plans: [], next: null, status: 'invalid_snapshot' };
  }
  const plans = queue.map(q => {
    const { number, head } = q;
    const result = (decision, reasons, extra) => plan(number, sha(head) ? head : null, decision, reasons, extra);
    if (q.paused === true) return result('held', ['paused']);
    if (!sha(head) || !sha(q.testedBase) || !rows(q.dependencies ?? []) ||
        (q.dependencies ?? []).some(dep => !dep || !prNumber(dep.number) || !sha(dep.head) || dep.number === number)) return result('held', ['pinned_policy_missing']);

    const matches = snapshots.filter(s => s?.pr?.number === number && s.pr.repo === CONTROL_REPO);
    if (matches.length !== 1) return result('held', ['trusted_snapshot_missing_or_ambiguous']);
    const s = matches[0], { pr } = s;
    if (pr.head !== head) return result('held', ['head_changed']);
    if (pr.state !== 'open' || s.currentBase !== q.testedBase || pr.testedBase !== q.testedBase) return result('held', ['base_or_state_changed']);
    const unmet = (q.dependencies ?? []).filter(dep => {
      const proofs = mergeReceipts.filter(r => r?.number === dep.number && r.repo === CONTROL_REPO && r.branch === 'main');
      return proofs.length !== 1 || proofs[0].mergedHead !== dep.head || proofs[0].verified !== true;
    });
    if (unmet.length) return result('held', ['dependency_not_merged'], { dependencyNumbers: unmet.map(x => x.number) });

    const evidence = filterDraftEvidence({ expectedHead: head, pr, policy: q.releasePolicy, checks: s.checks, artifacts: s.artifacts, reviews: s.reviews });
    const reasons = [...new Set(evidence.blockers.map(x => x.reason))];
    if (q.intendedPublic !== true) return result('held', ['not_an_intended_public_release', ...reasons]);
    if (evidence.status === 'evidence_complete') {
      return pr.isDraft ? result('review_ready', ['still_draft']) : result('handoff_ready', []);
    }
    const f = s.failure;
    const required = q.releasePolicy?.checks?.find?.(c => c?.name === q.retryWorkflow);
    const retryCheck = required && Array.isArray(s.checks) ? latestRequiredRetryCheck(s.checks, head, required) : null;
    if (reasons.includes('setup_failed') && !reasons.some(r => ['test_failed', 'check_not_successful', 'run_pending', 'missing_run', 'ambiguous_run', 'artifact_quota'].includes(r)) &&
        pr.isDraft === true && f?.run?.head === head && f.run.workflow === q.retryWorkflow &&
        rows(f.failedJobs) && f.failedJobs.length === 1 && token(f.failedJobs[0]?.name) &&
        Number.isSafeInteger(f.run.id) && f.run.id > 0 && retryCheck?.runId === f.run.id &&
        retryCheck.status === 'completed' && retryCheck.conclusion === 'failure' &&
        retryCheck.verifiedFailureKind === 'runner_setup') {
      const job = f.failedJobs[0];
      const key = JSON.stringify([CONTROL_REPO, number, head, q.retryWorkflow, job.name]);
      const exact = classifyDraftCheck({ pr, run: f.run, failedJobs: f.failedJobs, prior: { sameJobRetry: claimedRetries.includes(key) } });
      if (exact.kind === 'retry-failed-job-once' && Number.isSafeInteger(Number(exact.jobId)) && Number(exact.jobId) > 0) {
        return result('retry_candidate', reasons, { retryKey: key, jobId: Number(exact.jobId) });
      }
      if (claimedRetries.includes(key)) return result('held', [...reasons, 'retry_budget_used']);
    }
    return result('held', reasons);
  });
  // A blocked item does not stop work on an independent one.
  const next = plans.find(p => ['retry_candidate', 'review_ready', 'handoff_ready'].includes(p.decision)) ?? null;
  return { plans, next, status: 'read_only' };
}
