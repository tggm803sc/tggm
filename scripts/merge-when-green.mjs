#!/usr/bin/env node
/**
 * Exact-head TGG World release gate. Caller must separately approve that SHA.
 * This helper never bypasses GitHub, enables auto-merge or deletes a branch.
 *
 * node scripts/merge-when-green.mjs PR --approved-head SHA [--required CHECK]... [--timeout SECONDS] [--report-only]
 */
import { execFileSync } from 'node:child_process';

const repo = 'tggm803sc/tggm';
const shaPattern = /^[a-f0-9]{40}$/;
const label = (value) => typeof value === 'string' && value.trim() === value &&
  value.length > 0 && value.length <= 200 && !/[\x00-\x1f\x7f]/.test(value);
const die = (reason) => { console.error('MERGE BLOCKED: ' + reason); process.exit(1); };
const args = process.argv.slice(2);
const pr = args.shift();
const required = new Set(['Test, build and prove the bundle']);
let seconds = 2700;
let approved;
let seenTimeout = false;
let reportOnly = false;
if (!/^[1-9][0-9]{0,8}$/.test(pr || '')) die('pass the pull request number first');
while (args.length) {
  const flag = args.shift();
  if (flag === '--report-only' && !reportOnly) { reportOnly = true; continue; }
  const value = args.shift();
  if (flag === '--approved-head' && !approved && shaPattern.test(value || '')) approved = value;
  else if (flag === '--required' && label(value) && !value.startsWith('--')) required.add(value);
  else if (flag === '--timeout' && !seenTimeout && /^[1-9][0-9]{0,3}$/.test(value || '') && Number(value) <= 7200) {
    seconds = Number(value); seenTimeout = true;
  } else die('invalid, missing or repeated option');
}
if (!approved) die('explicit --approved-head with the already-approved full SHA is required');

function gh(argv) {
  try {
    return execFileSync('gh', argv, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 45000 });
  } catch {
    // Do not echo provider stderr, which can contain workspace or credential details.
    die('GitHub command unavailable or rejected; no further action');
  }
}
function json(argv) {
  try { return JSON.parse(gh(argv)); }
  catch { die('malformed GitHub response'); }
}
function view(fields) {
  return json(['pr', 'view', pr, '--repo', repo, '--json', fields]);
}
function exactState(fields = '') {
  const row = view('number,headRefOid,state,isDraft,baseRefName,mergedAt,reviewDecision' + fields);
  if (row?.number !== Number(pr) || row.baseRefName !== 'main') die('PR or target branch not verified');
  if (row.headRefOid !== approved) die('PR head changed or does not match approval');
  if (row.state !== 'OPEN' || row.isDraft !== false || row.mergedAt !== null) die('PR is not open and ready for review');
  if (row.reviewDecision !== 'APPROVED' && row.reviewDecision !== '') die('GitHub review missing, blocked or unknown');
  return row;
}

const completed = new Set(['success','failure','cancelled','timed_out','action_required','skipped','neutral','stale','startup_failure']);
function pages(endpoint, field, parse) {
  const data = json(['api', '--method', 'GET', '--paginate', '--slurp', 'repos/' + repo + '/commits/' + approved + endpoint + '?per_page=100']);
  if (!Array.isArray(data) || !data.length) die('malformed exact-head check pages');
  const count = data[0]?.total_count;
  if (!Number.isSafeInteger(count) || count < 0) die('invalid exact-head check count');
  const ids = new Set();
  const rows = [];
  for (const page of data) {
    if (page?.total_count !== count || !Array.isArray(page[field]) ||
        (field === 'statuses' && page.sha !== approved)) die('inconsistent exact-head check pages');
    for (const item of page[field]) {
      if (!Number.isSafeInteger(item?.id) || item.id <= 0 || ids.has(item.id)) die('ambiguous GitHub check records');
      ids.add(item.id);
      rows.push(parse(item));
    }
  }
  if (rows.length !== count) die('incomplete exact-head check pages');
  return rows;
}

function exactChecks() {
  const checks = pages('/check-runs', 'check_runs', (item) => {
    if (item.head_sha !== approved || !label(item.name)) die('check does not belong to the approved head');
    if (item.status === 'completed' && completed.has(item.conclusion)) return { name:item.name, state:item.conclusion };
    if (['queued','in_progress','requested','waiting','pending'].includes(item.status) && item.conclusion === null)
      return { name:item.name, state:'pending' };
    die('unknown check state');
  });
  return [...checks,...pages('/status', 'statuses', (item) => {
    if (!label(item.context) || !['error','failure','pending','success'].includes(item.state)) die('unknown commit status');
    return { name:item.context,state:item.state };
  })];
}

exactState();
const deadline = Date.now() + seconds * 1000;
for (;;) {
  if (Date.now() >= deadline) die('timed out waiting for exact approved-head checks');
  exactState();
  const rows = exactChecks();
  const wait = new Set();
  for (const row of rows) {
    if (['failure','error','cancelled','timed_out','action_required','stale','startup_failure'].includes(row.state))
      die('one or more checks failed or cannot be relied on');
    if (row.state === 'pending') wait.add(row.name);
  }
  for (const name of required) {
    const matches = rows.filter((row) => row.name === name);
    if (matches.length > 1) die('required check name is ambiguous');
    if (!matches.length || matches[0].state === 'pending') wait.add(name);
    else if (matches[0].state !== 'success') die('required check did not succeed');
  }
  if (Date.now() >= deadline) die('timed out waiting for exact approved-head checks');
  if (!wait.size) break;
  await new Promise((done) => setTimeout(done, Math.min(15000, Math.max(1, deadline - Date.now()))));
}

const last = exactState(',mergeable,mergeStateStatus');
if (last.mergeable !== 'MERGEABLE' || last.mergeStateStatus !== 'CLEAN') die('GitHub does not report a clean, mergeable PR');
if (Date.now() >= deadline) die('release approval window expired');
if (reportOnly) {
  // This receipt is informational. It does not grant release authority or
  // cover device/signoff gates outside the independently supplied checks.
  console.log(JSON.stringify({
    status:'github-gates-passed', repo, pr:Number(pr), target:'main',
    head:approved, required:[...required], review:last.reviewDecision || 'not-reported',
    observedAt:new Date().toISOString(), authorizedToRelease:false, merged:false, published:false,
  }));
  process.exit(0);
}
gh(['pr','merge',pr,'--repo',repo,'--squash','--match-head-commit',approved]);
const merged = view('number,mergedAt,mergeCommit,headRefOid,state');
if (merged?.number !== Number(pr) || merged.headRefOid !== approved || merged.state !== 'MERGED' ||
    typeof merged.mergedAt !== 'string' || !Number.isFinite(Date.parse(merged.mergedAt)) ||
    !shaPattern.test(merged.mergeCommit?.oid || '')) die('GitHub did not confirm the exact merged result');
console.log('MERGED #' + pr + ' on approved head ' + approved + ' as ' + merged.mergeCommit.oid);
