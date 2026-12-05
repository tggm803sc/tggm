import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';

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
    assert.equal((await authorizedRegistry.json()).ok, true);
    const publicHealth = await fetch(endpoint + '/health');
    assert.equal(publicHealth.status, 200, 'health check remains available to container probes');
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
    await fs.rm(root, { recursive: true, force: true });
  }
});
