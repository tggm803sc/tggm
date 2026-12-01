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

test('TGG Deploy serves health and applies an exact CORS origin allowlist', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-server-test-'));
  const port = await freePort();
  const child = spawn(process.execPath, ['tgg-deploy/server.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      TGG_DEPLOY_BIND: '127.0.0.1',
      TGG_DEPLOY_PORT: String(port),
      TGG_DEPLOY_DATA: path.join(root, 'data'),
      TGG_DEPLOY_ARTIFACT_ROOT: path.join(root, 'artifacts'),
      TGG_DEPLOY_CORS_ORIGINS: 'https://hub.tgg.example, https://staging.tgg.example',
      TGG_DEPLOY_TOKEN: 'test-only-token',
    },
    stdio: 'ignore',
  });
  const endpoint = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      if (child.exitCode !== null) throw new Error('TGG Deploy test server exited early');
      try {
        const response = await fetch(endpoint + '/v1/health');
        if (response.ok) { ready = true; break; }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(ready, true, 'server should become healthy');
    const allowed = await fetch(endpoint + '/v1/status', { headers: { origin: 'https://hub.tgg.example' } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://hub.tgg.example');
    const denied = await fetch(endpoint + '/v1/status', { headers: { origin: 'https://evil.example' } });
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
    const preflight = await fetch(endpoint + '/v1/deploy', {
      method: 'OPTIONS',
      headers: { origin: 'https://hub.tgg.example', 'access-control-request-method': 'POST' },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://hub.tgg.example');
    const deniedPreflight = await fetch(endpoint + '/v1/deploy', {
      method: 'OPTIONS',
      headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' },
    });
    assert.equal(deniedPreflight.status, 403);
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
    await fs.rm(root, { recursive: true, force: true });
  }
});
