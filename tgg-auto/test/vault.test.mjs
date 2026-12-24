import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {appendReceipt, prepareEvidenceFile, verifyReceipt, verifyVault, listReceipts, RECEIPT_SCHEMA} from '../vault.mjs';

async function tempRoot() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'tgg-auto-vault-'));
}

async function baseReceipt(dataRoot, index) {
  const file = await prepareEvidenceFile(dataRoot, 'runs/run-' + index + '.txt', 'evidence-' + index, 'stdout');
  return appendReceipt({
    kind: 'task-run',
    status: 'passed',
    exitCode: 0,
    taskId: 'task-' + index,
    runId: 'run-' + index,
    summary: 'task ' + index + ' passed',
    command: {program: 'node', args: ['--test'], cwd: '.'},
    evidence: [file],
  }, {dataRoot});
}

test('receipts form a verified hash chain with hashed evidence files', async () => {
  const dataRoot = await tempRoot();
  const first = await baseReceipt(dataRoot, 1);
  const second = await baseReceipt(dataRoot, 2);
  assert.equal(first.schema, RECEIPT_SCHEMA);
  assert.equal(first.seq, 1);
  assert.equal(first.prevSha256, 'GENESIS');
  assert.match(first.receiptSha256, /^[a-f0-9]{64}$/);
  assert.equal(second.seq, 2);
  assert.equal(second.prevSha256, first.receiptSha256);
  const verification = await verifyVault({dataRoot});
  assert.equal(verification.ok, true);
  assert.equal(verification.count, 2);
  assert.equal(verification.head, second.receiptSha256);
  assert.deepEqual(verification.issues, []);
  assert.equal((await verifyReceipt(second, {dataRoot})).ok, true);
  const rows = await listReceipts({dataRoot});
  assert.equal(rows.length, 2);
});

test('tampering with a receipt payload is detected', async () => {
  const dataRoot = await tempRoot();
  const receipt = await baseReceipt(dataRoot, 1);
  const tampered = {...receipt, summary: 'changed after sealing'};
  const result = await verifyReceipt(tampered, {dataRoot});
  assert.equal(result.ok, false);
  assert.ok(result.issues.includes('receipt_hash_mismatch'));
  const files = await fs.readdir(path.join(dataRoot, 'vault', 'receipts'));
  const file = path.join(dataRoot, 'vault', 'receipts', files[0]);
  await fs.writeFile(file, JSON.stringify(tampered, null, 2));
  const vault = await verifyVault({dataRoot});
  assert.equal(vault.ok, false);
  assert.ok(vault.issues.some((row) => row.issue === 'receipt_hash_mismatch'));
});

test('tampered or missing evidence files are detected', async () => {
  const dataRoot = await tempRoot();
  const receipt = await baseReceipt(dataRoot, 1);
  const evidencePath = path.join(dataRoot, receipt.evidence[0].path);
  await fs.writeFile(evidencePath, 'tampered evidence');
  const changed = await verifyVault({dataRoot});
  assert.equal(changed.ok, false);
  assert.ok(changed.issues.some((row) => row.issue.startsWith('evidence_hash_mismatch')));
  await fs.rm(evidencePath);
  const missing = await verifyVault({dataRoot});
  assert.equal(missing.ok, false);
  assert.ok(missing.issues.some((row) => row.issue.startsWith('evidence_unreadable')));
});

test('a sequence gap or broken previous hash is detected', async () => {
  const dataRoot = await tempRoot();
  await baseReceipt(dataRoot, 1);
  await baseReceipt(dataRoot, 2);
  const files = (await fs.readdir(path.join(dataRoot, 'vault', 'receipts'))).sort();
  await fs.rm(path.join(dataRoot, 'vault', 'receipts', files[0]));
  const result = await verifyVault({dataRoot});
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((row) => row.issue.startsWith('seq_gap_or_duplicate')));
  assert.ok(result.issues.some((row) => row.issue === 'prev_hash_mismatch'));
});

test('receipt validation rejects inconsistent status, bad paths and non-zero passed exit', async () => {
  const dataRoot = await tempRoot();
  await assert.rejects(() => appendReceipt({kind: 'task-run', status: 'passed', exitCode: 7}, {dataRoot}), /passed_receipt_requires_zero_exit/);
  await assert.rejects(() => appendReceipt({kind: 'task-run', status: 'failed', exitCode: null}, {dataRoot}), /failed_receipt_requires_exit_code/);
  await assert.rejects(() => appendReceipt({kind: 'task-run', status: 'passed', exitCode: 0, evidence: [{path: '../escape.txt'}]}, {dataRoot}), /invalid_evidence_path/);
  await assert.rejects(() => appendReceipt({kind: 'unknown-kind', status: 'passed', exitCode: 0}, {dataRoot}), /invalid_receipt_kind/);
});
