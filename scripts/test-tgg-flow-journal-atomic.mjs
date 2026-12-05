#!/usr/bin/env node
// TGG FLOW regression: failed write-ahead commits must not mutate task state.

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FlowStore } from '../tgg-flow/workflow-store.mjs';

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

  console.log('PASS TGG FLOW journal atomicity regression (4 assertions)');
} finally {
  await fs.rm(root, { recursive: true, force: true });
}
