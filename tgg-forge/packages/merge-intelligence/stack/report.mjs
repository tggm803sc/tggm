const sha = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
const repo = value => typeof value === 'string' && /^[\w.-]+\/[\w.-]+$/.test(value);
const ref = value => typeof value === 'string' && /^[A-Za-z0-9_.\/-]{1,200}$/.test(value);
const checkName = value => typeof value === 'string' && value.length > 0 && value.length <= 160 && !/[\u0000-\u001f\u007f]/u.test(value);
const need = (value, message) => { if (!value) throw new Error(message); };

export function inspectStack(input) {
  need(input?.schema === 'tgg.pr-stack.v1', 'Unsupported snapshot schema.');
  need(repo(input.repository) && ref(input.trunk?.branch) && sha(input.trunk?.sha), 'Invalid repository or trunk.');
  need(Array.isArray(input.layers) && input.layers.length > 0 && input.layers.length <= 100, 'Provide 1–100 pull requests.');
  const byBase = new Map(), heads = new Set(), numbers = new Set();
  const sameRepo = name => repo(name) && name.toLowerCase() === input.repository.toLowerCase();

  for (const p of input.layers) {
    need(Number.isSafeInteger(p?.number) && p.number > 0 && !numbers.has(p.number), 'Invalid or duplicate pull request number.');
    need(sameRepo(p.headRepo) && sameRepo(p.baseRepo), 'Cross-repository layers are not supported.');
    need(ref(p.head) && ref(p.base) && p.head !== p.base && p.head !== input.trunk.branch &&
      sha(p.headSha) && sha(p.baseSha), 'Invalid branch or revision.');
    need(!heads.has(p.head) && !byBase.has(p.base), 'Duplicate or branching chain; provide one linear stack.');
    need(typeof p.draft === 'boolean' && ['open', 'closed', 'merged'].includes(p.state), 'Unknown pull request state.');
    need(Array.isArray(p.requiredChecks) && p.requiredChecks.length <= 100 && p.requiredChecks.every(checkName) &&
      new Set(p.requiredChecks).size === p.requiredChecks.length, 'Invalid required check list.');
    need(Array.isArray(p.checks) && p.checks.length <= 400 && p.checks.every(c => c && checkName(c.name) &&
      sha(c.headSha) && sha(c.baseSha) && ['pass','fail','pending','skipped','neutral','cancelled'].includes(c.status)), 'Invalid check evidence.');
    need(['approved','required','changes_requested','unknown'].includes(p.review?.state), 'Unknown review state.');
    if (p.review.state === 'approved') need(sha(p.review.headSha), 'Approval snapshot requires an exact revision.');
    heads.add(p.head); numbers.add(p.number); byBase.set(p.base, p);
  }

  const ordered = [], seen = new Set();
  let lower = null, branch = input.trunk.branch, revision = input.trunk.sha;
  while (byBase.has(branch)) {
    const p = byBase.get(branch);
    need(!seen.has(p.number), 'Cyclic stack.');
    seen.add(p.number);
    const blockers = [];
    if (p.state !== 'open') blockers.push(p.state === 'merged' ? 'already_merged_refresh_stack' : 'closed');
    if (p.draft) blockers.push('draft');
    if (p.baseSha !== revision) blockers.push('base_revision_mismatch');
    if (!p.requiredChecks.length) blockers.push('required_checks_unspecified');
    const exact = new Map(), observedNames = new Set();
    for (const c of p.checks) {
      observedNames.add(c.name);
      if (c.headSha !== p.headSha || c.baseSha !== revision) continue;
      const matches = exact.get(c.name) ?? [];
      matches.push(c);
      exact.set(c.name, matches);
    }
    for (const name of p.requiredChecks) {
      const matches = exact.get(name) ?? [];
      if (!matches.length) blockers.push((observedNames.has(name) ? 'stale_check:' : 'missing_check:') + name);
      else if (matches.length > 1) blockers.push('ambiguous_check:' + name);
      else if (matches[0].status !== 'pass') blockers.push('check_' + matches[0].status + ':' + name);
    }
    if (p.review.state !== 'approved') blockers.push('review_' + p.review.state);
    else if (p.review.headSha !== p.headSha) blockers.push('stale_review');
    if (lower) blockers.push('lower_layer_still_targeted:#' + lower.number);
    ordered.push({ number: p.number, head: p.head, base: p.base, headSha: p.headSha,
      expectedBaseSha: revision, reportedBaseSha: p.baseSha, dependsOn: lower?.number ?? null,
      blockers, status: blockers.length ? 'blocked' : 'no_snapshot_blockers' });
    lower = p; branch = p.head; revision = p.headSha;
  }
  need(ordered.length === input.layers.length, 'Disconnected or cyclic stack; include all branches back to the trunk.');

  return { schema:'tgg.pr-stack.report.v1', repository: input.repository, trunk: input.trunk.branch,
    advisoryOnly: true, layers: ordered };
}
