import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileTaskQueueStore } from './file-task-queue.js';
import { createTask } from './index.js';

const roots: string[] = [];
async function root() { const value = await mkdtemp(path.join(os.tmpdir(), 'tgg-task-queue-')); roots.push(value); return value; }
afterEach(async () => Promise.all(roots.splice(0).map((value) => rm(value, { recursive: true, force: true }))));

describe('FileTaskQueueStore', () => {
  it('persists task definitions across adapter restarts', async () => {
    const directory = await root();
    const task = createTask('Build release candidate', 'tggm803sc/tggm', ['build']);
    await new FileTaskQueueStore(directory).replace([task]);
    const restored = await new FileTaskQueueStore(directory).list();
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatchObject({ id: task.id, title: task.title, requiredCapabilities: ['build'] });
    expect(restored[0]?.createdAt).toBeInstanceOf(Date);
  });

  it('rejects tampered task queue records', async () => {
    const directory = await root();
    const store = new FileTaskQueueStore(directory);
    await store.replace([createTask('Verify', 'tggm', ['test'])]);
    await writeFile(path.join(directory, 'tasks.json'), JSON.stringify({ version: 1, checksum: 'tampered', tasks: [] }));
    await expect(store.list()).rejects.toThrow(/integrity check/);
  });

  it('rejects duplicate task IDs before replacing durable state', async () => {
    const directory = await root();
    const store = new FileTaskQueueStore(directory);
    const task = createTask('One', 'tggm', ['coding']);
    await expect(store.replace([task, task])).rejects.toThrow(/unique/);
    expect(await store.list()).toEqual([]);
  });

  it('serializes concurrent read-modify-write updates without losing tasks', async () => {
    const directory = await root();
    const store = new FileTaskQueueStore(directory);
    const first = createTask('First concurrent task', 'tggm', ['build']);
    const second = createTask('Second concurrent task', 'tggm', ['test']);
    await Promise.all([
      store.update(async (tasks) => { await new Promise((resolve) => setTimeout(resolve, 15)); return [...tasks, first]; }),
      store.update((tasks) => [...tasks, second]),
    ]);
    const restored = await store.list();
    expect(restored.map((task) => task.id).sort()).toEqual([first.id, second.id].sort());
  });

  it('does not publish a failed queue mutation', async () => {
    const directory = await root();
    const store = new FileTaskQueueStore(directory);
    const original = createTask('Keep this task', 'tggm', ['build']);
    await store.replace([original]);
    await expect(store.update(() => { throw new Error('simulated mutation failure'); })).rejects.toThrow('simulated mutation failure');
    expect((await store.list()).map((task) => task.id)).toEqual([original.id]);
  });
});
