// Operator review manifest only. No writes, commands, merge or approval.
import { readyJobs } from './autopilot-queue.js';

export const ASSIGNMENT_TYPE = 'assignment-draft';
const PATH_SCOPES = new Map([
  ['tggm803sc/tggm', ['world/src/', 'world/test/', 'world/docs/']],
  ['tggm803sc/tgg-os', ['gravity/', 'test/', 'docs/']],
]);
const PROTECTED = new Set(['main', 'master', 'production', 'release', 'development', 'develop']);
const BRANCH = /^(?:builder|feat|fix|work)\/[a-z0-9][a-z0-9._/-]{1,79}$/;
const PART = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const COMMIT = /^[a-f0-9]{40}$/;
const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;

function bad(message) {
  throw Object.assign(new Error(message), { status: 400 });
}

export function normalizeAssignment(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) bad('Assignment payload required');
  if (Object.keys(value).some(key => !['repo','branch','baseCommit','paths','acceptance'].includes(key))) bad('Unsupported assignment fields');
  const { repo, branch, baseCommit, paths, acceptance } = value;
  const roots = PATH_SCOPES.get(repo);
  if (!roots) bad('Assignment repository is not allowed');
  if (typeof branch !== 'string' || PROTECTED.has(branch) || !BRANCH.test(branch) ||
      branch.split('/').some(p => !PART.test(p) || p.endsWith('.lock')) || branch.includes('..') || branch.endsWith('.')) {
    bad('A non-protected working branch is required');
  }
  if (typeof baseCommit !== 'string' || !COMMIT.test(baseCommit)) bad('A full base commit SHA is required');
  if (!Array.isArray(paths) || !paths.length || paths.length > 12 || paths.some(p =>
    typeof p !== 'string' || p.length > 220 || !p.split('/').every(v => PART.test(v)) || p.includes('..') ||
    !roots.some(r => p.startsWith(r)))) bad('Use 1–12 exact allowed paths, not directories or globs');
  if (!Array.isArray(acceptance) || !acceptance.length || acceptance.length > 12 || acceptance.some(v =>
    typeof v !== 'string' || v.trim().length < 6 || v.length > 220 || /[\u0000-\u001f\u007f]/.test(v))) {
    bad('Acceptance must contain 1–12 single-line review criteria');
  }
  return { repo, branch, baseCommit, paths: [...new Set(paths)].sort(),
    acceptance: [...new Set(acceptance.map(v=>v.trim()))] };
}

export function normalizeAssignmentJob(data, operator) {
  if (!ID.test(data.id || '')) bad('Invalid assignment id');
  const requires = data.requires ?? [];
  if (!Array.isArray(requires) || requires.length > 12 || requires.some(id => typeof id !== 'string' || !ID.test(id) || id === data.id)) bad('Invalid assignment dependencies');
  return { id: data.id, type: ASSIGNMENT_TYPE, priority: Math.max(-100, Math.min(100, Math.trunc(Number(data.priority) || 0))),
    requires: [...new Set(requires)], payload: normalizeAssignment(data.payload), operator };
}

export function nextAssignment(jobs, now = Date.now()) {
  for (const job of readyJobs(jobs, now)) {
    if (job.type !== ASSIGNMENT_TYPE || job.status !== 'queued') continue;
    let scope;
    try { scope = normalizeAssignment(job.payload); } catch { continue; }
    return {
      schema: 1, id: job.id, ...scope, requires: job.requires || [],
      status: 'ready-for-operator-review',
      actions: { execute: false, write: false, merge: false, release: false },
      completionEvidence: ['commit SHA', 'changed paths', 'test results', 'acceptance results', 'review link'],
    };
  }
  return null;
}
