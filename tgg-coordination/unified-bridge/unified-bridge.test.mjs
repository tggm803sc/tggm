import assert from 'node:assert/strict';
import test from 'node:test';
import { WorkerAuth } from './auth-token.mjs';
import { DurableTaskQueue } from './durable-queue.mjs';
import { buildIdentityUrl, verifyDeployment } from './release-engine.mjs';

test('worker tokens preserve signed identity and reject trailing token segments', () => {
  const auth = new WorkerAuth();
  const token = auth.issueToken({ subject: 'worker-a' });
  assert.equal(auth.verifyToken(token).payload.sub, 'worker-a');
  assert.equal(auth.verifyToken(`${token}.extra`).valid, false);
  assert.throws(() => auth.issueToken({ subject: 'worker-a', role: 'other' }));
});

test('only the assigned worker completes a claimed task', () => {
  const queue = new DurableTaskQueue();
  queue.registerWorker({ id: 'a', name: 'a' });
  queue.registerWorker({ id: 'b', name: 'b' });
  const task = queue.enqueueTask({ title: 'verify' });
  assert.equal(queue.claimNextTask('a').id, task.id);
  assert.throws(() => queue.completeTask(task.id, { workerId: 'b' }));
  queue.completeTask(task.id, { workerId: 'a' });
  assert.throws(() => queue.completeTask(task.id, { workerId: 'a' }));
});

test('release verification requires the matching Pages commit and workflow', async () => {
  const currentSha = 'a'.repeat(40);
  const identityUrl = buildIdentityUrl('https://tggm803sc.github.io/tggm/world/');
  const verify = (identity) => verifyDeployment({
    currentSha,
    identityUrl,
    fetchImpl: async (url, options) => {
      assert.equal(url.pathname, '/tggm/world/tgg-preview-build.json');
      assert.equal(options.redirect, 'error');
      return Response.json(identity);
    },
  });
  assert.equal((await verify({ commit: currentSha, workflow: 'tgg-world-pages', run: '42' })).activeSha, currentSha);
  assert.equal((await verify({ commit: 'b'.repeat(40), workflow: 'tgg-world-pages', run: '42' })).status, 'unverified');
  assert.equal((await verify({ commit: currentSha })).status, 'unverified');
});

test('gateway limits build and release requests to coordinators', async (t) => {
  const { createUnifiedGateway } = await import('./server-gateway.mjs');
  const { server, auth } = createUnifiedGateway();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const worker = auth.issueToken({ subject: 'worker-test' });
  const coordinator = auth.issueToken({ subject: 'ci', role: 'coordinator' });
  const post = (path, token, body = {}) => fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  assert.equal((await post('/builder/verify')).status, 401);
  assert.equal((await post('/builder/verify', worker)).status, 403);
  assert.equal((await post('/release/verify', worker)).status, 403);
  assert.equal((await post('/release/verify', coordinator, { currentSha: 'partial' })).status, 400);
  const built = await post('/builder/verify', coordinator, { command: 'ignored', cwd: '/unused' });
  assert.equal(built.status, 200);
  assert.equal((await built.json()).ok, true);
});
