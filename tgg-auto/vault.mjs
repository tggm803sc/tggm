/**
 * TGG Auto Suite 2027 - Evidence Vault.
 * Append-only receipt chain. Each receipt hashes its payload, previous receipt
 * hash and the SHA-256 of every evidence file. Validation detects tampering,
 * missing evidence, hash mismatch and sequence/chain breaks. Receipt appends
 * are serialized across processes with a lock file so concurrent workers never
 * fork the chain.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export const RECEIPT_SCHEMA = 'tgg.auto.receipt.v1';
const RECEIPT_KINDS = new Set(['task-run', 'browser-test', 'vault-check', 'suite-check']);
const STATUSES = new Set(['passed', 'failed']);

function vaultPaths(dataRoot) {
  const root = path.resolve(dataRoot);
  return {root, vault: path.join(root, 'vault'), receipts: path.join(root, 'vault', 'receipts'), latest: path.join(root, 'vault', 'latest.json')};
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = canonicalize(value[key]);
    return out;
  }
  return value;
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function receiptHash(receipt) {
  const {receiptSha256, ...base} = receipt;
  return sha256Hex(JSON.stringify(canonicalize(base)));
}

function safeRelativePath(value) {
  const rel = String(value || '').replaceAll('\\', '/').replace(/^\/+/, '');
  const normalized = path.posix.normalize(rel);
  if (!normalized || normalized === '.' || normalized.startsWith('../') || normalized.includes('/../')) {
    throw new Error('invalid_evidence_path');
  }
  return normalized;
}

function isInsideRoot(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Resolve an evidence path and reject every escape: parent traversal, absolute
 * paths and symbolic links anywhere under the data root (including a link
 * whose target exists outside the root).
 */
async function ensureInsideRoot(root, rel) {
  const resolved = path.resolve(root, ...rel.split('/'));
  if (!isInsideRoot(root, resolved)) throw new Error('invalid_evidence_path');
  const realRoot = await fs.realpath(root);
  let current = root;
  const parts = rel.split('/');
  for (let index = 0; index < parts.length; index += 1) {
    current = path.join(current, parts[index]);
    let stat;
    try {
      stat = await fs.lstat(current);
    } catch (error) {
      if (error?.code === 'ENOENT') break;
      throw error;
    }
    if (stat.isSymbolicLink()) throw new Error('evidence_symlink_forbidden');
    if (index < parts.length - 1 && !stat.isDirectory()) throw new Error('invalid_evidence_path');
  }
  const realParent = await fs.realpath(path.dirname(resolved)).catch(() => null);
  if (realParent && !isInsideRoot(realRoot, path.join(realParent, path.basename(resolved)))) {
    throw new Error('invalid_evidence_path');
  }
  return resolved;
}

export async function prepareEvidenceFile(dataRoot, relativePath, content, label = null) {
  const root = path.resolve(dataRoot);
  const rel = safeRelativePath(relativePath);
  const full = await ensureInsideRoot(root, rel);
  await fs.mkdir(path.dirname(full), {recursive: true});
  await ensureInsideRoot(root, rel);
  try {
    const existing = await fs.lstat(full);
    if (existing.isSymbolicLink()) throw new Error('evidence_symlink_forbidden');
    if (!existing.isFile()) throw new Error('invalid_evidence_path');
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  const buffer = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
  await fs.writeFile(full, buffer, {mode: 0o600});
  const realAfter = await fs.realpath(full);
  if (!isInsideRoot(await fs.realpath(root), realAfter)) throw new Error('invalid_evidence_path');
  return {label: label || path.basename(rel), path: rel, sha256: sha256Hex(buffer), bytes: buffer.length};
}

export async function describeEvidence(dataRoot, relativePath, label = null) {
  const root = path.resolve(dataRoot);
  const rel = safeRelativePath(relativePath);
  const full = await ensureInsideRoot(root, rel);
  const buffer = await fs.readFile(full);
  return {label: label || path.basename(rel), path: rel, sha256: sha256Hex(buffer), bytes: buffer.length};
}

export async function listReceipts({dataRoot, limit = 200} = {}) {
  const p = vaultPaths(dataRoot);
  await fs.mkdir(p.receipts, {recursive: true});
  const files = (await fs.readdir(p.receipts)).filter((name) => name.endsWith('.json')).sort();
  const out = [];
  for (const file of files) {
    try {
      out.push({file, receipt: JSON.parse(await fs.readFile(path.join(p.receipts, file), 'utf8'))});
    } catch {
      out.push({file, receipt: null, unreadable: true});
    }
  }
  const max = Math.max(1, Math.min(1000, Number(limit) || 200));
  return out.slice(-max).reverse();
}

/**
 * Cross-process mutual exclusion for the receipt chain. The lock is a file
 * created with O_EXCL in the vault directory. A lock older than 15 seconds is
 * treated as stale (crashed holder) and removed. Bounded wait, then fail closed.
 */
async function withReceiptLock(p, fn, {timeoutMs = 8000, staleMs = 15000} = {}) {
  await fs.mkdir(p.vault, {recursive: true});
  const lock = path.join(p.vault, 'receipts.lock');
  const deadline = Date.now() + timeoutMs;
  let handle = null;
  while (!handle) {
    try {
      handle = await fs.open(lock, 'wx', 0o600);
    } catch (error) {
      // Windows reports a lock collision as EPERM/EACCES/EBUSY as well as EEXIST.
      if (!['EEXIST', 'EPERM', 'EACCES', 'EBUSY'].includes(String(error?.code || ''))) throw error;
      const stat = await fs.stat(lock).catch(() => null);
      if (stat && Date.now() - stat.mtimeMs > staleMs) {
        await fs.rm(lock, {force: true}).catch(() => {});
        continue;
      }
      if (Date.now() > deadline) throw new Error('vault_lock_timeout');
      await new Promise((resolve) => setTimeout(resolve, 15 + Math.floor(Math.random() * 35)));
    }
  }
  try {
    return await fn();
  } finally {
    await handle.close().catch(() => {});
    await fs.rm(lock, {force: true}).catch(() => {});
  }
}

export async function appendReceipt(input = {}, {dataRoot} = {}) {
  const p = vaultPaths(dataRoot);
  await fs.mkdir(p.receipts, {recursive: true});
  return withReceiptLock(p, async () => {
    const files = (await fs.readdir(p.receipts)).filter((name) => name.endsWith('.json')).sort();
    let prevSha256 = 'GENESIS';
    let seq = 1;
    if (files.length) {
      const last = JSON.parse(await fs.readFile(path.join(p.receipts, files[files.length - 1]), 'utf8'));
      prevSha256 = last.receiptSha256;
      seq = Number(last.seq) + 1;
    }
    if (!Number.isInteger(seq) || seq < 1) throw new Error('invalid_receipt_sequence');
    const kind = String(input.kind || 'task-run');
    if (!RECEIPT_KINDS.has(kind)) throw new Error('invalid_receipt_kind');
    const status = String(input.status || 'passed');
    if (!STATUSES.has(status)) throw new Error('invalid_receipt_status');
    const exitCode = input.exitCode === undefined || input.exitCode === null ? null : Number(input.exitCode);
    if (exitCode !== null && !Number.isInteger(exitCode)) throw new Error('invalid_exit_code');
    if (status === 'passed' && exitCode !== null && exitCode !== 0) throw new Error('passed_receipt_requires_zero_exit');
    if (status === 'failed' && exitCode === null && kind === 'task-run') throw new Error('failed_receipt_requires_exit_code');
    const evidence = [];
    for (const item of Array.isArray(input.evidence) ? input.evidence : []) {
      if (item && typeof item === 'object' && item.sha256 && Number.isInteger(item.bytes)) {
        const rel = safeRelativePath(item.path);
        const full = await ensureInsideRoot(path.resolve(dataRoot), rel);
        const buffer = await fs.readFile(full);
        if (buffer.length !== item.bytes || sha256Hex(buffer) !== String(item.sha256)) throw new Error('evidence_hash_mismatch_on_append:' + rel);
        evidence.push({label: String(item.label || path.basename(rel)), path: rel, sha256: String(item.sha256), bytes: item.bytes});
      } else if (item && item.path) {
        evidence.push(await describeEvidence(dataRoot, item.path, item.label || null));
      } else {
        throw new Error('invalid_evidence_entry');
      }
    }
    const id = 'tgg-rcpt-' + seq + '-' + crypto.randomBytes(5).toString('hex');
    const now = new Date().toISOString();
    const base = {
      schema: RECEIPT_SCHEMA,
      owner: 'TGG',
      service: 'tgg-auto',
      seq,
      id,
      kind,
      status,
      exitCode,
      taskId: input.taskId ? String(input.taskId) : null,
      runId: input.runId ? String(input.runId) : null,
      summary: String(input.summary || '').slice(0, 2000),
      command: input.command && typeof input.command === 'object'
        ? {program: String(input.command.program || ''), args: Array.isArray(input.command.args) ? input.command.args.map(String).slice(0, 40) : [], cwd: String(input.command.cwd || '.')}
        : null,
      startedAt: input.startedAt || now,
      finishedAt: input.finishedAt || now,
      durationMs: Number.isFinite(Number(input.durationMs)) ? Number(input.durationMs) : 0,
      evidence,
      prevSha256,
      createdAt: now,
    };
    const receipt = {...base, receiptSha256: receiptHash(base)};
    const fileName = String(seq).padStart(6, '0') + '-' + id + '.json';
    const target = path.join(p.receipts, fileName);
    const tmp = target + '.tmp-' + process.pid + '-' + Date.now();
    await fs.writeFile(tmp, JSON.stringify(receipt, null, 2) + '\n', {mode: 0o600});
    await fs.rename(tmp, target);
    await fs.writeFile(p.latest, JSON.stringify({schema: 'tgg.auto.vault.latest.v1', receiptId: id, seq, receiptSha256: receipt.receiptSha256, updatedAt: now}, null, 2) + '\n', {mode: 0o600});
    return receipt;
  });
}

export async function verifyReceipt(receipt, {dataRoot} = {}) {
  const issues = [];
  if (!receipt || typeof receipt !== 'object') return {ok: false, issues: ['receipt_not_object'], receiptId: null};
  if (receipt.schema !== RECEIPT_SCHEMA) issues.push('schema_mismatch');
  if (!Number.isInteger(receipt.seq) || receipt.seq < 1) issues.push('invalid_seq');
  if (!receipt.id || typeof receipt.id !== 'string') issues.push('missing_receipt_id');
  if (!RECEIPT_KINDS.has(receipt.kind)) issues.push('invalid_kind');
  if (!STATUSES.has(receipt.status)) issues.push('invalid_status');
  if (receipt.status === 'passed' && receipt.exitCode !== null && receipt.exitCode !== 0) issues.push('passed_exit_code_mismatch');
  if (receipt.status === 'failed' && receipt.exitCode === null && receipt.kind === 'task-run') issues.push('failed_exit_code_missing');
  if (!receipt.prevSha256) issues.push('missing_prev_sha256');
  if (typeof receipt.receiptSha256 !== 'string' || receipt.receiptSha256 !== receiptHash(receipt)) issues.push('receipt_hash_mismatch');
  if (!Array.isArray(receipt.evidence)) issues.push('evidence_not_array');
  else {
    for (const item of receipt.evidence) {
      if (!item || typeof item !== 'object' || typeof item.path !== 'string') {
        issues.push('invalid_evidence_entry');
        continue;
      }
      try {
        const full = await ensureInsideRoot(path.resolve(dataRoot), safeRelativePath(item.path));
        const stat = await fs.lstat(full);
        if (stat.isSymbolicLink() || !stat.isFile()) {
          issues.push('evidence_symlink_forbidden:' + item.path);
          continue;
        }
        const buffer = await fs.readFile(full);
        if (buffer.length !== Number(item.bytes)) issues.push('evidence_size_mismatch:' + item.path);
        if (sha256Hex(buffer) !== item.sha256) issues.push('evidence_hash_mismatch:' + item.path);
      } catch (error) {
        const message = String(error?.message || error);
        if (message === 'evidence_symlink_forbidden') issues.push('evidence_symlink_forbidden:' + item.path);
        else issues.push('evidence_unreadable:' + item.path + ':' + String(error?.code || message));
      }
    }
  }
  return {ok: issues.length === 0, issues, receiptId: receipt.id || null, seq: receipt.seq || null};
}

export async function verifyVault({dataRoot} = {}) {
  const p = vaultPaths(dataRoot);
  await fs.mkdir(p.receipts, {recursive: true});
  const files = (await fs.readdir(p.receipts)).filter((name) => name.endsWith('.json')).sort();
  const issues = [];
  let prevSha256 = 'GENESIS';
  let expectedSeq = 1;
  let head = null;
  let count = 0;
  for (const file of files) {
    count += 1;
    let receipt;
    try {
      receipt = JSON.parse(await fs.readFile(path.join(p.receipts, file), 'utf8'));
    } catch (error) {
      issues.push({file, issue: 'receipt_unreadable'});
      prevSha256 = null;
      expectedSeq += 1;
      continue;
    }
    const result = await verifyReceipt(receipt, {dataRoot});
    for (const issue of result.issues) issues.push({file, issue});
    if (receipt?.seq !== expectedSeq) issues.push({file, issue: 'seq_gap_or_duplicate:expected_' + expectedSeq + '_got_' + receipt?.seq});
    if (prevSha256 !== null && receipt?.prevSha256 !== prevSha256) issues.push({file, issue: 'prev_hash_mismatch'});
    prevSha256 = receipt?.receiptSha256 || null;
    head = receipt?.receiptSha256 || null;
    expectedSeq = (Number(receipt?.seq) || expectedSeq) + 1;
  }
  if (files.length && expectedSeq === 1) issues.push({file: null, issue: 'empty_chain'});
  if (files.length) {
    try {
      const latest = JSON.parse(await fs.readFile(p.latest, 'utf8'));
      const lastReceipt = JSON.parse(await fs.readFile(path.join(p.receipts, files[files.length - 1]), 'utf8'));
      if (latest.receiptSha256 !== lastReceipt.receiptSha256 || Number(latest.seq) !== Number(lastReceipt.seq) || latest.receiptId !== lastReceipt.id) {
        issues.push({file: 'latest.json', issue: 'latest_head_mismatch'});
      }
    } catch {
      issues.push({file: 'latest.json', issue: 'latest_head_unreadable'});
    }
  }
  return {ok: issues.length === 0, schema: 'tgg.auto.vault.verification.v1', dataRoot: p.root, count, head, issues};
}
