#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../tgg-video-ai/store.mjs';

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-video-ai-store-'));
try {
  const store = createStore({ root });
  await assert.rejects(store.put('..', 'record', {}), /invalid_kind/);
  await assert.rejects(store.get('.', 'record'), /invalid_kind/);
  await assert.rejects(store.put('projects', '..', {}), /invalid_id/);

  await Promise.all(Array.from({ length: 24 }, (_, i) =>
    store.put('projects', `project-${i}`, { id: `project-${i}`, version: 1 }),
  ));
  const records = await store.list('projects', { limit: 100 });
  assert.equal(records.length, 24);
  assert.equal((await store.get('projects', 'project-17')).id, 'project-17');

  const tempFiles = await fs.readdir(path.join(root, 'projects'));
  assert.equal(tempFiles.some(name => name.includes('.tmp-')), false);
  console.log(JSON.stringify({ schema: 'tgg.video-ai.store-safety.test.v1', status: 'PASS', records: records.length }, null, 2));
} finally {
  await fs.rm(root, { recursive: true, force: true });
}
