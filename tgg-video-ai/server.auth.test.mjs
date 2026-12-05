import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverFile = fileURLToPath(new URL('./server.mjs', import.meta.url));

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function withServer(token, run) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'tgg-video-ai-auth-'));
  const port = await freePort();
  const child = spawn(process.execPath, [serverFile], {
    stdio: 'ignore',
    env: {
      ...process.env,
      TGG_VIDEO_AI_HOST: '127.0.0.1',
      TGG_VIDEO_AI_PORT: String(port),
      TGG_VIDEO_AI_ROOT: root,
      TGG_VIDEO_AI_OUTPUT_DIR: path.join(root, 'outputs'),
      TGG_VIDEO_AI_INTERNAL_TOKEN: token ?? '',
      TGG_PROJECTS_URL: 'http://127.0.0.1:1',
    },
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 80; attempt += 1) {
      if (child.exitCode !== null) throw new Error(`Video AI server exited early: ${child.exitCode}`);
      try {
        const response = await fetch(base + '/health');
        if (response.ok) { ready = true; break; }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(ready, true, 'Video AI server should start and expose its health probe');
    await run(base);
  } finally {
    if (child.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill('SIGTERM');
      await exited;
    }
    await rm(root, { recursive: true, force: true });
  }
}

const token = 'tgg-video-ai-internal-test-secret-32-bytes-minimum';

test('Video AI health is public but API routes reject missing and invalid bearer tokens', async () => {
  await withServer(token, async (base) => {
    assert.equal((await fetch(base + '/health')).status, 200);
    assert.equal((await fetch(base + '/openapi.json')).status, 401);
    assert.equal((await fetch(base + '/openapi.json', {
      headers: { authorization: 'Bearer wrong-token' },
    })).status, 401);
    assert.equal((await fetch(base + '/openapi.json', {
      headers: { authorization: `Bearer ${token}` },
    })).status, 200);
  });
});

test('Video AI API fails closed when the internal token is not configured', async () => {
  await withServer('', async (base) => {
    assert.equal((await fetch(base + '/health')).status, 200);
    const response = await fetch(base + '/openapi.json');
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { ok: false, error: 'internal_auth_not_configured' });
  });
});
