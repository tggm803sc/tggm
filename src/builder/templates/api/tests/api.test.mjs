import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../server.mjs';

async function withServer(run) {
  const api = createApi();
  await new Promise((resolve) => api.server.listen(0, '127.0.0.1', resolve));
  const { port } = api.server.address();
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => api.server.close(resolve));
  }
}

test('health endpoint reports service state', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/health`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.items, 0);
  });
});

test('create, read, update and delete an item', async () => {
  await withServer(async (base) => {
    const created = await fetch(`${base}/api/items`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Ship the API' }) });
    const createdBody = await created.json();
    assert.equal(created.status, 201);
    assert.equal(createdBody.item.title, 'Ship the API');

    const id = createdBody.item.id;
    const patched = await fetch(`${base}/api/items/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ done: true }) });
    const patchedBody = await patched.json();
    assert.equal(patchedBody.item.done, true);

    const list = await fetch(`${base}/api/items`).then((response) => response.json());
    assert.equal(list.items.length, 1);

    const deleted = await fetch(`${base}/api/items/${id}`, { method: 'DELETE' });
    assert.equal(deleted.status, 200);
    const empty = await fetch(`${base}/api/items`).then((response) => response.json());
    assert.equal(empty.items.length, 0);
  });
});

test('invalid payloads and missing routes fail honestly', async () => {
  await withServer(async (base) => {
    const invalid = await fetch(`${base}/api/items`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: '' }) });
    assert.equal(invalid.status, 422);
    const missing = await fetch(`${base}/api/nope`);
    assert.equal(missing.status, 404);
  });
});
