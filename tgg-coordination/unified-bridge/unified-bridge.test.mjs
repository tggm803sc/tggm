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
