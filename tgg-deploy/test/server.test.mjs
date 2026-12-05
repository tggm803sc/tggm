import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import http from 'node:http';

async function requestWithHost(port, hostname, requestPath = '/') {
  return new Promise((resolve, reject) => {
    const request = http.request({ hostname: '127.0.0.1', port, path: requestPath, headers: { host: hostname } }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    });
    request.on('error', reject);
    request.end();
  });
}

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
  const artifactRoot = path.join(root, 'artifacts');
  await fs.mkdir(path.join(artifactRoot, 'os'), { recursive: true });
  await fs.mkdir(path.join(artifactRoot, 'world'), { recursive: true });
  await fs.mkdir(path.join(artifactRoot, 'website'), { recursive: true });
  await fs.writeFile(path.join(artifactRoot, 'os', 'index.html'), '<h1>TGG OS</h1>');
  await fs.writeFile(path.join(artifactRoot, 'world', 'index.html'), '<h1>TGG World</h1>');
  await fs.writeFile(path.join(artifactRoot, 'website', 'index.html'), '<h1>TGG Website Builder site</h1>');
  const child = spawn(process.execPath, ['tgg-deploy/server.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      TGG_DEPLOY_BIND: '127.0.0.1',
      TGG_DEPLOY_PORT: String(port),
      TGG_DEPLOY_DATA: path.join(root, 'data'),
      TGG_DEPLOY_ARTIFACT_ROOT: artifactRoot,
      TGG_DEPLOY_DEFAULT_PROJECT: 'tgg-os',
      TGG_DEPLOY_HOST_MAP: JSON.stringify({ 'hub.tgg.example': 'tgg-os', 'world.tgg.example': 'tgg-world' }),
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

    const deployOs = await fetch(endpoint + '/v1/deploy', { method: 'POST', headers: { authorization: 'Bearer test-only-token', 'content-type': 'application/json' }, body: JSON.stringify({ artifactPath: 'os', project: 'tgg-os' }) });
    assert.equal(deployOs.status, 201);
    const deployWorld = await fetch(endpoint + '/v1/deploy', { method: 'POST', headers: { authorization: 'Bearer test-only-token', 'content-type': 'application/json' }, body: JSON.stringify({ artifactPath: 'world', project: 'tgg-world' }) });
    assert.equal(deployWorld.status, 201);
    const deployWebsite = await fetch(endpoint + '/v1/deploy', { method: 'POST', headers: { authorization: 'Bearer test-only-token', 'content-type': 'application/json' }, body: JSON.stringify({ artifactPath: 'website', project: 'tgg-site-demo' }) });
    assert.equal(deployWebsite.status, 201);
    const websitePage = await requestWithHost(port, 'deploy.tgg.example', '/sites/tgg-site-demo/');
    assert.match(websitePage, /TGG Website Builder site/);
    const websiteAssetTraversal = await requestWithHost(port, 'deploy.tgg.example', '/sites/tgg-site-demo/%2F..%2Fsecret');
    assert.doesNotMatch(websiteAssetTraversal, /TGG World/);
    const hubPage = await requestWithHost(port, 'hub.tgg.example');
    const worldPage = await requestWithHost(port, 'world.tgg.example');
    assert.match(hubPage, /TGG OS/);
    assert.match(worldPage, /TGG World/);
    const publicProjects = await fetch(endpoint + '/v1/projects');
    assert.equal(publicProjects.status, 401, 'deployment inventory must require service authorization');
    const projects = await fetch(endpoint + '/v1/projects', { headers: { authorization: 'Bearer test-only-token' } });
    assert.deepEqual((await projects.json()).projects.map((item) => item.project), ['tgg-os', 'tgg-site-demo', 'tgg-world']);
    const publicStatus = await fetch(endpoint + '/v1/status?project=tgg-world');
    assert.equal(publicStatus.status, 401, 'release status must require service authorization');
    const worldStatus = await fetch(endpoint + '/v1/status?project=tgg-world', { headers: { authorization: 'Bearer test-only-token' } });
    assert.equal((await worldStatus.json()).current.project, 'tgg-world');
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
    await fs.rm(root, { recursive: true, force: true });
  }
});
