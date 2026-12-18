#!/usr/bin/env node
// TGG FLOW regression: failed write-ahead commits must not mutate task state.

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FlowStore } from '../tgg-flow/workflow-store.mjs';
import { TransactionJournal, durableWriteFile } from '../tgg-flow/transaction-journal.mjs';

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-flow-journal-atomic-'));
const store = new FlowStore({ root });

try {
  await store.init();
  const task = await store.createTask({
    id: 'journal-atomic-task',
    task_name: 'journal atomicity regression',
    task_type: 'service',
  });

  const originalCommit = store.journal.commit.bind(store.journal);
  store.journal.commit = async () => {
    throw new Error('simulated_journal_failure');
  };

  await assert.rejects(
    store.updateTask(task.id, { status: 'completed', output: { should_not_persist: true } }),
    /simulated_journal_failure/,
    'journal failure must be returned to the caller',
  );

  const unchanged = await store.getTask(task.id);
  assert.equal(unchanged.status, 'pending', 'failed journal commit must leave task status unchanged');
  assert.equal(unchanged.output, null, 'failed journal commit must leave task output unchanged');

  store.journal.commit = originalCommit;
  const updated = await store.updateTask(task.id, { status: 'completed', output: { committed: true } });
  assert.equal(updated.status, 'completed', 'successful journal commit applies the task update');
  assert.deepEqual(updated.output, { committed: true });

  // Recovery must recognize missing and stale write targets, then replay them.
  const journal = new TransactionJournal({ root });
  await journal.init();
  const missingTarget = path.join(root, 'recovery', 'missing-target.json');
  const missingTxn = journal.begin();
  journal.write(missingTxn, missingTarget, { recovered: 'missing' });
  await durableWriteFile(path.join(root, 'journal', missingTxn.id + '.json'), missingTxn);
  await journal.recover();
  assert.deepEqual(JSON.parse(await fs.readFile(missingTarget, 'utf8')), { recovered: 'missing' });

  const staleTarget = path.join(root, 'recovery', 'stale-target.json');
  await durableWriteFile(staleTarget, { recovered: 'old' });
  const staleTxn = journal.begin();
  journal.write(staleTxn, staleTarget, { recovered: 'new' });
  await durableWriteFile(path.join(root, 'journal', staleTxn.id + '.json'), staleTxn);
  await journal.recover();
  assert.deepEqual(JSON.parse(await fs.readFile(staleTarget, 'utf8')), { recovered: 'new' });

  const deleteTarget = path.join(root, 'recovery', 'delete-target.json');
  await durableWriteFile(deleteTarget, { remove: true });
  const deleteTxn = journal.begin();
  journal.delete(deleteTxn, deleteTarget);
  await durableWriteFile(path.join(root, 'journal', deleteTxn.id + '.json'), deleteTxn);
  await journal.recover();
  await assert.rejects(fs.access(deleteTarget), { code: 'ENOENT' });

  console.log('PASS TGG FLOW journal atomicity and recovery regression (8 assertions)');
} finally {
  await fs.rm(root, { recursive: true, force: true });
}
