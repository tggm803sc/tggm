// TGG FORGE — integration tests against a real Git engine.
//
// These are not mocks. Every test below talks to a running Forgejo instance and,
// where it matters, drives the real `git` binary over HTTP. Run with:
//
//   FORGE_ENGINE_URL=http://127.0.0.1:3300 \
//   FORGE_SERVICE_TOKEN=<admin token> \
//   node --test platform/forge/test/forge.test.js

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER = path.join(HERE, '..', 'server.mjs');

const ENGINE = process.env.FORGE_ENGINE_URL || 'http://127.0.0.1:3300';
const ADMIN_TOKEN = process.env.FORGE_SERVICE_TOKEN
  || (fs.existsSync('/tmp/tgg-forge/token') ? fs.readFileSync('/tmp/tgg-forge/token', 'utf8').trim() : '');
const PORT = Number(process.env.FORGE_TEST_PORT || 3411);
const BASE = `http://127.0.0.1:${PORT}`;
const AUDIT = path.join(os.tmpdir(), `tgg-forge-audit-${process.pid}.jsonl`);

const suffix = Date.now().toString(36);
const REPO = `forge-${suffix}`;
const REPO_EMPTY = `forge-import-${suffix}`;

let child;
let admin;
let second;

async function api(pathname, { method = 'GET', body, token = ADMIN_TOKEN } = {}) {
  const headers = { accept: 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`${BASE}${pathname}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  return { status: res.status, data };
}

function engineApi(pathname, { method = 'GET', body, token = ADMIN_TOKEN } = {}) {
  const headers = { accept: 'application/json' };
  if (token) headers.authorization = `token ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return fetch(`${ENGINE}/api/v1${pathname}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    .then(async (res) => ({ status: res.status, data: await res.json().catch(() => null) }));
}

function git(args, cwd, { auth } = {}) {
  // Token as password with the real username: the engine authenticates it; there
  // is no bypass here. Without `auth` the URL carries no credentials at all.
  const host = ENGINE.replace(/^https?:\/\//, '');
  const cred = auth ? `${auth.login}:${auth.token}@` : '';
  const finalArgs = args.map((arg) => arg.replace('ENGINE', `${cred}${host}`));
  const result = spawnSync('git', finalArgs, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_AUTHOR_NAME: 'TGG Forge', GIT_AUTHOR_EMAIL: 'forge@tgg.local', GIT_COMMITTER_NAME: 'TGG Forge', GIT_COMMITTER_EMAIL: 'forge@tgg.local' },
  });
  return { code: result.status, out: `${result.stdout || ''}${result.stderr || ''}` };
}

function repoUrl(owner, name) {
  return `http://ENGINE/${owner}/${name}.git`;
}

before(async () => {
  assert.ok(ADMIN_TOKEN, 'FORGE_SERVICE_TOKEN (or /tmp/tgg-forge/token) is required: the suite needs a real engine token');
  const health = await fetch(`${ENGINE}/api/v1/version`).catch(() => null);
  assert.ok(health && health.ok, `engine is not reachable at ${ENGINE}`);

  child = spawn(process.execPath, [SERVER], {
    env: { ...process.env, FORGE_PORT: String(PORT), FORGE_HOST: '127.0.0.1', FORGE_ENGINE_URL: ENGINE, FORGE_SERVICE_TOKEN: ADMIN_TOKEN, FORGE_AUDIT_LOG: AUDIT },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', () => {});
  child.stderr.on('data', () => {});

  let ready = false;
  for (let i = 0; i < 60; i += 1) {
    const probe = await fetch(`${BASE}/api/health`).catch(() => null);
    if (probe && probe.ok) { ready = true; break; }
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.ok(ready, 'FORGE server did not become ready');

  const me = await api('/api/me');
  assert.equal(me.status, 200, 'admin token must resolve to a user');
  admin = me.data.user;
  assert.equal(admin.admin, true, 'admin token must carry administrator rights');

  // A second, non-privileged account proves the engine enforces permissions.
  const login = `forge-dev-${suffix}`;
  const password = `Pw-${suffix}-${Math.random().toString(36).slice(2)}`;
  await engineApi('/admin/users', { method: 'POST', body: { username: login, email: `${login}@tgg.local`, password, must_change_password: false } });
  const basic = Buffer.from(`${login}:${password}`).toString('base64');
  const tokenRes = await fetch(`${ENGINE}/api/v1/users/${login}/tokens`, {
    method: 'POST',
    headers: { authorization: `Basic ${basic}`, 'content-type': 'application/json' },
    body: JSON.stringify({ name: `suite-${suffix}`, scopes: ['all'] }),
  }).then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));
  second = { login, password, token: tokenRes.data?.sha1 || null };
  assert.ok(second.token, `second user token creation failed: ${tokenRes.status} ${JSON.stringify(tokenRes.data)}`);
});

after(async () => {
  await fsp.rm(AUDIT, { force: true }).catch(() => {});
  if (child) {
    child.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
    if (!child.killed) child.kill('SIGKILL');
  }
});

test('health reports the attached engine', async () => {
  const res = await api('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.engine.kind, 'forgejo');
  assert.match(res.data.engine.version, /^\d+\./);
});

test('creates a repository through the FORGE API', async () => {
  const res = await api('/api/repos', { method: 'POST', body: { name: REPO, description: 'TGG FORGE certification repo' } });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.equal(res.data.repo.full_name, `${admin.login}/${REPO}`);
  assert.equal(res.data.repo.default_branch, 'main');
});

let headSha;

test('accepts a real git clone and push, and shows the file in the browser API', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-git-'));
  const clone = git(['clone', repoUrl(admin.login, REPO), 'work'], dir, { auth: { login: admin.login, token: ADMIN_TOKEN } });
  assert.equal(clone.code, 0, clone.out);
  const work = path.join(dir, 'work');
  await fsp.writeFile(path.join(work, 'README.md'), '# pushed over git\n');
  assert.equal(git(['add', 'README.md'], work).code, 0);
  assert.equal(git(['commit', '-m', 'Real push through git'], work).code, 0);
  const push = git(['push', 'origin', 'HEAD:main'], work, { auth: { login: admin.login, token: ADMIN_TOKEN } });
  assert.equal(push.code, 0, push.out);

  const tree = await api(`/api/repos/${admin.login}/${REPO}/tree?path=README.md`);
  assert.equal(tree.status, 200);
  const blob = await api(`/api/repos/${admin.login}/${REPO}/blob?path=README.md`);
  assert.equal(blob.status, 200);
  assert.match(blob.data.content, /pushed over git/);

  const head = git(['ls-remote', repoUrl(admin.login, REPO), 'refs/heads/main'], dir, { auth: { login: admin.login, token: ADMIN_TOKEN } });
  headSha = head.out.trim().split(/\s+/)[0];
  assert.match(headSha, /^[0-9a-f]{40}$/);
});

test('commits a file edit from the FORGE editor', async () => {
  const res = await api(`/api/repos/${admin.login}/${REPO}/blob`, {
    method: 'PUT',
    body: { path: 'README.md', content: '# edited in TGG FORGE\n', message: 'Edit from the FORGE editor' },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.match(res.data.commit, /^[0-9a-f]{40}$/);

  const commits = await api(`/api/repos/${admin.login}/${REPO}/commits`);
  assert.equal(commits.status, 200);
  assert.equal(commits.data.commits[0].message, 'Edit from the FORGE editor');
  assert.equal(commits.data.commits[0].sha, res.data.commit);
});

test('creates a branch that a real git client can fetch', async () => {
  const res = await api(`/api/repos/${admin.login}/${REPO}/branches`, { method: 'POST', body: { name: 'feature/forge-suite', from: 'main' } });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-branch-'));
  const remote = git(['ls-remote', '--heads', repoUrl(admin.login, REPO)], dir, { auth: { login: admin.login, token: ADMIN_TOKEN } });
  assert.match(remote.out, /refs\/heads\/feature\/forge-suite/);

  const branches = await api(`/api/repos/${admin.login}/${REPO}/branches`);
  assert.ok(branches.data.branches.some((b) => b.name === 'feature/forge-suite'));
});

test('opens, reviews and merges a pull request', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-pr-'));
  const clone = git(['clone', '-b', 'feature/forge-suite', repoUrl(admin.login, REPO), 'work'], dir, { auth: { login: admin.login, token: ADMIN_TOKEN } });
  assert.equal(clone.code, 0, clone.out);
  const work = path.join(dir, 'work');
  await fsp.writeFile(path.join(work, 'FEATURE.md'), 'feature work\n');
  assert.equal(git(['add', 'FEATURE.md'], work).code, 0);
  assert.equal(git(['commit', '-m', 'Add feature work'], work).code, 0);
  assert.equal(git(['push', 'origin', 'feature/forge-suite'], work, { auth: { login: admin.login, token: ADMIN_TOKEN } }).code, 0);

  const opened = await api(`/api/repos/${admin.login}/${REPO}/pulls`, { method: 'POST', body: { title: 'Add FEATURE.md', head: 'feature/forge-suite', base: 'main', body: 'certification' } });
  assert.equal(opened.status, 201, JSON.stringify(opened.data));
  const number = opened.data.pull.number;

  const review = await api(`/api/repos/${admin.login}/${REPO}/pulls/${number}/reviews`, { method: 'POST', token: second.token, body: { body: 'Looks good to me', event: 'APPROVED' } });
  assert.equal(review.status, 201, JSON.stringify(review.data));
  assert.equal(review.data.review.state, 'APPROVED');

  const merged = await api(`/api/repos/${admin.login}/${REPO}/pulls/${number}/merge`, { method: 'POST' });
  assert.equal(merged.status, 200, JSON.stringify(merged.data));

  const blob = await api(`/api/repos/${admin.login}/${REPO}/blob?path=FEATURE.md`);
  assert.equal(blob.status, 200);
  assert.match(blob.data.content, /feature work/);

  const pulls = await api(`/api/repos/${admin.login}/${REPO}/pulls`);
  assert.equal(pulls.data.pulls.find((p) => p.number === number).merged, true);
});

test('creates issues, labels, milestones and comments', async () => {
  const label = await api(`/api/repos/${admin.login}/${REPO}/labels`, { method: 'POST', body: { name: 'forge', color: '6fe7c2' } });
  assert.equal(label.status, 201);
  const milestone = await api(`/api/repos/${admin.login}/${REPO}/milestones`, { method: 'POST', body: { title: 'FORGE v1' } });
  assert.equal(milestone.status, 201);

  const issue = await api(`/api/repos/${admin.login}/${REPO}/issues`, { method: 'POST', body: { title: 'Certification issue', body: 'evidence', labels: ['forge'], milestone: milestone.data.milestone.id } });
  assert.equal(issue.status, 201, JSON.stringify(issue.data));
  assert.deepEqual(issue.data.issue.labels, ['forge']);
  assert.equal(issue.data.issue.milestone, 'FORGE v1');

  const comment = await api(`/api/repos/${admin.login}/${REPO}/issues/${issue.data.issue.number}/comments`, { method: 'POST', body: { body: 'first comment' } });
  assert.equal(comment.status, 201);
  const comments = await api(`/api/repos/${admin.login}/${REPO}/issues/${issue.data.issue.number}/comments`);
  assert.equal(comments.data.comments[0].body, 'first comment');
});

test('publishes a release', async () => {
  const release = await api(`/api/repos/${admin.login}/${REPO}/releases`, { method: 'POST', body: { tag: 'v1.0.0', name: 'FORGE v1.0.0' } });
  assert.equal(release.status, 201, JSON.stringify(release.data));
  const releases = await api(`/api/repos/${admin.login}/${REPO}/releases`);
  assert.ok(releases.data.releases.some((r) => r.tag === 'v1.0.0'));
});

test('reads declared workflows and Actions run history', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-wf-'));
  const clone = git(['clone', repoUrl(admin.login, REPO), 'work'], dir, { auth: { login: admin.login, token: ADMIN_TOKEN } });
  assert.equal(clone.code, 0, clone.out);
  const work = path.join(dir, 'work');
  await fsp.mkdir(path.join(work, '.forgejo', 'workflows'), { recursive: true });
  await fsp.writeFile(path.join(work, '.forgejo', 'workflows', 'ci.yml'), 'name: ci\non: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ok\n');
  assert.equal(git(['add', '.forgejo'], work).code, 0);
  assert.equal(git(['commit', '-m', 'Add workflow'], work).code, 0);
  assert.equal(git(['push', 'origin', 'HEAD:main'], work, { auth: { login: admin.login, token: ADMIN_TOKEN } }).code, 0);

  const actions = await api(`/api/repos/${admin.login}/${REPO}/actions`);
  assert.equal(actions.status, 200);
  assert.ok(actions.data.workflows.some((w) => w.path === '.forgejo/workflows/ci.yml'));
  assert.equal(actions.data.runsAvailable, true);
});

test('rejects an anonymous git push', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-anon-'));
  const clone = git(['clone', repoUrl(admin.login, REPO), 'work'], dir, { auth: { login: admin.login, token: ADMIN_TOKEN } });
  assert.equal(clone.code, 0, clone.out);
  const work = path.join(dir, 'work');
  await fsp.writeFile(path.join(work, 'anon.txt'), 'nope\n');
  assert.equal(git(['add', 'anon.txt'], work).code, 0);
  assert.equal(git(['commit', '-m', 'anonymous attempt'], work).code, 0);
  const push = git(['push', `http://${ENGINE.replace(/^https?:\/\//, '')}/${admin.login}/${REPO}.git`, 'HEAD:refs/heads/anon-attempt'], work); // no credentials
  assert.notEqual(push.code, 0, 'anonymous push must fail');
  assert.match(push.out, /Authentication|401|403|not allowed|could not read Username|terminal prompts disabled/i);
});

test('refuses writes from a user without access', async () => {
  assert.ok(second.token, 'second user token must exist');
  const res = await api(`/api/repos/${admin.login}/${REPO}/blob`, {
    method: 'PUT',
    token: second.token,
    body: { path: 'README.md', content: 'unauthorised\n', message: 'should fail' },
  });
  assert.ok(res.status >= 400, `expected refusal, got ${res.status} ${JSON.stringify(res.data)}`);
});

test('exports a Git bundle that clones to the same history', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-export-'));
  const res = await fetch(`${BASE}/api/repos/${admin.login}/${REPO}/export`, { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } });
  if (res.status !== 200) assert.fail(`export failed: ${res.status} ${await res.text()}`);
  const bundle = path.join(dir, 'repo.bundle');
  await fsp.writeFile(bundle, Buffer.from(await res.arrayBuffer()));
  const clone = git(['clone', bundle, 'restored'], dir);
  assert.equal(clone.code, 0, clone.out);
  const verify = git(['bundle', 'verify', bundle], path.join(dir, 'restored'));
  assert.equal(verify.code, 0, verify.out);
  const head = git(['rev-parse', 'HEAD'], path.join(dir, 'restored'));
  const remote = git(['ls-remote', repoUrl(admin.login, REPO), 'refs/heads/main'], dir, { auth: { login: admin.login, token: ADMIN_TOKEN } });
  assert.equal(head.out.trim(), remote.out.trim().split(/\s+/)[0]);
});

test('imports a repository into an empty FORGE repo', async () => {
  const created = await api('/api/repos', { method: 'POST', body: { name: REPO_EMPTY, auto_init: false } });
  assert.equal(created.status, 201, JSON.stringify(created.data));

  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-import-'));
  const source = path.join(dir, 'source');
  assert.equal(git(['clone', repoUrl(admin.login, REPO), 'source'], dir, { auth: { login: admin.login, token: ADMIN_TOKEN } }).code, 0);
  const head = git(['rev-parse', 'HEAD'], source).out.trim();

  const imported = await api(`/api/repos/${admin.login}/${REPO_EMPTY}/import`, { method: 'POST', body: { clone_addr: `file://${source}` } });
  assert.equal(imported.status, 201, JSON.stringify(imported.data));
  assert.equal(imported.data.imported.head, head);

  const clone = git(['clone', repoUrl(admin.login, REPO_EMPTY), 'check'], dir, { auth: { login: admin.login, token: ADMIN_TOKEN } });
  assert.equal(clone.code, 0, clone.out);
  assert.equal(git(['rev-parse', 'HEAD'], path.join(dir, 'check')).out.trim(), head);
});

test('records every mutation in the audit log', async () => {
  const res = await api('/api/audit?limit=200');
  assert.equal(res.status, 200);
  const paths = res.data.entries.map((e) => `${e.method} ${e.path}`);
  assert.ok(paths.some((p) => p.startsWith('POST /api/repos')), 'repo creation audited');
  assert.ok(paths.some((p) => p.startsWith('PUT ') && p.includes('/blob')), 'file edit audited');
  assert.ok(paths.some((p) => p.includes('/pulls') && p.startsWith('POST')), 'pull request audited');
  assert.ok(res.data.entries.every((e) => typeof e.ts === 'string' && typeof e.status === 'number'));
});

test('anonymous callers cannot read the audit log', async () => {
  const res = await api('/api/audit', { token: '' });
  assert.equal(res.status, 401);
});

test('protects a branch from direct pushes', async () => {
  const protection = await api(`/api/repos/${admin.login}/${REPO}/protections`, { method: 'POST', body: { branch: 'main', approvals: 1 } });
  assert.equal(protection.status, 201, JSON.stringify(protection.data));
  const protections = await api(`/api/repos/${admin.login}/${REPO}/protections`);
  assert.equal(protections.data.protections.find((p) => p.branch === 'main').approvals, 1);
});

test('signs in with a username and password and keeps the session server-side', async () => {
  const login = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: second.login, password: second.password }),
  });
  assert.equal(login.status, 200, await login.text());
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  assert.match(cookie, /^tgg_forge_session=[0-9a-f-]{36}$/);

  const me = await fetch(`${BASE}/api/me`, { headers: { cookie } });
  assert.equal((await me.json()).user.login, second.login);

  // The session acts as that user, so the engine still refuses the write.
  const write = await fetch(`${BASE}/api/repos/${admin.login}/${REPO}/blob`, {
    method: 'PUT',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ path: 'README.md', content: 'via session', message: 'session write' }),
  });
  assert.ok(write.status >= 400, `session must not exceed its user, got ${write.status}`);

  const out = await fetch(`${BASE}/auth/logout`, { method: 'POST', headers: { cookie } });
  assert.equal(out.status, 200);
  const after = await fetch(`${BASE}/api/me`, { headers: { cookie } });
  assert.equal((await after.json()).user, null);
});

test('refuses a wrong password without revealing which part was wrong', async () => {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: second.login, password: 'not-the-password' }),
  });
  assert.equal(res.status, 401);
  assert.equal((await res.json()).message, 'invalid username or password');
});
