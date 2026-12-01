// TGG FORGE — browser client. Talks only to the FORGE server in front of us.

const state = {
  token: sessionStorage.getItem('tgg-forge-token') || '',
  user: null,
  engine: null,
};

const view = document.getElementById('view');
const tabbar = document.getElementById('tabbar');
const toastEl = document.getElementById('toast');

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(message, ms = 2600) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toastEl.classList.remove('show'), ms);
}

async function api(path, { method = 'GET', body } = {}) {
  const headers = { accept: 'application/json' };
  if (state.token) headers.authorization = `Bearer ${state.token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text }; }
  if (!res.ok) throw Object.assign(new Error(data.message || `HTTP ${res.status}`), { status: res.status });
  return data;
}

const route = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);

function go(path) { location.hash = `#/${path}`; }

// ------------------------------------------------------------------ shell ---

function renderTabs(active) {
  const items = [
    ['repos', '#/', 'Repos'],
    ['audit', '#/audit', 'Audit'],
  ];
  tabbar.innerHTML = items.map(([id, href, label]) => `<a href="${href}" class="${active === id ? 'active' : ''}">${label}</a>`).join('');
}

async function boot() {
  try {
    state.engine = await api('/api/health');
    document.getElementById('engine-chip').textContent = `Forgejo ${state.engine.engine.version || '?'}`;
  } catch {
    document.getElementById('engine-chip').textContent = 'engine down';
  }
  if (state.token) {
    try {
      state.user = (await api('/api/me')).user;
    } catch { state.user = null; }
  }
  const account = document.getElementById('account');
  account.textContent = state.user ? state.user.login : 'Sign in';
  account.onclick = () => {
    if (state.user) {
      sessionStorage.removeItem('tgg-forge-token');
      state.token = '';
      location.reload();
      return;
    }
    document.getElementById('token-input').value = '';
    document.getElementById('auth-dialog').showModal();
  };
  render();
}

document.getElementById('auth-form').addEventListener('submit', (event) => {
  if (event.submitter?.value === 'save') {
    const token = document.getElementById('token-input').value.trim();
    if (token) {
      sessionStorage.setItem('tgg-forge-token', token);
      location.reload();
    }
  }
});

window.addEventListener('hashchange', render);

async function render() {
  const parts = route();
  try {
    if (parts[0] === 'r') return await repoView(parts[1], parts[2], parts[3] || 'code', parts.slice(4).join('/'));
    if (parts[0] === 'blob') return await blobView(parts[1], parts[2], parts.slice(3).join('/'));
    if (parts[0] === 'commit') return await commitView(parts[1], parts[2], parts[3]);
    if (parts[0] === 'audit') return await auditView();
    return await reposView();
  } catch (err) {
    renderTabs('');
    view.innerHTML = `<div class="card"><h1>${esc(err.status || 'Error')}</h1><p class="muted">${esc(err.message)}</p><p><a href="#/">Back to repositories</a></p></div>`;
  }
}

// ------------------------------------------------------------------ repos ---

async function reposView() {
  renderTabs('repos');
  const { repos } = await api(state.user ? '/api/repos' : '/api/repos?owner=');
  const create = state.user
    ? `<form class="card" data-form="create-repo">
        <h3>New repository</h3>
        <div class="row">
          <input name="name" placeholder="repository-name" required pattern="[A-Za-z0-9._-]+" style="flex:2 1 220px" />
          <input name="description" placeholder="description (optional)" style="flex:3 1 260px" />
          <button class="primary" type="submit">Create</button>
        </div>
      </form>`
    : `<div class="card"><p class="muted">Sign in to create repositories, open pull requests and push.</p></div>`;
  view.innerHTML = `
    <h1>Repositories</h1>
    <p class="muted">${state.user ? `Signed in as ${esc(state.user.login)}` : 'Public repositories'} · ${repos.length} shown</p>
    ${create}
    <div class="list">
      ${repos.map((repo) => `
        <a class="item" href="#/r/${esc(repo.owner)}/${esc(repo.name)}">
          <div class="title">${esc(repo.full_name)} ${repo.private ? '<span class="meta">· private</span>' : ''}</div>
          <div class="meta">${esc(repo.description || 'No description')}</div>
          <div class="meta">${esc(repo.default_branch)} · updated ${esc((repo.updated || '').slice(0, 10))}</div>
        </a>`).join('') || '<div class="card muted">No repositories yet.</div>'}
    </div>`;
}

// ------------------------------------------------------------------- repo ---

async function repoView(owner, name, tab, rest) {
  const base = `${owner}/${name}`;
  const { repo, branches, latest } = await api(`/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`);
  renderTabs('repos');
  const tabs = ['code', 'commits', 'pulls', 'issues', 'actions', 'releases', 'settings'];
  tabbar.innerHTML = tabs.map((t) => `<a href="#/r/${esc(owner)}/${esc(name)}/${t}" class="${t === tab ? 'active' : ''}">${t[0].toUpperCase() + t.slice(1)}</a>`).join('');
  const header = `
    <h1>${esc(repo.full_name)}</h1>
    <p class="muted">${esc(repo.description || 'No description')} · ${repo.private ? 'private' : 'public'} · <code>${esc(repo.default_branch)}</code></p>
    <div class="row">
      <button class="ghost" data-act="clone" data-url="${esc(repo.clone_url)}">Copy clone URL</button>
      ${latest ? `<span class="meta mono">${esc(latest.sha.slice(0, 7))} ${esc(latest.message.split('\n')[0].slice(0, 60))}</span>` : ''}
    </div>`;
  let body = '';
  if (tab === 'code') body = await codeTab(owner, name, rest);
  else if (tab === 'commits') body = await commitsTab(owner, name);
  else if (tab === 'pulls') body = await pullsTab(owner, name, branches);
  else if (tab === 'issues') body = await issuesTab(owner, name);
  else if (tab === 'actions') body = await actionsTab(owner, name);
  else if (tab === 'releases') body = await releasesTab(owner, name);
  else if (tab === 'settings') body = await settingsTab(owner, name, branches);
  else body = '<div class="card muted">Unknown tab.</div>';
  view.innerHTML = `<div class="card">${header}</div>${body}`;
  void base;
}

async function codeTab(owner, name, path) {
  if (!path) {
    const { entries } = await api(`/api/repos/${owner}/${name}/tree`);
    return `<div class="card"><h3>Files</h3><table class="files">${entries
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1))
      .map((entry) => `<tr>
        <td><a href="${entry.type === 'dir' ? `#/r/${owner}/${name}/code/${esc(entry.path)}` : `#/blob/${owner}/${name}/${esc(entry.path)}`}">${entry.type === 'dir' ? '📁' : '📄'} ${esc(entry.name)}</a></td>
        <td class="right">${entry.type === 'file' ? `${entry.size} B` : ''}</td>
      </tr>`).join('')}</table></div>`;
  }
  const { entries } = await api(`/api/repos/${owner}/${name}/tree?path=${encodeURIComponent(path)}`);
  const up = path.split('/').slice(0, -1).join('/');
  return `<div class="card">
    <div class="row"><h3 style="margin:0">${esc(path)}</h3><span class="spacer"></span>${up !== path ? `<a href="#/r/${owner}/${name}/code/${esc(up)}">Up</a>` : `<a href="#/r/${owner}/${name}/code">Root</a>`}</div>
    <table class="files">${entries.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1)).map((entry) => `<tr>
      <td><a href="${entry.type === 'dir' ? `#/r/${owner}/${name}/code/${esc(entry.path)}` : `#/blob/${owner}/${name}/${esc(entry.path)}`}">${entry.type === 'dir' ? '📁' : '📄'} ${esc(entry.name)}</a></td>
      <td class="right">${entry.type === 'file' ? `${entry.size} B` : ''}</td></tr>`).join('')}</table></div>`;
}

async function blobView(owner, name, path) {
  const file = await api(`/api/repos/${owner}/${name}/blob?path=${encodeURIComponent(path)}`);
  renderTabs('repos');
  view.innerHTML = `
    <div class="card">
      <div class="row"><h1 style="font-size:17px">${esc(path)}</h1><span class="spacer"></span>
        <a class="btn" href="#/r/${esc(owner)}/${esc(name)}/code">Back</a></div>
      <p class="meta mono">${esc(file.sha?.slice(0, 10))} · ${file.size} bytes</p>
      ${file.binary ? '<p class="muted">Binary file — preview is not available.</p>' : `<pre class="diff"><code>${esc(file.content)}</code></pre>`}
    </div>
    ${state.user && !file.binary ? `
    <form class="card" data-form="save-file" data-owner="${esc(owner)}" data-repo="${esc(name)}" data-path="${esc(path)}">
      <h3>Edit file</h3>
      <textarea name="content">${esc(file.content)}</textarea>
      <div class="row" style="margin-top:8px">
        <input name="message" placeholder="commit message" value="Edit ${esc(path)} in TGG FORGE" style="flex:1 1 240px" />
        <button class="primary" type="submit">Commit to ${esc(state.user ? 'default branch' : 'branch')}</button>
      </div>
    </form>` : ''}`;
}

async function commitsTab(owner, name) {
  const { commits } = await api(`/api/repos/${owner}/${name}/commits`);
  return `<div class="card"><h3>History</h3><div class="list">${commits.map((c) => `
    <a class="item" href="#/commit/${esc(owner)}/${esc(name)}/${esc(c.sha)}">
      <div class="title">${esc(c.message.split('\n')[0])}</div>
      <div class="meta mono">${esc(c.sha.slice(0, 7))} · ${esc(c.author || 'unknown')} · ${esc((c.date || '').slice(0, 16))}</div>
    </a>`).join('') || '<p class="muted">No commits yet.</p>'}</div></div>`;
}

async function commitView(owner, name, sha) {
  const commit = await api(`/api/repos/${owner}/${name}/commits/${sha}`);
  renderTabs('repos');
  const stat = commit.files.map((f) => `<tr><td>${esc(f.filename)}</td><td class="right">+${f.additions} −${f.deletions}</td></tr>`).join('');
  const patch = commit.files.map((f) => `<h3>${esc(f.filename)}</h3><pre class="diff"><code>${esc(f.patch || '(no textual diff)')}</code></pre>`).join('');
  view.innerHTML = `<div class="card">
    <h1 style="font-size:17px">${esc(commit.message.split('\n')[0])}</h1>
    <p class="meta mono">${esc(commit.sha)} · ${esc(commit.author?.name || '')}</p>
    <table class="files">${stat}</table>
  </div><div class="card">${patch || '<p class="muted">No file changes recorded.</p>'}</div>`;
}

async function pullsTab(owner, name, branches) {
  const { pulls } = await api(`/api/repos/${owner}/${name}/pulls`);
  const open = state.user ? `
    <form class="card" data-form="create-pull" data-owner="${esc(owner)}" data-repo="${esc(name)}">
      <h3>New pull request</h3>
      <div class="row">
        <select name="head" style="flex:1 1 140px">${branches.filter((b) => b.name !== 'main').map((b) => `<option value="${esc(b.name)}">${esc(b.name)}</option>`).join('') || '<option value="">no branch</option>'}</select>
        <span class="meta">→ main</span>
        <input name="title" placeholder="title" required style="flex:2 1 220px" />
      </div>
      <textarea name="body" placeholder="description" style="margin-top:8px"></textarea>
      <button class="primary" type="submit" style="margin-top:8px">Open pull request</button>
    </form>` : '';
  return `${open}<div class="card"><h3>Pull requests</h3><div class="list">${pulls.map((p) => `
    <div class="item">
      <div class="title">#${p.number} ${esc(p.title)}</div>
      <div class="meta">${esc(p.state)} · by ${esc(p.user || '?')}${p.merged ? ' · merged' : ''}</div>
      ${state.user && p.state === 'open' && !p.merged ? `<button class="ghost" data-act="merge" data-owner="${esc(owner)}" data-repo="${esc(name)}" data-index="${p.number}" style="margin-top:8px">Merge</button>` : ''}
    </div>`).join('') || '<p class="muted">No pull requests.</p>'}</div></div>`;
}

async function issuesTab(owner, name) {
  const [{ issues }, { labels }, { milestones }] = await Promise.all([
    api(`/api/repos/${owner}/${name}/issues`),
    api(`/api/repos/${owner}/${name}/labels`),
    api(`/api/repos/${owner}/${name}/milestones`),
  ]);
  const form = state.user ? `
    <form class="card" data-form="create-issue" data-owner="${esc(owner)}" data-repo="${esc(name)}">
      <h3>New issue</h3>
      <input name="title" placeholder="title" required />
      <textarea name="body" placeholder="describe the problem" style="margin-top:8px"></textarea>
      <div class="row" style="margin-top:8px">
        <select name="label" style="flex:1 1 140px"><option value="">no label</option>${labels.map((l) => `<option value="${esc(l.name)}">${esc(l.name)}</option>`).join('')}</select>
        <select name="milestone" style="flex:1 1 140px"><option value="">no milestone</option>${milestones.map((m) => `<option value="${m.id}">${esc(m.title)}</option>`).join('')}</select>
        <button class="primary" type="submit">Create issue</button>
      </div>
    </form>` : '';
  return `${form}<div class="card"><h3>Issues</h3><div class="list">${issues.map((i) => `
    <div class="item">
      <div class="title">#${i.number} ${esc(i.title)}</div>
      <div class="meta">${esc(i.state)} · ${esc(i.user || '?')} ${i.labels.length ? '· ' + i.labels.map(esc).join(', ') : ''}${i.milestone ? ' · ' + esc(i.milestone) : ''}</div>
      ${state.user ? `<form class="row" data-form="comment" data-owner="${esc(owner)}" data-repo="${esc(name)}" data-index="${i.number}" style="margin-top:8px">
        <input name="body" placeholder="comment" style="flex:1 1 220px" /><button class="ghost" type="submit">Comment</button></form>` : ''}
    </div>`).join('') || '<p class="muted">No issues.</p>'}</div></div>
    <div class="card"><h3>Labels &amp; milestones</h3><p class="meta">${labels.map((l) => '#' + esc(l.name)).join(' ') || 'no labels'} · ${milestones.map((m) => esc(m.title)).join(', ') || 'no milestones'}</p></div>`;
}

async function actionsTab(owner, name) {
  const { runs, workflows, runsAvailable, runner } = await api(`/api/repos/${owner}/${name}/actions`);
  return `<div class="card"><h3>Runs</h3>
    ${runsAvailable ? '' : '<p class="muted">Engine run history is unavailable.</p>'}
    <div class="list">${runs.map((r) => `<div class="item"><div class="title">${esc(r.name || r.id)}</div><div class="meta">${esc(r.status || '')} · ${esc(r.conclusion || '')} · ${esc(r.branch || '')} · ${esc((r.sha || '').slice(0, 7))}</div></div>`).join('') || '<p class="muted">No runs recorded yet.</p>'}</div>
    <p class="meta" style="margin-top:10px">${esc(runner.note)}</p>
  </div>
  <div class="card"><h3>Declared workflows</h3><div class="list">${workflows.map((w) => `<div class="item"><div class="title mono">${esc(w.path)}</div></div>`).join('') || '<p class="muted">No workflow files in this repository.</p>'}</div></div>`;
}

async function releasesTab(owner, name) {
  const { releases } = await api(`/api/repos/${owner}/${name}/releases`);
  const form = state.user ? `
    <form class="card" data-form="create-release" data-owner="${esc(owner)}" data-repo="${esc(name)}">
      <h3>New release</h3>
      <div class="row"><input name="tag" placeholder="v1.0.0" required style="flex:1 1 140px" /><input name="name" placeholder="release name" style="flex:2 1 220px" /><button class="primary" type="submit">Publish</button></div>
    </form>` : '';
  return `${form}<div class="card"><h3>Releases</h3><div class="list">${releases.map((r) => `<div class="item"><div class="title">${esc(r.tag)} ${esc(r.name || '')}</div><div class="meta">${esc((r.created || '').slice(0, 10))}${r.prerelease ? ' · prerelease' : ''}</div></div>`).join('') || '<p class="muted">No releases.</p>'}</div></div>`;
}

async function settingsTab(owner, name, branches) {
  const { protections } = await api(`/api/repos/${owner}/${name}/protections`);
  return `<div class="card"><h3>Branch protection</h3>
    <div class="list">${protections.map((p) => `<div class="item"><div class="title mono">${esc(p.branch)}</div><div class="meta">push ${p.push ? 'allowed' : 'blocked'} · ${p.approvals} approval(s)</div></div>`).join('') || '<p class="muted">No protected branches.</p>'}</div>
    ${state.user ? `<form class="row" data-form="protect" data-owner="${esc(owner)}" data-repo="${esc(name)}" style="margin-top:10px">
      <select name="branch" style="flex:1 1 140px">${branches.map((b) => `<option value="${esc(b.name)}">${esc(b.name)}</option>`).join('')}</select>
      <input name="approvals" type="number" min="0" max="10" value="1" style="flex:0 0 90px" />
      <button class="ghost" type="submit">Protect</button></form>` : ''}
  </div>
  <div class="card"><h3>Backup, export and migration</h3>
    <p class="muted">Export produces a real Git bundle with every ref; import clones any reachable Git URL and pushes it into ${esc(owner)}/${esc(name)}.</p>
    ${state.user ? `<p><a class="btn" href="/api/repos/${esc(owner)}/${esc(name)}/export" data-act="export">Download bundle</a></p>
    <form class="row" data-form="import" data-owner="${esc(owner)}" data-repo="${esc(name)}">
      <input name="clone_addr" placeholder="https://host/owner/repo.git" style="flex:1 1 260px" />
      <button class="ghost" type="submit">Import into this repository</button></form>` : '<p class="muted">Sign in to export or import.</p>'}
  </div>`;
}

async function auditView() {
  renderTabs('audit');
  if (!state.user) {
    view.innerHTML = '<div class="card"><h1>Audit log</h1><p class="muted">Sign in as an administrator.</p></div>';
    return;
  }
  const { entries } = await api('/api/audit?limit=80');
  view.innerHTML = `<h1>Audit log</h1><p class="muted">Every API call FORGE handled, newest first.</p>
    <div class="card"><table class="files">${entries.map((e) => `<tr>
      <td class="mono">${esc((e.ts || '').slice(11, 19))} ${esc(e.user)} ${esc(e.method)} ${esc(e.path)}</td>
      <td class="right">${esc(e.status)}</td></tr>`).join('') || '<tr><td class="muted">No entries yet.</td></tr>'}</table></div>`;
}

// ---------------------------------------------------------------- handlers ---

document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-act]');
  if (!target) return;
  const act = target.dataset.act;
  if (act === 'clone') {
    try {
      await navigator.clipboard.writeText(target.dataset.url);
      toast('Clone URL copied');
    } catch {
      toast(target.dataset.url);
    }
    return;
  }
  if (act === 'merge') {
    target.disabled = true;
    try {
      await api(`/api/repos/${target.dataset.owner}/${target.dataset.repo}/pulls/${target.dataset.index}/merge`, { method: 'POST' });
      toast('Pull request merged');
      render();
    } catch (err) {
      toast(`Merge failed: ${err.message}`);
      target.disabled = false;
    }
  }
});

document.addEventListener('submit', async (event) => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  const owner = form.dataset.owner;
  const repo = form.dataset.repo;
  const kind = form.dataset.form;
  const button = form.querySelector('button[type="submit"]');
  if (button) button.disabled = true;
  try {
    if (kind === 'create-repo') {
      await api('/api/repos', { method: 'POST', body: { name: data.name, description: data.description } });
      toast('Repository created');
      form.reset();
      render();
    } else if (kind === 'save-file') {
      await api(`/api/repos/${owner}/${repo}/blob`, { method: 'PUT', body: { path: form.dataset.path, content: data.content, message: data.message } });
      toast('Committed');
      go(`r/${owner}/${repo}/commits`);
    } else if (kind === 'create-pull') {
      await api(`/api/repos/${owner}/${repo}/pulls`, { method: 'POST', body: { head: data.head, base: 'main', title: data.title, body: data.body } });
      toast('Pull request opened');
      render();
    } else if (kind === 'create-issue') {
      await api(`/api/repos/${owner}/${repo}/issues`, { method: 'POST', body: { title: data.title, body: data.body, labels: data.label ? [data.label] : [], milestone: data.milestone ? Number(data.milestone) : 0 } });
      toast('Issue created');
      render();
    } else if (kind === 'comment') {
      await api(`/api/repos/${owner}/${repo}/issues/${form.dataset.index}/comments`, { method: 'POST', body: { body: data.body } });
      toast('Comment added');
      form.reset();
    } else if (kind === 'create-release') {
      await api(`/api/repos/${owner}/${repo}/releases`, { method: 'POST', body: { tag: data.tag, name: data.name } });
      toast('Release published');
      render();
    } else if (kind === 'protect') {
      await api(`/api/repos/${owner}/${repo}/protections`, { method: 'POST', body: { branch: data.branch, approvals: Number(data.approvals) } });
      toast('Branch protected');
      render();
    } else if (kind === 'import') {
      await api(`/api/repos/${owner}/${repo}/import`, { method: 'POST', body: { clone_addr: data.clone_addr } });
      toast('Imported');
      render();
    }
  } catch (err) {
    toast(`${kind.replace('-', ' ')} failed: ${err.message}`, 4200);
  } finally {
    if (button) button.disabled = false;
  }
});

boot();
