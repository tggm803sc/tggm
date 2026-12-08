import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { projectProgress } from './progress.mjs';

async function freePort() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

test('TGG Projects registry requires the configured internal bearer token', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-projects-auth-'));
  const port = await freePort();
  const token = 'test-projects-internal-token-0123456789';
  const child = spawn(process.execPath, ['tgg-projects/server.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      TGG_PROJECTS_HOST: '127.0.0.1',
      TGG_PROJECTS_PORT: String(port),
      TGG_PROJECTS_ROOT: root,
      TGG_PROJECTS_INTERNAL_TOKEN: token,
      TGG_SOURCE_URL: 'http://127.0.0.1:1',
      TGG_HIGGSFIELD_URL: 'http://127.0.0.1:1',
    },
    stdio: 'ignore',
  });
  const endpoint = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 50; attempt++) {
      if (child.exitCode !== null) throw new Error('TGG Projects test server exited early');
      try {
        const response = await fetch(endpoint + '/health');
        if (response.ok) { ready = true; break; }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(ready, true, 'server should become healthy');
    const publicRegistry = await fetch(endpoint + '/v1/projects');
    assert.equal(publicRegistry.status, 401);
    const wrongToken = await fetch(endpoint + '/v1/projects', {
      headers: { authorization: 'Bearer incorrect-token' },
    });
    assert.equal(wrongToken.status, 401);
    const authorizedRegistry = await fetch(endpoint + '/v1/projects', {
      headers: { authorization: 'Bearer ' + token },
    });
    assert.equal(authorizedRegistry.status, 200);
    const registry = await authorizedRegistry.json();
    assert.equal(registry.ok, true);
    assert.equal((await fetch(endpoint + '/v1/progress')).status, 401);
    const progressResponse = await fetch(endpoint + '/v1/progress', {
      headers: { authorization: 'Bearer ' + token },
    });
    assert.equal(progressResponse.status, 200);
    const progress = await progressResponse.json();
    assert.equal(progress.schema, 'tgg.projects.progress.v1');
    assert.deepEqual(progress.projects.map(project => project.id), registry.projects.map(project => project.id));
    for (const project of progress.projects) {
      assert.ok(project.scope, `Missing scope for ${project.id}`);
      assert.ok(project.total_milestones > 0, `Missing milestones for ${project.id}`);
      assert.equal(project.total_milestones, project.milestones.length);
      const verified = project.milestones.filter(milestone => milestone.status === 'verified');
      assert.equal(project.verified_milestones, verified.length);
      assert.equal(project.completion_percent, Math.round(100 * verified.length / project.total_milestones));
      for (const milestone of verified) {
        assert.match(milestone.evidence.commit, /^[a-f0-9]{40}$/);
        assert.match(milestone.evidence.url, /^https:\/\/github\.com\/tggm803sc\/tggm\/actions\/runs\/\d+$/);
      }
    }
    const publicHealth = await fetch(endpoint + '/health');
    assert.equal(publicHealth.status, 200, 'health check remains available to container probes');
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('project progress counts only verified milestones and leaves unplanned projects unscored', () => {
  const registry = {
    primary_repository: 'tggm803sc/tggm',
    projects: [{ id: 'game', name: 'Game' }, { id: 'other', name: 'Other' }]
  };
  const commit = 'a'.repeat(40);
  const evidence = { run_id: 123, commit, verified_at: '2026-12-07T20:00:00Z' };
  const plan = { game: { scope: 'Release verification', milestones: [
    { id: 'build', title: 'Build', evidence },
    { id: 'test', title: 'Test' },
    { id: 'release', title: 'Release', blocker: 'Awaiting acceptance' }
  ] } };
  const { projects: [game, other] } = projectProgress(registry, plan);
  assert.equal(game.completion_percent, 33);
  assert.deepEqual(game.milestones.map(item => item.status), ['verified', 'pending', 'blocked']);
  assert.equal(game.milestones[0].evidence.url, 'https://github.com/tggm803sc/tggm/actions/runs/123');
  assert.equal(game.milestones[0].evidence.commit, commit);
  assert.equal(game.milestones[2].blocker, 'Awaiting acceptance');
  assert.equal(other.completion_percent, null);

  evidence.commit = 'main';
  assert.throws(() => projectProgress(registry, plan), /invalid_progress_evidence/);
  assert.throws(() => projectProgress(registry, { typo: {} }), /unknown_progress_project/);
});
