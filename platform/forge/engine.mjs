// TGG FORGE — engine adapter.
//
// Everything that knows the shape of the underlying Git engine lives here. The
// rest of FORGE (server, web, tests) speaks the small vocabulary below, so the
// engine can be replaced without touching the product: implement this class
// against another Git host and the application layer keeps working.
//
// Current engine: Forgejo 17 (Gitea-compatible REST API v1).

export class EngineError extends Error {
  constructor(status, body, path) {
    super(`engine ${status} on ${path}: ${typeof body === 'string' ? body : JSON.stringify(body)}`);
    this.name = 'EngineError';
    this.status = status;
    this.body = body;
    this.path = path;
  }
}

export class ForgejoEngine {
  constructor({ baseUrl, serviceToken = null, timeoutMs = 15000 }) {
    if (!baseUrl) throw new Error('engine baseUrl is required');
    this.baseUrl = String(baseUrl).replace(/\/+$/, '');
    this.serviceToken = serviceToken;
    this.timeoutMs = timeoutMs;
  }

  async api(method, path, { token, body, query } = {}) {
    const url = new URL(`${this.baseUrl}/api/v1${path}`);
    for (const [key, value] of Object.entries(query || {})) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    }
    const auth = token || this.serviceToken;
    const headers = { accept: 'application/json' };
    if (auth) headers.authorization = `token ${auth}`;
    if (body !== undefined) headers['content-type'] = 'application/json';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    return { status: response.status, ok: response.ok, data };
  }

  async must(method, path, options) {
    const result = await this.api(method, path, options);
    if (!result.ok) throw new EngineError(result.status, result.data, path);
    return result.data;
  }

  version() {
    return this.api('GET', '/version');
  }

  whoami(token) {
    return this.api('GET', '/user', { token });
  }

  listRepos(token, { owner, query } = {}) {
    const path = owner ? `/users/${encodeURIComponent(owner)}/repos` : '/repos/search';
    return this.api('GET', path, { token, query: owner ? { limit: 50 } : { q: query || '', limit: 50 } });
  }

  repo(token, owner, name) {
    return this.api('GET', `/repos/${owner}/${name}`, { token });
  }

  contents(token, owner, name, { path = '', ref } = {}) {
    return this.api('GET', `/repos/${owner}/${name}/contents/${encodePath(path)}`, { token, query: { ref } });
  }

  async putFile(token, owner, name, { path, content, message, ref }) {
    // Gitea/Forgejo requires the blob sha to update an existing file.
    const current = await this.contents(token, owner, name, { path, ref });
    const sha = current.status === 200 && current.data && !Array.isArray(current.data) ? current.data.sha : undefined;
    const body = {
      content: Buffer.from(content, 'utf8').toString('base64'),
      message: message || `Update ${path}`,
      branch: ref || undefined,
    };
    if (sha) body.sha = sha;
    return this.api('PUT', `/repos/${owner}/${name}/contents/${encodePath(path)}`, { token, body });
  }

  commits(token, owner, name, { ref, limit = 30 } = {}) {
    return this.api('GET', `/repos/${owner}/${name}/commits`, { token, query: { sha: ref, limit, stat: true } });
  }

  commit(token, owner, name, sha) {
    return this.api('GET', `/repos/${owner}/${name}/git/commits/${sha}`, { token });
  }

  branches(token, owner, name) {
    return this.api('GET', `/repos/${owner}/${name}/branches`, { token });
  }

  createBranch(token, owner, name, { branch, from }) {
    return this.api('POST', `/repos/${owner}/${name}/branches`, {
      token,
      body: { new_branch_name: branch, old_branch_name: from },
    });
  }

  pulls(token, owner, name, state = 'all') {
    return this.api('GET', `/repos/${owner}/${name}/pulls`, { token, query: { state, limit: 30 } });
  }

  createPull(token, owner, name, body) {
    return this.api('POST', `/repos/${owner}/${name}/pulls`, { token, body });
  }

  mergePull(token, owner, name, index) {
    return this.api('POST', `/repos/${owner}/${name}/pulls/${index}/merge`, {
      token,
      body: { Do: 'merge', delete_branch_after_merge: false },
    });
  }

  reviewPull(token, owner, name, index, { body, event = 'COMMENT' }) {
    return this.api('POST', `/repos/${owner}/${name}/pulls/${index}/reviews`, { token, body: { body, event } });
  }

  issues(token, owner, name, state = 'all') {
    return this.api('GET', `/repos/${owner}/${name}/issues`, { token, query: { state, type: 'issues', limit: 30 } });
  }

  createIssue(token, owner, name, body) {
    return this.api('POST', `/repos/${owner}/${name}/issues`, { token, body });
  }

  comments(token, owner, name, index) {
    return this.api('GET', `/repos/${owner}/${name}/issues/${index}/comments`, { token });
  }

  comment(token, owner, name, index, body) {
    return this.api('POST', `/repos/${owner}/${name}/issues/${index}/comments`, { token, body: { body } });
  }

  labels(token, owner, name) {
    return this.api('GET', `/repos/${owner}/${name}/labels`, { token });
  }

  createLabel(token, owner, name, body) {
    return this.api('POST', `/repos/${owner}/${name}/labels`, { token, body });
  }

  milestones(token, owner, name) {
    return this.api('GET', `/repos/${owner}/${name}/milestones`, { token, query: { state: 'all' } });
  }

  createMilestone(token, owner, name, body) {
    return this.api('POST', `/repos/${owner}/${name}/milestones`, { token, body });
  }

  releases(token, owner, name) {
    return this.api('GET', `/repos/${owner}/${name}/releases`, { token });
  }

  createRelease(token, owner, name, body) {
    return this.api('POST', `/repos/${owner}/${name}/releases`, { token, body });
  }

  runs(token, owner, name) {
    return this.api('GET', `/repos/${owner}/${name}/actions/runs`, { token });
  }

  protections(token, owner, name) {
    return this.api('GET', `/repos/${owner}/${name}/branch_protections`, { token });
  }

  protect(token, owner, name, body) {
    return this.api('POST', `/repos/${owner}/${name}/branch_protections`, { token, body });
  }

  createRepo(token, body) {
    // Authenticated users always create under themselves; the engine decides
    // whether the token may write there.
    return this.api('POST', '/user/repos', { token, body });
  }

  // Sign-in: exchange a username and password for an engine token. The password
  // is used once, for this request, and is never stored.
  async mintToken(username, password, name = 'forge-session') {
    const response = await fetch(`${this.baseUrl}/api/v1/users/${encodeURIComponent(username)}/tokens`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ name, scopes: ['all'] }),
    });
    const data = await response.json().catch(() => null);
    return { status: response.status, ok: response.ok, data };
  }
}

function encodePath(path) {
  return String(path || '')
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
}
