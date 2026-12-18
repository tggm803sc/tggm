// TGG FORGE — application server.
//
// Sits in front of the Git engine and provides the TGG experience: a branded
// API, per-user token authentication (the engine enforces permissions), an
// append-only audit log, and repository import/export that uses Git itself.
//
// Run: FORGE_ENGINE_URL=http://127.0.0.1:3300 FORGE_SERVICE_TOKEN=... node platform/forge/server.mjs

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ForgejoEngine, EngineError } from './engine.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(HERE, 'web');

const config = {
  port: Number(process.env.FORGE_PORT || 3400),
  host: process.env.FORGE_HOST || '0.0.0.0',
  engineUrl: process.env.FORGE_ENGINE_URL || 'http://127.0.0.1:3300',
  serviceToken: process.env.FORGE_SERVICE_TOKEN || null,
  auditLog: process.env.FORGE_AUDIT_LOG || path.join(os.tmpdir(), 'tgg-forge-audit.jsonl'),
  maxBody: 2 * 1024 * 1024,
};

const engine = new ForgejoEngine({ baseUrl: config.engineUrl, serviceToken: config.serviceToken });

// ------------------------------------------------------------- sessions ---
//
// Users sign in with their engine username and password. The server exchanges
// them, once, for an engine token and keeps that token in memory against an
// opaque session id in an HttpOnly cookie. The password is never stored, never
// logged and never leaves this request.

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const sessions = new Map(); // sid -> { token, user, expires }
const loginAttempts = new Map(); // ip -> { failures, blockedUntil }

function parseCookies(req) {
  const map = new Map();
  for (const part of String(req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0) map.set(part.slice(0, index).trim(), part.slice(index + 1).trim());
  }
  return map;
}

function sessionFor(req) {
  const sid = parseCookies(req).get('tgg_forge_session');
  if (!sid) return null;
  const hit = sessions.get(sid);
  if (!hit) return null;
  if (hit.expires < Date.now()) {
    sessions.delete(sid);
    return null;
  }
  return { sid, ...hit };
}

function sessionCookie(req, sid, maxAgeSeconds) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket.encrypted);
  return `tgg_forge_session=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`;
}

function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
}

async function resolveUser(req) {
  const token = bearer(req);
  if (token) return { token, user: await identity(token) };
  const session = sessionFor(req);
  return session ? { token: session.token, user: session.user } : { token: null, user: null };
}

async function authLogin(req, res) {
  const ip = clientIp(req);
  const attempt = loginAttempts.get(ip);
  if (attempt && attempt.blockedUntil > Date.now()) {
    return sendJson(res, 429, { message: 'too many failed sign-ins; try again in a few minutes' });
  }
  const input = await body(req);
  const username = String(input.username || '').trim();
  const password = String(input.password || '');
  if (!username || !password) return sendJson(res, 400, { message: 'username and password are required' });

  const started = Date.now();
  const minted = await engine.mintToken(username, password, `forge-session-${started}`);
  if (!minted.ok || !minted.data?.sha1) {
    const failures = (attempt?.failures || 0) + 1;
    loginAttempts.set(ip, { failures, blockedUntil: failures >= 5 ? Date.now() + 5 * 60 * 1000 : 0 });
    await audit({ user: username, method: 'POST', path: '/auth/login', status: 401, ms: Date.now() - started });
    return sendJson(res, 401, { message: 'invalid username or password' });
  }

  const me = await engine.whoami(minted.data.sha1);
  if (me.status !== 200 || !me.data) return sendJson(res, 502, { message: 'engine rejected the new session' });
  const user = { login: me.data.login, id: me.data.id, admin: Boolean(me.data.is_admin), email: me.data.email || null, avatar: me.data.avatar_url || null };
  const sid = crypto.randomUUID();
  sessions.set(sid, { token: minted.data.sha1, user, expires: Date.now() + SESSION_TTL_MS });
  loginAttempts.delete(ip);
  await audit({ user: user.login, method: 'POST', path: '/auth/login', status: 200, ms: Date.now() - started });
  return sendJson(res, 200, { user }, { 'set-cookie': sessionCookie(req, sid, Math.floor(SESSION_TTL_MS / 1000)) });
}

async function authLogout(req, res) {
  const sid = parseCookies(req).get('tgg_forge_session');
  if (sid) sessions.delete(sid);
  await audit({ user: 'session', method: 'POST', path: '/auth/logout', status: 200, ms: 0 });
  return sendJson(res, 200, { signedOut: true }, { 'set-cookie': sessionCookie(req, '', 0) });
}

// ---------------------------------------------------------------- audit ---

async function audit(entry) {
  const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n';
  await fsp.appendFile(config.auditLog, line, { mode: 0o600 }).catch(() => {});
}

async function readAudit(limit = 50) {
  try {
    const text = await fsp.readFile(config.auditLog, 'utf8');
    return text.trim().split('\n').filter(Boolean).slice(-limit).reverse().map((line) => {
      try { return JSON.parse(line); } catch { return { raw: line }; }
    });
  } catch {
    return [];
  }
}

// ----------------------------------------------------------- identity ---

const identityCache = new Map(); // token -> { user, expires }

async function identity(token) {
  if (!token) return null;
  const hit = identityCache.get(token);
  if (hit && hit.expires > Date.now()) return hit.user;
  const res = await engine.whoami(token);
  if (res.status !== 200 || !res.data) return null;
  const user = {
    login: res.data.login,
    id: res.data.id,
    admin: Boolean(res.data.is_admin),
    email: res.data.email || null,
    avatar: res.data.avatar_url || null,
  };
  identityCache.set(token, { user, expires: Date.now() + 30_000 });
  return user;
}

function bearer(req) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (match) return match[1].trim();
  const raw = req.headers['x-tgg-token'];
  return typeof raw === 'string' && raw ? raw.trim() : null;
}

// -------------------------------------------------------------- helpers ---

function sendJson(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

function engineStatus(err) {
  if (err instanceof EngineError) return { status: err.status, message: typeof err.body === 'string' ? err.body : err.body?.message || err.message };
  return { status: 502, message: err?.message || 'engine unavailable' };
}

async function body(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > config.maxBody) throw Object.assign(new Error('request body too large'), { status: 413 });
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('invalid JSON body'), { status: 400 });
  }
}

function gitAuthUrl(owner, repo, token) {
  const url = new URL(`${engine.baseUrl}/${owner}/${repo}.git`);
  url.username = token || '';
  return url.toString();
}

function run(cmd, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (err) => resolve({ code: -1, stdout, stderr: stderr + err.message }));
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

// --------------------------------------------------------------- routes ---

const routes = [];
function route(method, pattern, handler, { auth = false, admin = false } = {}) {
  const keys = [];
  const regex = new RegExp('^' + pattern.replace(/:([a-z]+)/gi, (_, key) => {
    keys.push(key);
    return '([^/]+)';
  }) + '$');
  routes.push({ method, regex, keys, handler, auth, admin });
}

// Health needs no authentication: it reports the engine we are attached to.
route('GET', '/api/health', async () => {
  const version = await engine.version().catch(() => ({ status: 503, data: null }));
  return {
    status: version.status === 200 ? 200 : 503,
    body: {
      service: 'tgg-forge',
      engine: { kind: 'forgejo', version: version.data?.version || null, url: engine.baseUrl },
      auditLog: config.auditLog,
    },
  };
});

route('GET', '/api/me', async ({ user }) => ({ body: { user } }));

route('GET', '/api/audit', async ({ query }) => ({ body: { entries: await readAudit(Number(query.get('limit') || 50)) } }), { auth: true, admin: true });

route('GET', '/api/repos', async ({ user, token, query }) => {
  const owner = query.get('owner');
  const res = owner
    ? await engine.listRepos(token, { owner })
    : user
      ? await engine.api('GET', '/user/repos', { token, query: { limit: 50 } })
      : await engine.api('GET', '/repos/search', { token, query: { limit: 50 } });
  if (!res.ok) return { status: res.status, body: res.data };
  const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
  return { body: { repos: list.map(shapeRepo) } };
});

route('POST', '/api/repos', async ({ token, user, body: input }) => {
  if (!user) return { status: 401, body: { message: 'authentication required' } };
  const name = String(input.name || '').trim();
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(name)) return { status: 400, body: { message: 'repository name must be 1-100 of A-Z a-z 0-9 . _ -' } };
  const res = await engine.createRepo(token, {
    name,
    description: input.description || '',
    private: Boolean(input.private),
    auto_init: input.auto_init !== false,
    default_branch: 'main',
  });
  if (!res.ok) return { status: res.status, body: res.data };
  return { status: 201, body: { repo: shapeRepo(res.data) } };
});

route('GET', '/api/repos/:owner/:repo', async ({ token, params }) => {
  const res = await engine.repo(token, params.owner, params.repo);
  if (!res.ok) return { status: res.status, body: res.data };
  const [branches, commits] = await Promise.all([
    engine.branches(token, params.owner, params.repo),
    engine.commits(token, params.owner, params.repo, { ref: res.data.default_branch, limit: 1 }),
  ]);
  return {
    body: {
      repo: shapeRepo(res.data),
      branches: branches.ok ? (branches.data || []).map((b) => ({ name: b.name, sha: b.commit?.id })) : [],
      latest: commits.ok && commits.data?.[0] ? shapeCommit(commits.data[0]) : null,
    },
  };
});

route('GET', '/api/repos/:owner/:repo/tree', async ({ token, params, query }) => {
  const res = await engine.contents(token, params.owner, params.repo, { path: query.get('path') || '', ref: query.get('ref') || undefined });
  if (!res.ok) return { status: res.status, body: res.data };
  const entries = (Array.isArray(res.data) ? res.data : [res.data]).map((entry) => ({
    type: entry.type === 'dir' ? 'dir' : entry.type === 'symlink' ? 'symlink' : 'file',
    name: entry.name,
    path: entry.path,
    size: entry.size || 0,
    sha: entry.sha,
  }));
  return { body: { ref: query.get('ref') || null, entries } };
});

route('GET', '/api/repos/:owner/:repo/blob', async ({ token, params, query }) => {
  const filePath = query.get('path');
  if (!filePath) return { status: 400, body: { message: 'path is required' } };
  const res = await engine.contents(token, params.owner, params.repo, { path: filePath, ref: query.get('ref') || undefined });
  if (!res.ok) return { status: res.status, body: res.data };
  if (Array.isArray(res.data)) return { status: 400, body: { message: 'path is a directory' } };
  const binary = res.data.encoding === 'base64' && res.data.content === '';
  const raw = res.data.content ? Buffer.from(res.data.content, 'base64') : Buffer.alloc(0);
  const text = binary ? '' : raw.toString('utf8');
  return {
    body: {
      path: res.data.path,
      sha: res.data.sha,
      size: res.data.size,
      binary,
      content: text,
      truncated: res.data.size > config.maxBody,
    },
  };
});

route('PUT', '/api/repos/:owner/:repo/blob', async ({ token, params, body: input }) => {
  const filePath = String(input.path || '').trim();
  if (!filePath) return { status: 400, body: { message: 'path is required' } };
  if (typeof input.content !== 'string') return { status: 400, body: { message: 'content must be a string' } };
  const res = await engine.putFile(token, params.owner, params.repo, {
    path: filePath,
    content: input.content,
    message: input.message || `Edit ${filePath} in TGG FORGE`,
    ref: input.ref || undefined,
  });
  if (!res.ok) return { status: res.status, body: res.data };
  return { status: 201, body: { commit: res.data.commit?.sha || null, path: filePath } };
}, { auth: true });

route('GET', '/api/repos/:owner/:repo/commits', async ({ token, params, query }) => {
  const res = await engine.commits(token, params.owner, params.repo, { ref: query.get('ref') || undefined, limit: Number(query.get('limit') || 30) });
  if (!res.ok) return { status: res.status, body: res.data };
  return { body: { commits: (res.data || []).map(shapeCommit) } };
});

route('GET', '/api/repos/:owner/:repo/commits/:sha', async ({ token, params }) => {
  const res = await engine.commit(token, params.owner, params.repo, params.sha);
  if (!res.ok) return { status: res.status, body: res.data };
  return {
    body: {
      sha: res.data.sha,
      message: res.data.commit?.message || '',
      author: res.data.commit?.author || null,
      files: (res.data.files || []).map((file) => ({ filename: file.filename, status: file.status, additions: file.additions, deletions: file.deletions, patch: file.patch || '' })),
    },
  };
});

route('GET', '/api/repos/:owner/:repo/branches', async ({ token, params }) => {
  const res = await engine.branches(token, params.owner, params.repo);
  if (!res.ok) return { status: res.status, body: res.data };
  return { body: { branches: (res.data || []).map((b) => ({ name: b.name, sha: b.commit?.id })) } };
});

route('POST', '/api/repos/:owner/:repo/branches', async ({ token, params, body: input }) => {
  const name = String(input.name || '').trim();
  if (!name) return { status: 400, body: { message: 'name is required' } };
  const res = await engine.createBranch(token, params.owner, params.repo, { branch: name, from: input.from || 'main' });
  if (!res.ok) return { status: res.status, body: res.data };
  return { status: 201, body: { branch: { name: res.data.name, sha: res.data.commit?.id } } };
}, { auth: true });

route('GET', '/api/repos/:owner/:repo/pulls', async ({ token, params, query }) => {
  const res = await engine.pulls(token, params.owner, params.repo, query.get('state') || 'all');
  if (!res.ok) return { status: res.status, body: res.data };
  return { body: { pulls: (res.data || []).map(shapeIssue) } };
});

route('POST', '/api/repos/:owner/:repo/pulls', async ({ token, params, body: input }) => {
  const res = await engine.createPull(token, params.owner, params.repo, {
    title: input.title,
    body: input.body || '',
    head: input.head,
    base: input.base || 'main',
  });
  if (!res.ok) return { status: res.status, body: res.data };
  return { status: 201, body: { pull: shapeIssue(res.data) } };
}, { auth: true });

route('POST', '/api/repos/:owner/:repo/pulls/:index/merge', async ({ token, params }) => {
  const res = await engine.mergePull(token, params.owner, params.repo, params.index);
  if (!res.ok) return { status: res.status, body: res.data };
  return { body: { merged: true } };
}, { auth: true });

route('POST', '/api/repos/:owner/:repo/pulls/:index/reviews', async ({ token, params, body: input }) => {
  const res = await engine.reviewPull(token, params.owner, params.repo, params.index, { body: input.body || '', event: input.event || 'COMMENT' });
  if (!res.ok) return { status: res.status, body: res.data };
  return { status: 201, body: { review: { id: res.data.id, state: res.data.state } } };
}, { auth: true });

route('GET', '/api/repos/:owner/:repo/issues', async ({ token, params, query }) => {
  const res = await engine.issues(token, params.owner, params.repo, query.get('state') || 'all');
  if (!res.ok) return { status: res.status, body: res.data };
  return { body: { issues: (res.data || []).filter((i) => !i.pull_request).map(shapeIssue) } };
});

route('POST', '/api/repos/:owner/:repo/issues', async ({ token, params, body: input }) => {
  const payload = { title: input.title, body: input.body || '' };
  if (Array.isArray(input.labels) && input.labels.length) {
    // The engine keys labels by id; callers speak names.
    const known = await engine.labels(token, params.owner, params.repo);
    const byName = new Map((known.ok ? known.data || [] : []).map((label) => [label.name, label.id]));
    const ids = input.labels.map((name) => byName.get(name)).filter((id) => Number.isInteger(id));
    if (ids.length !== input.labels.length) return { status: 400, body: { message: `unknown label(s): ${input.labels.filter((n) => !byName.has(n)).join(', ')}` } };
    payload.labels = ids;
  }
  if (input.milestone) payload.milestone = Number(input.milestone);
  const res = await engine.createIssue(token, params.owner, params.repo, payload);
  if (!res.ok) return { status: res.status, body: res.data };
  return { status: 201, body: { issue: shapeIssue(res.data) } };
}, { auth: true });

route('GET', '/api/repos/:owner/:repo/issues/:index/comments', async ({ token, params }) => {
  const res = await engine.comments(token, params.owner, params.repo, params.index);
  if (!res.ok) return { status: res.status, body: res.data };
  return { body: { comments: (res.data || []).map((c) => ({ id: c.id, user: c.user?.login, body: c.body, created: c.created_at })) } };
});

route('POST', '/api/repos/:owner/:repo/issues/:index/comments', async ({ token, params, body: input }) => {
  const res = await engine.comment(token, params.owner, params.repo, params.index, String(input.body || ''));
  if (!res.ok) return { status: res.status, body: res.data };
  return { status: 201, body: { comment: { id: res.data.id } } };
}, { auth: true });

route('GET', '/api/repos/:owner/:repo/labels', async ({ token, params }) => {
  const res = await engine.labels(token, params.owner, params.repo);
  if (!res.ok) return { status: res.status, body: res.data };
  return { body: { labels: (res.data || []).map((l) => ({ id: l.id, name: l.name, color: l.color })) } };
});

route('POST', '/api/repos/:owner/:repo/labels', async ({ token, params, body: input }) => {
  const res = await engine.createLabel(token, params.owner, params.repo, { name: input.name, color: input.color || '6fe7c2', description: input.description || '' });
  if (!res.ok) return { status: res.status, body: res.data };
  return { status: 201, body: { label: { id: res.data.id, name: res.data.name } } };
}, { auth: true });

route('GET', '/api/repos/:owner/:repo/milestones', async ({ token, params }) => {
  const res = await engine.milestones(token, params.owner, params.repo);
  if (!res.ok) return { status: res.status, body: res.data };
  return { body: { milestones: (res.data || []).map((m) => ({ id: m.id, title: m.title, state: m.state, open: m.open_issues, closed: m.closed_issues })) } };
});

route('POST', '/api/repos/:owner/:repo/milestones', async ({ token, params, body: input }) => {
  const res = await engine.createMilestone(token, params.owner, params.repo, { title: input.title, description: input.description || '' });
  if (!res.ok) return { status: res.status, body: res.data };
  return { status: 201, body: { milestone: { id: res.data.id, title: res.data.title } } };
}, { auth: true });

route('GET', '/api/repos/:owner/:repo/releases', async ({ token, params }) => {
  const res = await engine.releases(token, params.owner, params.repo);
  if (!res.ok) return { status: res.status, body: res.data };
  return { body: { releases: (res.data || []).map((r) => ({ id: r.id, tag: r.tag_name, name: r.name, draft: r.draft, prerelease: r.prerelease, created: r.created_at })) } };
});

route('POST', '/api/repos/:owner/:repo/releases', async ({ token, params, body: input }) => {
  const res = await engine.createRelease(token, params.owner, params.repo, { tag_name: input.tag, name: input.name || input.tag, body: input.body || '', target_commitish: input.target || 'main', draft: false });
  if (!res.ok) return { status: res.status, body: res.data };
  return { status: 201, body: { release: { id: res.data.id, tag: res.data.tag_name } } };
}, { auth: true });

route('GET', '/api/repos/:owner/:repo/actions', async ({ token, params }) => {
  const [runs, workflows] = await Promise.all([engine.runs(token, params.owner, params.repo), declaredWorkflows(token, params.owner, params.repo)]);
  return {
    body: {
      runner: { attached: false, note: 'Forgejo Actions runner connects separately (act_runner); declared workflows are read from the repository.' },
      runs: runs.ok ? (runs.data?.workflow_runs || []).map(shapeRun) : [],
      runsAvailable: runs.ok,
      workflows,
    },
  };
});

route('GET', '/api/repos/:owner/:repo/protections', async ({ token, params }) => {
  const res = await engine.protections(token, params.owner, params.repo);
  if (!res.ok) return { status: res.status, body: res.data };
  return { body: { protections: (res.data || []).map((p) => ({ branch: p.branch_name, push: p.enable_push, approvals: p.required_approvals, rule: p.rule_name })) } };
});

route('POST', '/api/repos/:owner/:repo/protections', async ({ token, params, body: input }) => {
  const res = await engine.protect(token, params.owner, params.repo, {
    branch_name: input.branch,
    enable_push: Boolean(input.push),
    required_approvals: Number(input.approvals || 0),
    enable_approvals_whitelist: false,
    block_on_rejected_reviews: true,
    dismiss_stale_approvals: true,
    require_signed_commits: false,
  });
  if (!res.ok) return { status: res.status, body: res.data };
  return { status: 201, body: { protection: { branch: res.data.branch_name, approvals: res.data.required_approvals } } };
}, { auth: true });

// Import: Git plumbing, so it works for any reachable Git URL (https, ssh, file).
route('POST', '/api/repos/:owner/:repo/import', async ({ token, user, params, body: input }) => {
  if (!user) return { status: 401, body: { message: 'authentication required' } };
  const source = String(input.clone_addr || '').trim();
  if (!/^(https?:\/\/|git@|ssh:\/\/|file:\/\/)/.test(source)) return { status: 400, body: { message: 'clone_addr must be an http(s), ssh, git@ or file URL' } };
  const target = `${engine.baseUrl.replace(/^https?:\/\//, '')}/${user.login}/${params.repo}.git`;
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'tgg-forge-import-'));
  try {
    const mirror = path.join(tmp, 'mirror.git');
    const clone = await run('git', ['clone', '--mirror', source, mirror]);
    if (clone.code !== 0) return { status: 400, body: { message: 'clone failed', detail: clone.stderr.slice(0, 400) } };
    const head = await run('git', ['--git-dir', mirror, 'rev-parse', 'HEAD']);
    if (head.code !== 0) return { status: 400, body: { message: 'source has no HEAD commit', detail: head.stderr.slice(0, 400) } };
    const auth = new URL(gitAuthUrl(user.login, params.repo, token));
    auth.username = user.login;
    auth.password = token;
    const push = await run('git', ['--git-dir', mirror, 'push', '--mirror', auth.toString()]);
    if (push.code !== 0) return { status: 502, body: { message: 'push to engine failed', detail: push.stderr.replaceAll(token || '\u0000', '***').slice(0, 400) } };
    return { status: 201, body: { imported: { source, repo: `${user.login}/${params.repo}`, head: head.stdout.trim() } } };
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true });
  }
}, { auth: true });

// Export: a real Git bundle of every ref, streamed to the caller.
route('GET', '/api/repos/:owner/:repo/export', async ({ token, user, params, res }) => {
  if (!user) return { status: 401, body: { message: 'authentication required' } };
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'tgg-forge-export-'));
  const mirror = path.join(tmp, 'mirror.git');
  const bundle = path.join(tmp, 'repo.bundle');
  const clone = await run('git', ['clone', '--mirror', gitAuthUrl(params.owner, params.repo, token), mirror]);
  if (clone.code !== 0) {
    await fsp.rm(tmp, { recursive: true, force: true });
    return { status: 502, body: { message: 'export failed', detail: clone.stderr.replaceAll(token || '\u0000', '***').slice(0, 300) } };
  }
  const made = await run('git', ['--git-dir', mirror, 'bundle', 'create', bundle, '--all']);
  if (made.code !== 0) {
    await fsp.rm(tmp, { recursive: true, force: true });
    return { status: 500, body: { message: 'bundle failed', detail: made.stderr.slice(0, 300) } };
  }
  const stream = fs.createReadStream(bundle);
  res.writeHead(200, {
    'content-type': 'application/x-git-bundle',
    'content-disposition': `attachment; filename="${params.repo}.bundle"`,
    'cache-control': 'no-store',
  });
  stream.pipe(res);
  stream.on('close', () => fsp.rm(tmp, { recursive: true, force: true }));
  return { handled: true };
}, { auth: true });

// ------------------------------------------------------------- dispatch ---

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === '/auth/login' && req.method === 'POST') return authLogin(req, res).catch((err) => sendJson(res, 400, { message: err?.message || 'sign-in failed' }));
  if (pathname === '/auth/logout' && req.method === 'POST') return authLogout(req, res);
  if (!pathname.startsWith('/api/')) return serveStatic(pathname, res);

  let token = null;
  let user = null;
  try {
    ({ token, user } = await resolveUser(req));
  } catch {
    token = null;
    user = null;
  }

  for (const entry of routes) {
    if (entry.method !== req.method) continue;
    const match = entry.regex.exec(pathname);
    if (!match) continue;
    const params = Object.fromEntries(entry.keys.map((key, index) => [key, match[index + 1]]));
    if (entry.auth && !user) return sendJson(res, 401, { message: 'authentication required' });
    if (entry.admin && !user?.admin) return sendJson(res, 403, { message: 'administrator access required' });
    const started = Date.now();
    try {
      const input = req.method === 'GET' || req.method === 'HEAD' ? {} : await body(req);
      const result = await entry.handler({ req, res, token, user, params, query: url.searchParams, body: input });
      if (result?.handled) {
        await audit({ user: user?.login || 'anonymous', method: req.method, path: pathname, status: 200, ms: Date.now() - started });
        return undefined;
      }
      const status = result.status || 200;
      await audit({ user: user?.login || 'anonymous', method: req.method, path: pathname, status, ms: Date.now() - started });
      return sendJson(res, status, result.body ?? {});
    } catch (err) {
      const { status, message } = engineStatus(err);
      await audit({ user: user?.login || 'anonymous', method: req.method, path: pathname, status, error: message.slice(0, 200), ms: Date.now() - started });
      return sendJson(res, status, { message });
    }
  }
  return sendJson(res, 404, { message: 'no such endpoint' });
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };

async function serveStatic(pathname, res) {
  const rel = pathname === '/' || pathname === '' ? 'index.html' : pathname.replace(/^\/+/, '');
  const target = path.resolve(WEB_DIR, rel);
  if (!target.startsWith(WEB_DIR)) return sendJson(res, 403, { message: 'forbidden' });
  try {
    const data = await fsp.readFile(target);
    res.writeHead(200, {
      'content-type': TYPES[path.extname(target)] || 'application/octet-stream',
      'content-length': data.length,
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'x-frame-options': 'DENY',
      'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'",
    });
    res.end(data);
  } catch {
    const index = await fsp.readFile(path.join(WEB_DIR, 'index.html')).catch(() => null);
    if (!index) return sendJson(res, 404, { message: 'not found' });
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(index);
  }
}

// ------------------------------------------------------------ shapers ---

function shapeRepo(repo) {
  return {
    id: repo.id,
    name: repo.name,
    full_name: repo.full_name,
    owner: repo.owner?.login || repo.owner?.username || null,
    description: repo.description || '',
    private: Boolean(repo.private),
    default_branch: repo.default_branch || 'main',
    clone_url: repo.clone_url,
    html_url: repo.html_url,
    updated: repo.updated_at,
    stars: repo.stars_count ?? repo.stars ?? 0,
    forks: repo.forks_count ?? 0,
    open_issues: repo.open_issues_count ?? repo.open_issues ?? 0,
    empty: Boolean(repo.empty),
  };
}

function shapeCommit(commit) {
  return {
    sha: commit.sha,
    message: (commit.commit?.message || commit.message || '').trim(),
    author: commit.commit?.author?.name || commit.author?.login || null,
    date: commit.commit?.author?.date || commit.created || null,
  };
}

function shapeIssue(issue) {
  return {
    number: issue.number,
    title: issue.title,
    state: issue.state,
    user: issue.user?.login || null,
    body: issue.body || '',
    labels: (issue.labels || []).map((l) => l.name),
    milestone: issue.milestone?.title || null,
    created: issue.created_at,
    updated: issue.updated_at,
    merged: Boolean(issue.merged),
    mergeable: issue.mergeable,
  };
}

function shapeRun(run) {
  return {
    id: run.id,
    name: run.name || run.display_title,
    status: run.status,
    conclusion: run.conclusion,
    event: run.event,
    branch: run.head_branch,
    sha: run.head_sha,
    created: run.created_at,
    url: run.html_url,
  };
}

async function declaredWorkflows(token, owner, repo) {
  const found = [];
  for (const dir of ['.forgejo/workflows', '.github/workflows']) {
    const res = await engine.contents(token, owner, repo, { path: dir });
    if (res.status !== 200 || !Array.isArray(res.data)) continue;
    for (const entry of res.data) if (entry.type === 'file') found.push({ name: entry.name, path: entry.path });
  }
  return found;
}

// ----------------------------------------------------------------- boot ---

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    if (!res.headersSent) sendJson(res, 500, { message: err?.message || 'internal error' });
    else res.end();
  });
});

server.listen(config.port, config.host, () => {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ service: 'tgg-forge', url: `http://${config.host}:${config.port}`, engine: engine.baseUrl, audit: config.auditLog }));
});

export { server, config };
