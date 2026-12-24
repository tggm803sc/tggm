import test from 'node:test';
import assert from 'node:assert/strict';
import {loadOwnership, ownerOfBranch, assertCanEdit, assertWriterBranch, assertOperationAllowed, summarizeBranches} from '../ownership.mjs';

const registry = loadOwnership();

test('kilo branches are owned by kilo and read-only for freebuff', () => {
  const info = ownerOfBranch('kilo/tgg-world-2027-parallel', registry);
  assert.equal(info.owner, 'kilo');
  assert.equal(info.protected, false);
  assert.throws(() => assertCanEdit({branch: 'kilo/tgg-world-2027-parallel', actor: 'freebuff', action: 'edit', registry}), /branch_owned_by_kilo/);
  const owned = assertCanEdit({branch: 'kilo/tgg-world-2027-parallel', actor: 'kilo', action: 'edit', registry});
  assert.equal(owned.writesAllowed, true);
});

test('foreign branches allow read, diagnose, verify and report only', () => {
  for (const action of ['watch', 'diagnose', 'verify', 'report']) {
    const result = assertCanEdit({branch: 'kilo/tgg-flow-phase4-autonomous-coordination', actor: 'freebuff', action, registry});
    assert.equal(result.writesAllowed, false);
  }
  assert.throws(() => assertCanEdit({branch: 'kilo/tgg-world-2027-parallel', actor: 'freebuff', action: 'propose-repair', registry}), /branch_owned_by_kilo/);
});

test('protected branches are never writable', () => {
  for (const branch of ['main', 'master', 'release/v1', 'prod/live']) {
    const info = ownerOfBranch(branch, registry);
    assert.equal(info.protected, true);
    assert.throws(() => assertCanEdit({branch, actor: 'freebuff', action: 'edit', registry}), /protected_branch_readonly/);
  }
});

test('owner gates, unknown operations and invalid branch names are rejected', () => {
  assert.throws(() => assertOperationAllowed('merge'), /owner_gate_forbidden/);
  assert.throws(() => assertOperationAllowed('deploy'), /owner_gate_forbidden/);
  assert.throws(() => assertOperationAllowed('publish'), /owner_gate_forbidden/);
  assert.throws(() => assertOperationAllowed('anything'), /operation_forbidden/);
  assert.throws(() => ownerOfBranch('bad branch name', registry), /invalid_branch_name/);
  assert.throws(() => ownerOfBranch('../main', registry), /invalid_branch_name/);
});

test('writer branch is owned by freebuff and other freebuff branches are not the writer branch', () => {
  const ok = assertWriterBranch(registry.writerBranch, registry);
  assert.equal(ok.owner, 'freebuff');
  assert.equal(ok.writesAllowed, true);
  assert.throws(() => assertWriterBranch('freebuff/other', registry), /writer_branch_not_owned/);
  assert.throws(() => assertWriterBranch('kilo/tgg-world-2027-parallel', registry), /writer_branch_not_owned/);
});

test('branch summary classifies owners without giving write access to foreign lanes', () => {
  const branches = ['main', 'kilo/tgg-world-2027-parallel', 'kilo/tgg-flow-phase4-autonomous-coordination', 'freebuff/tgg-auto-suite-2027', 'feat/new-ui', 'codex/tgg-ai-beta-autopilot-2027'];
  const summary = summarizeBranches(branches, registry);
  assert.equal(summary.total, 6);
  assert.equal(summary.byOwner.kilo, 2);
  assert.equal(summary.byOwner.freebuff, 1);
  assert.equal(summary.byOwner.protected, 1);
  assert.equal(summary.kiloBranchCount, 2);
  assert.equal(summary.kiloBranches.length, 2);
  assert.equal(summary.writerBranchPresent, true);
  assert.equal(summary.writerCanEditKilo, false);
});
