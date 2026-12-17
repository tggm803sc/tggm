import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { FlowStore } from './workflow-store.mjs';

const worker = fileURLToPath(new URL('./worker.mjs', import.meta.url));
const exec = promisify(execFile);

test('worker honors required capabilities, pre-assignment, and agent workloads', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'tgg-flow-worker-eligibility-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new FlowStore({ root });
  const match = await store.registerAgent({ id: 'type-match', name: 'Type match', agent_type: 'build' });
  const busy = await store.registerAgent({
    id: 'busy', name: 'Busy packaging agent', agent_type: 'packager', capabilities: ['package'],
  });
  const light = await store.registerAgent({
    id: 'light', name: 'Available packaging agent', agent_type: 'packager', capabilities: ['package'],
  });
  await store.updateAgent(busy.id, { current_jobs: ['busy-1', 'busy-2'] });
  await store.updateAgent(light.id, { current_jobs: ['light-1'] });

  const eligible = {
    task_type: 'agent',
    task_reference: match.agent_type,
    metadata: { required_capabilities: ['package'] },
  };
  const assigned = await store.createTask({ ...eligible, task_name: 'Reserved', assigned_agent: busy.id });
  const open = await store.createTask({ ...eligible, task_name: 'Make an artifact' });
  const blocked = await store.createTask({
    ...eligible, task_name: 'Unavailable capability', metadata: { required_capabilities: ['missing'] },
  });
  const invalid = await store.createTask({
    ...eligible, task_name: 'Invalid capability declaration', metadata: { required_capabilities: 'package' },
  });

  await exec(process.execPath, [worker, '--once'], { env: { ...process.env, TGG_FLOW_ROOT: root } });
  assert.equal((await store.getTask(assigned.id)).assigned_agent, busy.id);
  assert.equal((await store.getTask(assigned.id)).status, 'running');
  assert.equal((await store.getTask(open.id)).assigned_agent, light.id);
  assert.equal((await store.getTask(open.id)).status, 'running');
  assert.equal((await store.getTask(blocked.id)).status, 'pending');
  assert.equal((await store.getTask(invalid.id)).status, 'pending');
});
