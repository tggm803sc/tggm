#!/usr/bin/env node
/**
 * Merge a pull request only after its exact head has passed every required check.
 *
 * `gh pr merge --auto` merged PR #271 at 15:27:20, one second before its checks
 * started, because the repository had no required-check gate. This script is the
 * production supervisor for that ordering:
 *
 *   1. resolve the PR, its head SHA and the required checks,
 *   2. poll until every check run on that SHA is complete,
 *   3. refuse on any failure, cancellation, skipped required check or timeout,
 *   4. re-read the head immediately before merging and abort if it moved,
 *   5. merge with --squash (never --auto) and confirm the merge commit.
 *
 * Usage:
 *   node scripts/merge-when-green.mjs <pr-number> [--required "name"]... [--timeout 2700]
 *
 * Defaults to requiring the World application check, because that is the suite a
 * World change has to pass. Additional `--required` names are additive.
 */
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const pr = args.find((value) => /^\d+$/.test(value));
if (!pr) {
  console.error('usage: merge-when-green.mjs <pr-number> [--required "check name"]... [--timeout seconds]');
  process.exit(2);
}
const required = ['Test, build and prove the bundle'];
const timeoutIndex = args.indexOf('--timeout');
const timeoutSeconds = timeoutIndex >= 0 ? Number(args[timeoutIndex + 1]) || 2700 : 2700;
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--required' && args[i + 1]) required.push(args[i + 1]);
}

const gh = (argv) => execFileSync('gh', argv, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const json = (argv) => JSON.parse(gh(argv));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function view(fields) {
  return json(['pr', 'view', pr, '--json', fields]);
}

function die(message) {
  console.error(`MERGE BLOCKED: ${message}`);
  process.exit(1);
}

const initial = view('number,state,isDraft,headRefOid,headRefName,baseRefName,mergedAt');
if (initial.mergedAt) die(`PR #${pr} is already merged at ${initial.mergedAt}`);
if (initial.state !== 'OPEN') die(`PR #${pr} is ${initial.state}`);
if (initial.isDraft) die(`PR #${pr} is a draft`);
const head = initial.headRefOid;
console.log(`PR #${pr} · ${initial.headRefName} → ${initial.baseRefName} · head ${head}`);
console.log(`Required checks: ${required.join(', ')}`);

const started = Date.now();
let checks = [];
for (;;) {
  checks = json(['pr', 'checks', pr, '--json', 'name,state,bucket,link']);
  const failed = checks.filter((check) => ['fail', 'cancel'].includes(check.bucket));
  if (failed.length) {
    die(`failing checks on ${head}: ${failed.map((check) => `${check.name} (${check.state})`).join('; ')}`);
  }
  const pending = checks.filter((check) => check.bucket === 'pending');
  const seen = new Set(checks.map((check) => check.name));
  const missing = required.filter((name) => !seen.has(name));
  if (!pending.length && !missing.length) break;
  if (Date.now() - started > timeoutSeconds * 1000) {
    die(`timed out after ${timeoutSeconds}s waiting on ${[...pending.map((check) => check.name), ...missing].join(', ')}`);
  }
  const waiting = [...pending.map((check) => check.name), ...missing.map((name) => `${name} (not reported)`)];
  console.log(`waiting · ${waiting.join(', ')}`);
  await sleep(15000);
}

for (const name of required) {
  const check = checks.find((row) => row.name === name);
  if (!check) die(`required check "${name}" never reported on ${head}`);
  if (check.bucket === 'skipping') die(`required check "${name}" was skipped on ${head}`);
  if (check.bucket !== 'pass') die(`required check "${name}" is ${check.state} on ${head}`);
}

// The head must not have moved since the checks were read, and the merge must be
// the one GitHub will actually perform.
const beforeMerge = view('headRefOid,state,mergeable,mergeStateStatus,mergedAt');
if (beforeMerge.mergedAt) die(`PR #${pr} was merged by someone else before the gate completed`);
if (beforeMerge.headRefOid !== head) die(`head moved ${head} → ${beforeMerge.headRefOid}; checks are stale`);
if (beforeMerge.state !== 'OPEN') die(`PR #${pr} is ${beforeMerge.state}`);
if (beforeMerge.mergeable === 'CONFLICTING') die('the pull request has conflicts');

console.log('all required checks passed on the exact head; merging');
gh(['pr', 'merge', pr, '--squash', '--delete-branch']);

const merged = view('mergedAt,mergeCommit,headRefOid');
if (!merged.mergedAt) die('the merge command returned but GitHub does not report the PR as merged');
if (merged.headRefOid !== head) die(`merged head ${merged.headRefOid} is not the verified head ${head}`);
console.log(`MERGED #${pr} · ${merged.mergeCommit?.oid || 'squash'} · head ${head} · ${merged.mergedAt}`);
