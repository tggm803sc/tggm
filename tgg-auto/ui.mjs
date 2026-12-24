/**
 * TGG Auto Suite 2027 - Mission Control and mobile terminal UI.
 * External CSS/JS only (strict CSP). Tokens stay in page memory, never storage.
 */
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

export const APP_JS = `
const state = {token: ''};
const $ = (id) => document.getElementById(id);
const tokenInput = $('token');
tokenInput.addEventListener('input', () => { state.token = tokenInput.value; });
async function api(path, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  if (options.body) headers['content-type'] = 'application/json';
  if (state.token) headers.authorization = 'Bearer ' + state.token;
  const response = await fetch(path, Object.assign({}, options, {headers}));
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || ('http_' + response.status));
  return data;
}
function setMessage(text) { $('message').textContent = text; }
function setText(id, text) { $(id).textContent = text; }
function taskRow(task) {
  const row = document.createElement('div');
  row.className = 'task';
  const badge = document.createElement('span');
  badge.className = 'badge state-' + task.state;
  badge.textContent = task.state;
  const name = document.createElement('strong');
  name.textContent = task.id;
  const meta = document.createElement('span');
  meta.className = 'muted';
  meta.textContent = ' priority ' + task.priority + ' attempts ' + task.attempts + '/' + task.maxAttempts +
    (task.dependsOn && task.dependsOn.length ? ' depends ' + task.dependsOn.join(',') : '') +
    (task.blockedReason ? ' reason ' + task.blockedReason : '');
  row.appendChild(badge); row.appendChild(name); row.appendChild(meta);
  return row;
}
async function refresh() {
  try {
    const results = await Promise.all([api('/v1/status'), api('/v1/tasks'), api('/v1/evidence/verify')]);
    const status = results[0], tasks = results[1], verify = results[2];
    setText('connection-state', 'Online');
    setText('summary', 'branch=' + status.branch + ' scheduler=' + (status.scheduler.paused ? 'PAUSED' : 'RUNNING') +
      ' queued=' + status.tasks.counts.queued + ' running=' + status.tasks.counts.running +
      ' done=' + status.tasks.counts.done + ' failed=' + status.tasks.counts.failed + ' blocked=' + status.tasks.counts.blocked);
    setText('next-ready', status.tasks.nextReady.length ? status.tasks.nextReady.join(', ') : 'none');
    setText('vault', (verify.ok ? 'VERIFIED' : 'FAILED') + ' receipts=' + verify.count + ' head=' + String(verify.head || 'none'));
    setText('capabilities', 'measured entries=' + status.capabilities.measured.capabilityEntries + ' unique=' + status.capabilities.uniqueServiceCapabilities +
      ' framework=' + status.capabilities.frameworkMaterialized + '/' + status.capabilities.frameworkTarget);
    setText('connectors', status.connectors.length ? status.connectors.map((c) => c.id + ':' + c.status).join(' ') : 'TGG CONNECT not configured');
    const list = $('tasks');
    list.textContent = '';
    const items = Array.isArray(tasks.tasks) ? tasks.tasks : [];
    if (!items.length) { const empty = document.createElement('p'); empty.className = 'muted'; empty.textContent = 'No tasks yet.'; list.appendChild(empty); }
    for (const task of items) list.appendChild(taskRow(task));
  } catch (error) {
    setText('connection-state', 'Offline');
    setMessage('error: ' + error.message);
  }
}
$('btn-refresh').addEventListener('click', () => { refresh(); });
$('btn-run-next').addEventListener('click', async () => {
  try {
    const result = await api('/v1/next', {method: 'POST', body: '{}'});
    if (result.reason) setMessage('next: ' + result.reason);
    else setMessage('next: task=' + result.task.id + ' ok=' + result.ok + ' receipt=' + result.receipt.id);
    await refresh();
  } catch (error) { setMessage('error: ' + error.message); }
});
$('btn-auto-next').addEventListener('click', async () => {
  try {
    const result = await api('/v1/next/auto', {method: 'POST', body: JSON.stringify({maxTasks: 3})});
    setMessage('auto-next: ran=' + result.ran.map((r) => r.taskId + ':' + (r.ok ? 'ok' : 'fail')).join(',') + ' stop=' + result.stopReason);
    await refresh();
  } catch (error) { setMessage('error: ' + error.message); }
});
$('btn-verify').addEventListener('click', async () => {
  try {
    const result = await api('/v1/evidence/verify');
    setMessage('verify: ' + (result.ok ? 'VERIFIED' : 'FAILED') + ' receipts=' + result.count);
    await refresh();
  } catch (error) { setMessage('error: ' + error.message); }
});
async function schedulerAction(action) {
  try {
    const result = await api('/v1/scheduler/' + action, {method: 'POST', body: '{}'});
    setMessage('scheduler ' + action + ': paused=' + result.scheduler.paused);
    await refresh();
  } catch (error) { setMessage('error: ' + error.message); }
}
$('btn-pause').addEventListener('click', () => schedulerAction('pause'));
$('btn-resume').addEventListener('click', () => schedulerAction('resume'));
refresh();
`;

export const TERMINAL_JS = `
const state = {token: ''};
const $ = (id) => document.getElementById(id);
$('token').addEventListener('input', (e) => { state.token = e.target.value; });
function append(text) {
  const out = $('terminal-output');
  out.textContent += (out.textContent ? '\\n' : '') + text;
  out.scrollTop = out.scrollHeight;
}
async function runLine(line) {
  const value = String(line || '').trim();
  if (!value) return;
  append('> ' + value);
  try {
    const response = await fetch('/v1/terminal/exec', {
      method: 'POST',
      headers: {'content-type': 'application/json', authorization: 'Bearer ' + state.token},
      body: JSON.stringify({line: value}),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) append('error: ' + (data.error || ('http_' + response.status)));
    else append(data.output || ('ok=' + data.ok));
  } catch (error) { append('error: ' + error.message); }
}
$('terminal-run').addEventListener('click', async () => {
  const input = $('terminal-input');
  const value = input.value;
  input.value = '';
  await runLine(value);
});
$('terminal-input').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') { event.preventDefault(); $('terminal-run').click(); }
});
for (const button of document.querySelectorAll('[data-cmd]')) {
  button.addEventListener('click', () => { runLine(button.getAttribute('data-cmd')); });
}
append('TGG Mission Control mobile terminal. Type help or tap a command.');
`;

export const STYLES_CSS = `
:root { color-scheme: dark; font-family: ui-sans-serif, system-ui, "Segoe UI", Arial, sans-serif; background: #0b1220; color: #e8eef8; }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; }
main { max-width: 920px; margin: 0 auto; padding: 18px 16px 48px; }
header { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
h1 { font-size: clamp(22px, 5vw, 34px); letter-spacing: -0.02em; margin: 6px 0; }
h2 { font-size: 16px; margin: 22px 0 10px; color: #93c5fd; text-transform: uppercase; letter-spacing: 0.08em; }
a { color: #9ed0ff; }
.pill { display: inline-block; border: 1px solid #3b5067; border-radius: 999px; padding: 5px 10px; font-size: 12px; background: #14223a; }
.muted { color: #9fb2c8; font-size: 13px; }
.card { background: #14223a; border: 1px solid #30475e; border-radius: 14px; padding: 14px; margin-bottom: 12px; }
.row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.row-top { margin-top: 8px; }
input, button, a.button { min-height: 44px; border-radius: 10px; font-size: 16px; }
input { width: 100%; background: #0b1220; border: 1px solid #3b5067; color: #e8eef8; padding: 10px 12px; }
button, a.button { background: #2563eb; color: #fff; border: 0; padding: 10px 14px; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }
button.secondary { background: #334155; }
button.warn { background: #92400e; }
.task { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; padding: 9px 0; border-bottom: 1px solid #253a50; }
.task:last-child { border-bottom: 0; }
.badge { font-size: 11px; font-weight: 700; border-radius: 999px; padding: 4px 8px; background: #475569; text-transform: uppercase; }
.badge.state-done { background: #166534; }
.badge.state-failed, .badge.state-blocked { background: #7f1d1d; }
.badge.state-running { background: #1d4ed8; }
.badge.state-queued { background: #334155; }
textarea, pre { width: 100%; }
pre { background: #050b14; border: 1px solid #2b4258; border-radius: 12px; padding: 12px; min-height: 240px; max-height: 52vh; overflow: auto; white-space: pre-wrap; word-break: break-word; font-size: 13px; line-height: 1.45; }
.phone { display: flex; flex-direction: column; gap: 10px; }
.message { min-height: 22px; color: #bfe3ff; font-size: 13px; word-break: break-word; }
footer { margin-top: 26px; font-size: 12px; color: #8ea3b8; }
`;

export function renderMissionControl() {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TGG MISSION CONTROL - TGG Auto Suite 2027</title>
<link rel="stylesheet" href="/styles.css"></head>
<body><main>
<header><div><p class="muted">TGG AUTONOMOUS DEVELOPMENT SUITE 2027</p><h1>TGG MISSION CONTROL</h1></div>
<div class="row"><span class="pill">state: <strong id="connection-state">Loading</strong></span><a class="button" href="/terminal">Mobile terminal</a></div></header>
<section class="card">
<div class="row"><input id="token" type="password" autocomplete="off" placeholder="Operator token (kept in memory only)"></div>
<div class="row row-top">
<button id="btn-refresh" class="secondary">Refresh</button>
<button id="btn-run-next">Run next task</button>
<button id="btn-auto-next">Auto next (max 3)</button>
<button id="btn-verify" class="secondary">Verify vault</button>
<button id="btn-pause" class="warn">Pause</button>
<button id="btn-resume" class="secondary">Resume</button>
</div>
<p id="message" class="message" role="status"></p>
</section>
<section class="card"><h2>Status</h2><p id="summary" class="muted">Loading...</p><p class="muted">Next ready: <strong id="next-ready">-</strong></p></section>
<section class="card"><h2>Tasks</h2><div id="tasks"></div></section>
<section class="card"><h2>Evidence Vault</h2><p id="vault" class="muted">-</p></section>
<section class="card"><h2>Capabilities and connectors</h2><p id="capabilities" class="muted">-</p><p id="connectors" class="muted">-</p></section>
<footer>TGG Auto Suite 2027. Read-only GitHub integration. No production merges. No paid APIs. No arbitrary shell. Branch ownership checked before edits.</footer>
</main><script src="/app.js"></script></body></html>`;
}

export function renderTerminal() {
  const quick = ['status', 'tasks', 'verify', 'capabilities', 'connectors', 'next'];
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>TGG Mobile Terminal - Mission Control</title>
<link rel="stylesheet" href="/styles.css"></head>
<body><main>
<header><div><p class="muted">TGG AUTO SUITE 2027</p><h1>Mobile terminal</h1></div><a class="button secondary" href="/">Mission Control</a></header>
<section class="card phone">
<div><input id="token" type="password" autocomplete="off" placeholder="Operator token (kept in memory only)"></div>
<div class="row">${quick.map((cmd) => `<button class="secondary" data-cmd="${escapeHtml(cmd)}">${escapeHtml(cmd)}</button>`).join('')}</div>
<pre id="terminal-output" aria-live="polite"></pre>
<div class="row"><input id="terminal-input" autocomplete="off" placeholder="Allowlisted command (type help)"><button id="terminal-run">Run</button></div>
<p class="muted">Allowlisted commands only. No shell. Token stays in page memory.</p>
</section>
<footer>Mission Control terminal. Every task run appends a hashed receipt to the Evidence Vault.</footer>
</main><script src="/terminal.js"></script></body></html>`;
}
