#!/usr/bin/env node
// Every durable workflow-store record mutation must fail before exposing new state.

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FlowStore } from '../tgg-flow/workflow-store.mjs';

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-flow-record-journal-'));
const store = new FlowStore({ root });

async function failsClosed(operation) {
  const original = store.journal.commit.bind(store.journal);
  store.journal.commit = async () => { throw new Error('simulated_record_journal_failure'); };
  try {
    await assert.rejects(operation(), /simulated_record_journal_failure/);
  } finally {
    store.journal.commit = original;
  }
}

try {
  await store.init();

  await failsClosed(() => store.createDefinition({ id: 'definition-create', name: 'Create failure' }));
  assert.equal(await store.getDefinition('definition-create'), null);

  const definition = await store.createDefinition({ id: 'definition-update', name: 'Original definition' });
  await failsClosed(() => store.updateDefinition(definition.id, { name: 'Uncommitted definition' }));
  assert.equal((await store.getDefinition(definition.id)).name, 'Original definition');
  await failsClosed(() => store.deleteDefinition(definition.id));
  assert.ok(await store.getDefinition(definition.id));

  await failsClosed(() => store.createExecution({ id: 'execution-create', definition_id: 'definition-update' }));
  assert.equal(await store.getExecution('execution-create'), null);

  const execution = await store.createExecution({ id: 'execution-update', definition_id: 'definition-update' });
  await failsClosed(() => store.updateExecution(execution.id, { status: 'completed' }));
  assert.equal((await store.getExecution(execution.id)).status, 'running');

  await failsClosed(() => store.registerAgent({ id: 'agent-create', name: 'Failed agent', agent_type: 'tgg-ai' }));
  assert.equal(await store.getAgent('agent-create'), null);

  const agent = await store.registerAgent({ id: 'agent-update', name: 'Existing agent', agent_type: 'tgg-ai' });
  await failsClosed(() => store.updateAgent(agent.id, { status: 'offline' }));
  assert.equal((await store.getAgent(agent.id)).status, 'online');

  await failsClosed(() => store.recordEvent({ type: 'journal-failure-test' }));
  assert.deepEqual(await store.listEvents({ type: 'journal-failure-test' }), []);

  await failsClosed(() => store.createTask({ id: 'task-create', task_name: 'Create failure', task_type: 'service' }));
  assert.equal(await store.getTask('task-create'), null);

  const task = await store.createTask({ id: 'task-update', task_name: 'Update failure', task_type: 'service' });
  await failsClosed(() => store.updateTask(task.id, { status: 'running' }));
  assert.equal((await store.getTask(task.id)).status, 'pending');

  console.log('PASS TGG FLOW record journal coverage (18 assertions)');
} finally {
  await fs.rm(root, { recursive: true, force: true });
}
