/**
 * TGG Auto Suite 2027 - branch ownership guard.
 * Reuses the operation allowlist and owner gates from TGG AUTOPILOT V1.
 * Kilo lanes (kilo/*) are read-only for every other owner.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ALLOWED_OPERATIONS, OWNER_GATES} from '../tgg-autopilot/v1/policy.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const OWNERSHIP_FILE = path.join(HERE, 'branch-ownership.json');
const READ_ONLY_OPERATIONS = new Set(['watch', 'diagnose', 'verify', 'report']);
const BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/;

export function loadOwnership(file = OWNERSHIP_FILE) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function matches(pattern, branch) {
  if (pattern.endsWith('/*')) return branch.startsWith(pattern.slice(0, -1));
  if (pattern.endsWith('/')) return branch.startsWith(pattern);
  return branch === pattern;
}

export function ownerOfBranch(branch, registry = loadOwnership()) {
  const name = String(branch || '');
  if (!BRANCH_RE.test(name) || name.includes('..') || name.includes('//')) throw new Error('invalid_branch_name');
  if ((registry.protectedBranches || []).some((p) => matches(p, name))) {
    return {branch: name, owner: 'protected', protected: true, shared: false, editableByWriter: false};
  }
  if (name === registry.writerBranch) {
    return {branch: name, owner: registry.writerOwner || 'freebuff', protected: false, shared: false};
  }
  for (const entry of registry.owners || []) {
    if ((entry.prefixes || []).some((p) => matches(p, name))) {
      return {branch: name, owner: entry.owner, protected: false, shared: false};
    }
  }
  if ((registry.sharedPrefixes || []).some((p) => matches(p, name))) {
    return {branch: name, owner: 'shared', protected: false, shared: true};
  }
  return {branch: name, owner: 'unclaimed', protected: false, shared: false};
}

export function assertOperationAllowed(operation) {
  if (OWNER_GATES.includes(operation)) throw new Error('owner_gate_forbidden:' + operation);
  if (!ALLOWED_OPERATIONS.includes(operation)) throw new Error('operation_forbidden');
  return operation;
}

export function assertCanEdit({branch, actor, action = 'edit', registry = loadOwnership()}) {
  if (!actor || typeof actor !== 'string') throw new Error('actor_required');
  if (action !== 'edit') assertOperationAllowed(action);
  const info = ownerOfBranch(branch, registry);
  if (action === 'edit') {
    if (info.protected) throw new Error('protected_branch_readonly');
    if (info.owner !== actor) throw new Error('branch_owned_by_' + info.owner);
    return {...info, actor, action, writesAllowed: true};
  }
  if (READ_ONLY_OPERATIONS.has(action)) {
    return {...info, actor, action, writesAllowed: false};
  }
  // propose-repair and other non-edit write-shaped operations stay read-only.
  if (info.protected) throw new Error('protected_branch_readonly');
  if (info.owner !== actor) throw new Error('branch_owned_by_' + info.owner);
  return {...info, actor, action, writesAllowed: false, ownerApprovalGranted: false};
}

export function assertWriterBranch(branch, registry = loadOwnership(), actor = registry.writerOwner || 'freebuff') {
  if (branch !== registry.writerBranch) throw new Error('writer_branch_not_owned');
  return assertCanEdit({branch, actor, action: 'edit', registry});
}

export function summarizeBranches(branches, registry = loadOwnership(), actor = registry.writerOwner || 'freebuff') {
  const byOwner = {};
  const kiloBranches = [];
  const writerBranchPresent = branches.includes(registry.writerBranch);
  let protectedCount = 0;
  for (const name of branches) {
    let info;
    try {
      info = ownerOfBranch(name, registry);
    } catch {
      continue;
    }
    byOwner[info.owner] = (byOwner[info.owner] || 0) + 1;
    if (info.owner === 'kilo') kiloBranches.push(name);
    if (info.protected) protectedCount += 1;
  }
  return {
    total: branches.length,
    byOwner,
    kiloBranchCount: kiloBranches.length,
    kiloBranches,
    writerBranch: registry.writerBranch,
    writerBranchPresent,
    protectedBranchCount: protectedCount,
    writerCanEditKilo: false,
    actor,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const registry = loadOwnership();
  try {
    const check = assertWriterBranch(registry.writerBranch, registry);
    console.log(JSON.stringify({ok: true, writerBranch: check.branch, owner: check.owner, writesAllowed: check.writesAllowed}, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ok: false, error: String(error.message || error)}, null, 2));
    process.exitCode = 1;
  }
}
