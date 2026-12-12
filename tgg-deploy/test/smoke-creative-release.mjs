import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildProject } from '../build.mjs';
import { createDeployRuntime } from '../runtime.mjs';
import { createDeployServer } from '../server.mjs';

const workspaceRoot = fileURLToPath(new URL('../../', import.meta.url));
const projectsConfig = JSON.parse(await fs.readFile(new URL('../projects.json', import.meta.url), 'utf8'));
const projectId = 'tgg-creative-universe';
const project = projectsConfig.projects[projectId];
const data = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-creative-release-'));
const runtime = createDeployRuntime({ root: data, defaultProject: 'tgg-os' });
const { server } = createDeployServer({ runtime, host: '127.0.0.1' });

try {
  const { deployment } = await buildProject({ projectId, workspaceRoot, projectsConfig, runtime });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  async function get(relative) {
    const response = await fetch(base + relative, { signal: AbortSignal.timeout(30_000) });
    assert.equal(response.status, 200, relative);
    return response;
  }
  assert.equal((await (await get('/v1/health')).json()).ok, true);
  const { current } = await (await get(`/v1/status?project=${projectId}`)).json();
  assert.equal(current.releaseId, deployment.releaseId);
  assert.match(current.artifactSha256, /^[a-f0-9]{64}$/);
  const { releases } = await (await get(`/v1/releases?project=${projectId}`)).json();
  assert.equal(releases[0].releaseId, current.releaseId);
  assert.equal((await (await get('/v1/status?project=tgg-os')).json()).current, null);

  for (const filename of project.requiredArtifacts) {
    const route = filename.replace(/(^|\/)index\.html$/, '$1');
    const response = await get(`/sites/${projectId}/${route}`);
    assert.match(response.headers.get('content-type'), /^text\/html\b/i);
    const expected = await fs.readFile(path.join(workspaceRoot, project.artifactDirectory, filename));
    const actual = Buffer.from(await response.arrayBuffer());
    assert.equal(actual.equals(expected), true, filename);
  }
  console.log(JSON.stringify({ project: projectId, release: current.releaseId, artifactSha256: current.artifactSha256, routes: project.requiredArtifacts.length }));
} finally {
  if (server.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await fs.rm(data, { recursive: true, force: true });
}
