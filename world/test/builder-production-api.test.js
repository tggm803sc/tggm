import test from 'node:test';
import assert from 'node:assert/strict';
import { handleBuilderApi } from '../src/builder/production-api.js';

/** Minimal R2 binding: get/put/text plus the metadata the handler reads. */
function fakeFiles(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    store,
    async get(key) {
      if (!store.has(key)) return null;
      const value = store.get(key);
      return {
        async text() { return value.body; },
        httpMetadata: value.httpMetadata,
      };
    },
    async put(key, body, options = {}) {
      store.set(key, { body, httpMetadata: options.httpMetadata });
    },
    async list() { return { objects: [...store.keys()].map((key) => ({ key })) }; },
    async delete(key) { store.delete(key); },
  };
}

const BRIEF = 'A responsive marketing site for a night city studio with a booking form';
const call = (env, path, init) => handleBuilderApi(new Request(`https://example.test${path}`, init), env, new URL(`https://example.test${path}`));

async function createProject(env, body = { brief: BRIEF, projectTypeId: 'website' }) {
  const response = await call(env, '/builder-api/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { response, body: await response.json() };
}

test('health reports hosted capabilities and stored project count', async () => {
  const env = { FILES: fakeFiles() };
  const response = await call(env, '/builder-api/health');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.capabilities.plan, true);
  assert.equal(body.capabilities.tests, false);
  assert.equal(body.capabilities.build, false);
  assert.equal(body.projects, 0);
});

test('creating a project persists a real plan and queue', async () => {
  const env = { FILES: fakeFiles() };
  const { response, body } = await createProject(env);
  assert.equal(response.status, 201);
  assert.ok(body.project.id);
  assert.ok(body.queue.tasks.brief);
  assert.ok(body.queue.tasks.scaffold, 'planning queue must include execution stages');
  const stored = JSON.parse(env.FILES.store.get(`builder/projects/${body.project.id}.json`).body);
  assert.equal(stored.plan.brief, BRIEF);
  assert.equal(stored.queue.tasks.brief.status, 'queued');
  const index = JSON.parse(env.FILES.store.get('builder/index.json').body);
  assert.deepEqual(index, [body.project.id]);
});

test('invalid input is rejected with a specific status and message', async () => {
  const env = { FILES: fakeFiles() };
  const malformed = await call(env, '/builder-api/projects', { method: 'POST', body: '{not json' });
  assert.equal(malformed.status, 422);
  assert.match((await malformed.json()).error, /JSON brief/);

  const empty = await createProject(env, { brief: '   ' });
  assert.equal(empty.response.status, 422);
  assert.match(empty.body.error, /brief is required/);

  const unknownType = await createProject(env, { brief: BRIEF, projectTypeId: 'not-a-type' });
  assert.equal(unknownType.response.status, 422);
  assert.match(unknownType.body.error, /Unknown project type/);
});

test('unknown and malformed project ids do not read outside their namespace', async () => {
  const env = { FILES: fakeFiles() };
  const invalid = await call(env, '/builder-api/projects/..%2Findex');
  assert.equal(invalid.status, 400);
  const missing = await call(env, '/builder-api/projects/valid-looking-id');
  assert.equal(missing.status, 404);
  const route = await call(env, '/builder-api/unknown');
  assert.equal(route.status, 404);
});

test('planning stages pass, executor stages are blocked with a reason', async () => {
  const env = { FILES: fakeFiles() };
  const { body } = await createProject(env);
  let task = null;
  for (let index = 0; index < 14; index += 1) {
    const response = await call(env, `/builder-api/projects/${body.project.id}/step`, { method: 'POST' });
    const stepped = await response.json();
    task = stepped.task;
    if (task?.status === 'blocked') break;
    assert.equal(task.status, 'passed', `stage ${task.id} failed: ${task.output}`);
  }
  assert.ok(task, 'no stage ran');
  assert.equal(task.status, 'blocked', `reached ${task.id} (${task.status}) without a blocked executor stage`);
  assert.equal(task.error, 'Requires the local executor.');
  assert.match(task.output, /local execution server/);
});

test('state survives independent requests and run stops at the blocked stage', async () => {
  const env = { FILES: fakeFiles() };
  const { body } = await createProject(env);
  const first = await call(env, `/builder-api/projects/${body.project.id}/run`, { method: 'POST' });
  const run = await first.json();
  assert.equal(first.status, 200);
  assert.ok(run.steps >= 1);
  assert.ok(['blocked', 'active', 'queued'].includes(run.project.status));

  const fetched = await call(env, `/builder-api/projects/${body.project.id}`);
  const persisted = await fetched.json();
  assert.equal(fetched.status, 200);
  const blocked = Object.values(persisted.queue.tasks).find((task) => task.status === 'blocked');
  assert.ok(blocked, 'blocked stage must be persisted');
  assert.equal(persisted.project.id, body.project.id);
});

test('corrupted index and project records are skipped, never fatal', async () => {
  const env = { FILES: fakeFiles({ 'builder/index.json': { body: '{broken' } }) };
  const health = await call(env, '/builder-api/health');
  assert.equal((await health.json()).projects, 0);
  const list = await call(env, '/builder-api/projects');
  assert.equal(list.status, 200);
  assert.deepEqual((await list.json()).projects, []);

  const { body } = await createProject(env);
  // Truncate a stored record the way an interrupted write would.
  env.FILES.store.get(`builder/projects/${body.project.id}.json`).body = '{"id":';
  const after = await call(env, '/builder-api/projects');
  const listed = await after.json();
  assert.equal(after.status, 200);
  assert.ok(!listed.projects.some((project) => project.id === body.project.id));
  const single = await call(env, `/builder-api/projects/${body.project.id}`);
  assert.equal(single.status, 404);
});

test('advertised preview and export URLs answer 501, never a hidden 404', async () => {
  const env = { FILES: fakeFiles() };
  const { body } = await createProject(env);
  for (const path of [`/builder-api/projects/${body.project.id}/preview/`, `/builder-api/projects/${body.project.id}/export`]) {
    const response = await call(env, path);
    assert.equal(response.status, 501, `${path} returned ${response.status}`);
    assert.match((await response.json()).error, /hosted runtime/);
  }
});

test('a project without attached storage fails loudly, not with a 404', async () => {
  const response = await call({}, '/builder-api/health');
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /storage is not attached/);
});
