import './builder.css';
import { gameMakerHandoff, gameMakerTarget } from './android-game-maker.js';
import {
  AUTO_MODES,
  DEVICE_TARGETS,
  PROJECT_TYPES,
  QUALITY_PROFILES,
  defaultQualityFor,
  detectDeviceProfile,
  projectTypeById,
  profileReport,
  qualityById,
} from './catalog.js';

const $ = (id) => document.getElementById(id);
const state = {
  server: false,
  projects: [],
  activeId: null,
  project: null,
  plan: null,
  queue: null,
  view: 'files',
  files: null,
  filesProject: null,
  filesLoading: false,
  file: null,
  code: '',
  codeProject: null,
  selectedTask: null,
  busy: false,
  mode: 'new',
  type: 'experience-4d',
  dimension: '4d',
  device: 'auto',
  quality: 'immersive',
  pref: 'quality',
  profile: null,
  previewSrc: null,
  browserReportedFor: null,
  toastTimer: null,
  tickTimer: null,
};

const AUTO_LABELS = new Map(AUTO_MODES.map((entry) => [entry.id, entry]));

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function fmtTime(value) {
  const date = new Date(Number(value) || Date.now());
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function fmtClock(hours) {
  const value = Number(hours) || 0;
  const hour = Math.floor(value) % 24;
  const minute = Math.floor((value - Math.floor(value)) * 60);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function toast(message) {
  $('stage-toast').textContent = message;
  $('stage-toast').classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => $('stage-toast').classList.remove('show'), 4200);
}

function banner(message, bad = false) {
  const node = $('server-banner');
  node.textContent = message;
  node.classList.toggle('bad', bad);
  node.classList.remove('hidden');
}

function clearBanner() {
  $('server-banner').classList.add('hidden');
}

async function api(path, { method = 'GET', body = null } = {}) {
  const options = { method, headers: {} };
  if (body != null) {
    options.headers['content-type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(`/builder-api${path}`, options);
  let data = null;
  try {
    data = await response.json();
  } catch {
    // non-JSON error body
  }
  if (!response.ok) throw new Error(data?.error || `Execution server returned ${response.status}.`);
  return data;
}

/* ------------------------------------------------------------------ setup --- */

function detectProfile() {
  let gl = null;
  try {
    const canvas = document.createElement('canvas');
    gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  } catch {
    gl = null;
  }
  state.profile = detectDeviceProfile(navigator, gl);
  $('device-detected').textContent = state.profile.device.toUpperCase();
  $('device-detail').textContent = `${state.profile.cores} cores · ${state.profile.memory} GB · ${state.profile.webgl2 ? 'WebGL2' : 'WebGL blocked'}${state.profile.xr ? ' · WebXR' : ''}`;
  const detected = DEVICE_TARGETS.find((entry) => entry.id === state.profile.device);
  if (detected) state.device = detected.id;
  $('device-select').value = state.device;
  if (state.dimension !== '4d') {
    state.quality = state.profile.recommendedQuality;
    $('quality-select').value = state.quality;
  }
}

function populateSelectors() {
  const typeGrid = $('type-grid');
  typeGrid.innerHTML = PROJECT_TYPES.map((type) => `
    <button type="button" data-type="${esc(type.id)}" class="${type.id === state.type ? 'on' : ''}">
      ${esc(type.label)}<span>${esc(type.tech)}</span>
    </button>
  `).join('');
  typeGrid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-type]');
    if (!button) return;
    state.type = button.dataset.type;
    const type = projectTypeById(state.type);
    if (type && !type.dimensions.includes(state.dimension)) state.dimension = type.dimensions[0];
    if (state.type === 'experience-4d' || state.type === 'virtual-world' || state.type === 'interactive') state.dimension = '4d';
    if (type && type.family === 'immersive' && state.dimension === '4d') state.quality = 'immersive';
    $('quality-select').value = state.quality;
    typeGrid.querySelectorAll('[data-type]').forEach((entry) => entry.classList.toggle('on', entry === button));
    $('dimension-segments').querySelectorAll('[data-dimension]').forEach((entry) => entry.classList.toggle('on', entry.dataset.dimension === state.dimension));
  });

  $('dimension-segments').addEventListener('click', (event) => {
    const button = event.target.closest('[data-dimension]');
    if (!button) return;
    state.dimension = button.dataset.dimension;
    $('dimension-segments').querySelectorAll('[data-dimension]').forEach((entry) => entry.classList.toggle('on', entry === button));
    if (state.dimension === '4d') state.quality = 'immersive';
    else if (state.quality === 'immersive') state.quality = defaultQualityFor(state.device, state.dimension);
    $('quality-select').value = state.quality;
  });

  $('device-select').innerHTML = DEVICE_TARGETS.map((device) => `<option value="${esc(device.id)}">${esc(device.label)} — ${esc(device.copy)}</option>`).join('');
  $('device-select').value = state.device;
  $('device-select').addEventListener('change', (event) => {
    state.device = event.target.value;
    if (state.dimension === '4d') state.quality = 'immersive';
    else state.quality = defaultQualityFor(state.device, state.dimension);
    $('quality-select').value = state.quality;
  });

  $('quality-select').innerHTML = QUALITY_PROFILES.map((quality) => `<option value="${esc(quality.id)}">${esc(quality.label)} — ${esc(quality.copy)}</option>`).join('');
  $('quality-select').value = state.quality;
  $('quality-select').addEventListener('change', (event) => { state.quality = event.target.value; });

  $('mode-segments').addEventListener('click', (event) => {
    const button = event.target.closest('[data-mode]');
    if (!button) return;
    state.mode = button.dataset.mode;
    $('mode-segments').querySelectorAll('[data-mode]').forEach((entry) => entry.classList.toggle('on', entry === button));
    $('form-mode-badge').textContent = state.mode.toUpperCase();
    if (state.mode === 'existing') {
      $('history-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
      refreshProjects();
    }
    $('create-note').textContent = state.mode === 'existing'
      ? 'Choose a saved workspace from Project history; it will not be overwritten.'
      : state.mode === 'repair'
        ? 'Creates an isolated repair workspace and runs the same real checks. AUTO FIX regenerates generated files.'
        : state.mode === 'clone'
          ? 'Creates a new independent workspace from the selected template family.'
          : 'Creates a new isolated workspace. Nothing is deployed or pushed.';
  });

  $('autonomy-segments').addEventListener('click', (event) => {
    const button = event.target.closest('[data-pref]');
    if (!button) return;
    state.pref = button.dataset.pref;
    $('autonomy-segments').querySelectorAll('[data-pref]').forEach((entry) => entry.classList.toggle('on', entry === button));
    toast(state.pref === 'speed' ? 'Speed mode: mobile-safe quality checks first.' : state.pref === 'focus' ? 'Focus mode: only this workspace is actionable.' : 'Quality mode: full checks before delivery.');
  });

  $('auto-grid').innerHTML = AUTO_MODES.map((mode) => `
    <button type="button" data-auto="${esc(mode.id)}" title="${esc(mode.copy)}" class="${mode.id === 'auto-mode' ? 'primary' : mode.id === 'auto-3d' || mode.id === 'auto-4d' ? 'special' : ''}">${esc(mode.label)}</button>
  `).join('');
  $('auto-grid').addEventListener('click', (event) => {
    const button = event.target.closest('[data-auto]');
    if (button) runAuto(button.dataset.auto);
  });
}

/* --------------------------------------------------------------- rendering --- */

function renderServer() {
  $('server-dot').className = `b-live-dot ${state.server ? 'ok' : 'bad'}`;
  $('server-status').textContent = state.server ? 'Execution server online · isolated workspaces' : 'Execution server offline';
  $('queue-status').textContent = state.queue?.status?.toUpperCase() || 'IDLE';
  $('queue-status').className = `b-badge ${state.queue?.status === 'complete' ? 'live' : state.queue?.status === 'blocked' ? 'fail' : ''}`;
}

function renderSummary() {
  const host = $('project-summary');
  if (!state.project) {
    host.innerHTML = `<div class="b-project-empty"><span class="b-empty-mark">◇</span><strong>No active workspace</strong><p>Describe a project and build. The 17-stage pipeline will appear here with real task output.</p></div>`;
    $('active-title').textContent = 'No active build';
    $('active-meta').textContent = 'Create or open a project to attach a live preview.';
    $('stage-mode').textContent = 'IDLE';
    $('stage-quality').textContent = '—';
    $('pipeline-title').textContent = 'Pipeline';
    $('team-head').textContent = '—';
    $('compat-head').textContent = '—';
    $('commit-head').textContent = '—';
    $('export-link').setAttribute('aria-disabled', 'true');
    $('export-link').removeAttribute('href');
    $('download-report').disabled = true;
    return;
  }
  const p = state.project;
  const plan = state.plan;
  host.innerHTML = `
    <div class="b-project-card">
      <span class="b-eyebrow">${esc(p.mode?.toUpperCase())} WORKSPACE</span>
      <strong>${esc(p.title)}</strong>
      <p>${esc(p.brief)}</p>
      <div class="b-project-tags">
        <span>${esc(p.type?.label || p.type)}</span>
        <span>${esc(p.dimension?.toUpperCase())}</span>
        <span>${esc(p.deviceId)}</span>
        <span>${esc(qualityById(p.qualityId)?.label || p.qualityId)}</span>
      </div>
    </div>
  `;
  $('active-title').textContent = p.title;
  $('active-meta').textContent = `${p.type?.label || p.type} · ${String(p.dimension).toUpperCase()} · ${p.deviceId} · ${p.id}`;
  $('stage-mode').textContent = String(state.queue?.status || p.status || 'idle').toUpperCase();
  $('stage-mode').className = `b-chip ${state.queue?.status === 'complete' ? 'ok' : state.queue?.status === 'blocked' ? 'warn' : ''}`;
  $('stage-quality').textContent = String(qualityById(p.qualityId)?.label || p.qualityId || '—').toUpperCase();
  $('pipeline-title').textContent = plan?.projectType?.label || 'Pipeline';
  $('team-head').textContent = plan?.assignment ? `${plan.assignment.team.length} ASSIGNED` : '—';
  $('compat-head').textContent = plan?.deviceId ? String(plan.deviceId).toUpperCase() : '—';
  $('commit-head').textContent = state.queue?.commits?.[0]?.hash || 'NONE';
  const packaged = state.queue?.tasks?.package?.status === 'passed';
  $('export-link').setAttribute('aria-disabled', String(!packaged));
  if (packaged) {
    $('export-link').href = `/builder-api/projects/${encodeURIComponent(p.id)}/export`;
    $('export-link').setAttribute('download', `${p.id}.tar.gz`);
  } else {
    $('export-link').removeAttribute('href');
  }
  $('download-report').disabled = state.queue?.tasks?.report?.status !== 'passed';
}

function renderTasks() {
  const queue = state.queue;
  const host = $('task-list');
  if (!queue) {
    host.innerHTML = '';
    $('progress-fill').style.width = '0%';
    $('progress-copy').textContent = '0 / 17';
    $('progress-percent').textContent = '0%';
    return;
  }
  const tasks = Object.values(queue.tasks).sort((a, b) => a.order - b.order);
  const progress = queue.tasks ? {
    passed: tasks.filter((task) => task.status === 'passed').length,
    total: tasks.length,
  } : { passed: 0, total: 0 };
  const percent = progress.total ? Math.round((progress.passed / progress.total) * 100) : 0;
  $('progress-fill').style.width = `${percent}%`;
  $('progress-copy').textContent = `${progress.passed} / ${progress.total} passed`;
  $('progress-percent').textContent = `${percent}%`;
  host.innerHTML = tasks.map((task) => {
    const icon = task.status === 'passed' ? '✓' : task.status === 'running' ? '◌' : task.status === 'failed' ? '!' : task.status === 'blocked' ? '⊘' : '·';
    return `
      <button type="button" class="b-task ${esc(task.status)} ${state.selectedTask === task.id ? 'selected' : ''}" data-task="${esc(task.id)}" title="${esc(task.check)}">
        <span class="b-task-index">${String(task.order).padStart(2, '0')}</span>
        <span class="b-task-copy"><strong>${esc(task.title)}</strong><span>${esc(task.phase)} · ${esc(task.status)}</span></span>
        <span class="b-task-state">${icon}</span>
      </button>
    `;
  }).join('');
  host.querySelectorAll('[data-task]').forEach((button) => button.addEventListener('click', () => {
    state.selectedTask = button.dataset.task;
    state.view = 'log';
    renderDetail();
    $('detail-tabs').querySelectorAll('[data-tab]').forEach((tab) => tab.classList.toggle('on', tab.dataset.tab === 'log'));
    renderTasks();
  }));
}

function renderTeam() {
  const host = $('team-list');
  const assignment = state.plan?.assignment;
  if (!assignment) {
    host.innerHTML = '<p class="b-muted">Assignment appears after analysis.</p>';
    return;
  }
  host.innerHTML = assignment.team.map((member) => {
    const role = member.role === 'lead' ? 'LEAD' : member.role === 'reviewer' ? 'REVIEW' : 'BUILDER';
    return `<div class="b-team-row">
      <span class="b-team-avatar ${member.role === 'reviewer' ? 'review' : ''}">${esc(member.name.split(' ').map((word) => word[0]).join('').slice(0, 2))}</span>
      <span class="b-team-copy"><strong>${esc(member.name)}</strong><span>${esc(member.title)}</span></span>
      <span class="b-team-role ${member.role === 'reviewer' ? 'review' : ''}">${role}</span>
    </div>`;
  }).join('');
}

function renderCompat() {
  const host = $('compat-list');
  if (!state.profile) {
    host.innerHTML = '<p class="b-muted">Device profile unavailable.</p>';
    return;
  }
  const report = profileReport({
    deviceId: state.project?.deviceId || state.device,
    qualityId: state.project?.qualityId || state.quality,
    profile: state.profile,
    dimension: state.plan?.dimension || state.dimension,
  });
  host.innerHTML = report.checks.map((check) => `<div class="b-compat-row ${check.pass ? '' : 'fail'}"><i>${check.pass ? '✓' : '!'}</i><span title="${esc(check.detail)}">${esc(check.label)} · ${esc(check.detail)}</span></div>`).join('');
}

function renderEvents() {
  const host = $('event-list');
  const events = state.queue?.events || [];
  $('event-count').textContent = String(events.length);
  if (!events.length) {
    host.innerHTML = '<p class="b-muted">No events yet.</p>';
    return;
  }
  host.innerHTML = events.slice(0, 12).map((event) => `<div class="b-event"><time>${esc(fmtTime(event.at))}</time><p title="${esc(event.message)}">${esc(event.message)}</p></div>`).join('');
}

function renderControls() {
  const queue = state.queue;
  const tasks = queue ? Object.values(queue.tasks) : [];
  $('queue-summary').textContent = tasks.length ? `${tasks.filter((task) => task.status === 'passed').length} / ${tasks.length} passed` : '0 / 0 passed';
  $('queue-rows').innerHTML = tasks.length ? [
    ['PASSED', tasks.filter((task) => task.status === 'passed').length],
    ['RUNNING', tasks.filter((task) => task.status === 'running').length],
    ['QUEUED', tasks.filter((task) => task.status === 'queued').length],
    ['BLOCKED', tasks.filter((task) => task.status === 'blocked' || task.status === 'failed').length],
  ].map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('') : '<div><span>STATUS</span><strong>IDLE</strong></div>';

  $('auto-status').textContent = state.busy ? 'RUNNING' : queue?.status === 'complete' ? 'DONE' : queue?.status === 'blocked' ? 'BLOCKED' : state.server ? 'READY' : 'OFFLINE';
  $('auto-status').className = `b-badge ${state.busy ? 'warn' : queue?.status === 'complete' ? 'live' : queue?.status === 'blocked' ? 'fail' : ''}`;
  $('auto-note').textContent = !state.server
    ? 'Start the local execution server: node builder-server.mjs'
    : !state.project
      ? 'AUTO MODE will create a project from the brief. AUTO 3D / 4D create the selected immersive target.'
      : queue?.status === 'complete'
        ? 'Every queued task passed. Export the package or open the delivery report for the evidence log.'
        : queue?.status === 'blocked'
          ? 'A real check is blocking delivery. Auto Fix regenerates the generated source and reruns tests and build. Nothing is marked complete without passing.'
          : queue?.tasks?.browser?.status === 'queued' || queue?.tasks?.browser?.status === 'blocked'
            ? 'Tests and build are checked. Open the live preview so the browser check can verify WebGL and the interaction loop.'
            : 'AUTO MODE runs safe tasks continuously. Every result comes from a real command or browser check.';

  document.querySelectorAll('[data-auto]').forEach((button) => {
    const action = button.dataset.auto;
    const needsProject = !['auto-mode', 'auto-3d', 'auto-4d'].includes(action);
    button.disabled = (!state.server && action !== 'auto-mode') || (needsProject && !state.project) || state.busy;
  });

  $('download-report').disabled = state.queue?.tasks?.report?.status !== 'passed';
  const commit = state.queue?.commits?.[0];
  $('recovery-body').innerHTML = commit
    ? `<strong>${esc(commit.hash || 'recorded')}</strong><p>Local recovery commit · clean ${commit.clean ? 'yes' : 'no'} · ${esc(commit.message || '')}</p>`
    : state.queue?.tasks?.commit?.status === 'passed'
      ? `<strong>${esc(state.queue.tasks.commit.output)}</strong><p>Recovery commit recorded in the isolated workspace.</p>`
      : '<p class="b-muted">Local commit is created after packaging and delivery report.</p>';
}

function renderStage() {
  const frame = $('preview-frame');
  const placeholder = $('preview-placeholder');
  if (state.project && state.previewSrc) {
    placeholder.hidden = true;
    frame.hidden = false;
    if (frame.getAttribute('src') !== state.previewSrc) frame.src = state.previewSrc;
    $('preview-quality').disabled = false;
    $('preview-interact').disabled = !['3d', '4d'].includes(state.project.dimension);
    $('preview-camera').disabled = !['3d', '4d'].includes(state.project.dimension);
    $('preview-quality').value = state.project.qualityId || state.quality;
  } else {
    placeholder.hidden = false;
    frame.hidden = true;
    $('preview-quality').disabled = true;
    $('preview-interact').disabled = true;
    $('preview-camera').disabled = true;
  }
  if (!state.project) {
    $('state-time').textContent = '—';
    $('state-weather').textContent = '—';
    $('state-event').textContent = '—';
    $('state-fps').textContent = '—';
    $('state-objective').textContent = 'Attach a preview';
  }
}

function renderHistory() {
  const host = $('history-grid');
  if (!state.projects.length) {
    host.innerHTML = '<div class="b-detail-empty b-empty-history">No saved projects yet. Create one above.</div>';
    return;
  }
  host.innerHTML = state.projects.map((project) => {
    const passed = project.progress?.passed || 0;
    const total = project.progress?.total || 17;
    return `<button type="button" class="b-history-card" data-project="${esc(project.id)}">
      <span class="b-history-top"><strong>${esc(project.title)}</strong><span class="b-badge ${project.status === 'complete' ? 'live' : project.status === 'blocked' ? 'fail' : ''}">${esc(project.status)}</span></span>
      <p>${esc(project.brief)}</p>
      <span class="b-project-tags"><span>${esc(project.type?.label || project.type)}</span><span>${esc(project.dimension?.toUpperCase())}</span><span>${esc(project.deviceId)}</span></span>
      <span class="b-history-meta"><span>${passed}/${total} checks</span><b>${esc(project.commit || 'no commit')}</b></span>
    </button>`;
  }).join('');
  host.querySelectorAll('[data-project]').forEach((button) => button.addEventListener('click', () => loadProject(button.dataset.project)));
}

function renderAll() {
  renderServer();
  renderSummary();
  renderTasks();
  renderTeam();
  renderCompat();
  renderEvents();
  renderControls();
  renderStage();
  renderDetail();
  renderHistory();
}

/* ----------------------------------------------------------------- detail --- */

function renderDetail() {
  const host = $('detail-body');
  if (!state.project) {
    host.innerHTML = '<div class="b-detail-empty">Build or open a project to inspect files, test output, review evidence and the delivery report.</div>';
    return;
  }
  if (state.view === 'files') {
    if (!state.files || state.filesProject !== state.project.id) {
      host.innerHTML = '<div class="b-detail-empty">Reading workspace files…</div>';
      loadFiles();
      return;
    }
    const file = state.file || state.files[0]?.path || '';
    host.innerHTML = `
      <div class="b-detail-toolbar"><span>${state.files.length} files · isolated workspace ${esc(state.project.id)}</span><span>${esc(file)}</span></div>
      <div class="b-file-layout">
        <div class="b-file-list">${state.files.map((entry) => `<button type="button" data-file="${esc(entry.path)}" class="${entry.path === file ? 'on' : ''}">${esc(entry.path)}<small>${Math.round(entry.bytes / 102.4) / 10} kB</small></button>`).join('')}</div>
        <pre class="b-code">${esc(state.code || 'Select a file to inspect its generated source.')}</pre>
      </div>
    `;
    host.querySelectorAll('[data-file]').forEach((button) => button.addEventListener('click', () => openFile(button.dataset.file)));
    return;
  }
  if (state.view === 'tests') {
    const result = state.queue?.tests;
    host.innerHTML = `<div class="b-test-block"><h3>Generated regression tests</h3>${result ? `<p class="b-muted">${esc(result.command)} · exit ${esc(result.code)}</p><pre>${esc([result.stdout, result.stderr].filter(Boolean).join('\n') || 'No output.')}</pre>` : '<div class="b-detail-empty">Tests have not run yet. AUTO TEST runs the generated node:test suite.</div>'}</div>`;
    return;
  }
  if (state.view === 'build') {
    const result = state.queue?.build;
    host.innerHTML = `<div class="b-test-block"><h3>Production build</h3>${result ? `<p class="b-muted">${esc(result.command)} · exit ${esc(result.code)}</p><pre>${esc([result.stdout, result.stderr].filter(Boolean).join('\n') || 'No output.')}</pre>` : '<div class="b-detail-empty">The production build has not run yet. AUTO BUILD runs it after generated source is written.</div>'}</div>`;
    return;
  }
  if (state.view === 'review') {
    const assignment = state.plan?.assignment;
    if (!assignment) {
      host.innerHTML = '<div class="b-detail-empty">The independent review appears after assignment.</div>';
      return;
    }
    host.innerHTML = `
      <div class="b-review-grid">
        <div class="b-review-card"><span class="b-review-tag">INDEPENDENT REVIEWER</span><strong>${esc(assignment.reviewer?.name)} · ${esc(assignment.reviewer?.title)}</strong><p>Outside the build group. Review checks the recorded test, build, browser and packaging evidence against the brief.</p></div>
        ${assignment.workOrder.phases.map((phase, index) => `
          <div class="b-review-card"><span class="b-review-tag">PHASE ${String(index + 1).padStart(2, '0')}</span><strong>${esc(phase.label)}</strong><p>${esc(phase.output)}</p><p>Exit: ${esc(phase.exitCheck)}</p></div>
        `).join('')}
        <div class="b-check-list">${assignment.workOrder.checks.map((check) => `<div class="b-check-row ${check.pass ? '' : 'fail'}"><i>${check.pass ? '✓' : '✕'}</i><span>${esc(check.label)}</span></div>`).join('')}</div>
      </div>
    `;
    return;
  }
  if (state.view === 'report') {
    const report = state.queue?.report?.body;
    host.innerHTML = report
      ? `<div class="b-detail-toolbar"><span>REPORT.md · delivery evidence</span><button type="button" class="b-btn tiny" id="inline-report-download">DOWNLOAD</button></div><pre class="b-code">${esc(report)}</pre>`
      : '<div class="b-detail-empty">The delivery report is written after packaging. It separates verified checks from limitations.</div>';
    $('inline-report-download')?.addEventListener('click', downloadReport);
    return;
  }
  const selected = state.selectedTask ? state.queue?.tasks?.[state.selectedTask] : null;
  const events = state.queue?.events || [];
  host.innerHTML = `
    ${selected ? `<div class="b-review-card"><span class="b-review-tag">${esc(selected.phase)} · ${esc(selected.status)}</span><strong>${esc(selected.title)}</strong><p>${esc(selected.check)}</p><pre class="b-code">${esc(selected.output || selected.error || 'No task output recorded.')}</pre></div>` : ''}
    <div class="b-log">${events.map((event) => `<div class="b-log-row"><time>${esc(fmtTime(event.at))}</time><div><strong>${esc(event.kind)}</strong><p>${esc(event.message)}</p></div></div>`).join('') || '<div class="b-detail-empty">No events yet.</div>'}</div>
  `;
}

async function loadFiles() {
  if (!state.project || state.filesLoading) return;
  state.filesLoading = true;
  try {
    const data = await api(`/projects/${encodeURIComponent(state.project.id)}/files`);
    state.files = data.files || [];
    state.filesProject = state.project.id;
    state.file = state.files.find((entry) => entry.path === 'preview.html')?.path || state.files[0]?.path || null;
    state.codeProject = null;
    if (state.file) await openFile(state.file, false);
    else renderDetail();
  } catch (error) {
    $('detail-body').innerHTML = `<div class="b-detail-empty">${esc(error.message)}</div>`;
  } finally {
    state.filesLoading = false;
  }
}

async function openFile(path, rerender = true) {
  if (!state.project) return;
  state.file = path;
  try {
    const data = await api(`/projects/${encodeURIComponent(state.project.id)}/file?path=${encodeURIComponent(path)}`);
    state.code = data.body;
    state.codeProject = state.project.id;
  } catch (error) {
    state.code = `Unable to read this file: ${error.message}`;
  }
  if (rerender) renderDetail();
}

/* ------------------------------------------------------------------ events --- */

function applyPayload(data) {
  if (!data) return;
  if (data.project) {
    if (data.project.id) state.activeId = data.project.id;
    state.project = state.project?.id === data.project.id ? { ...state.project, ...data.project } : data.project;
  }
  if (data.plan) state.plan = data.plan;
  if (data.queue) state.queue = data.queue;
}

async function refreshActive() {
  if (!state.activeId) return null;
  try {
    const data = await api(`/projects/${encodeURIComponent(state.activeId)}`);
    applyPayload(data);
    return data;
  } catch (error) {
    banner(error.message, true);
    return null;
  }
}

function setBusy(value) {
  state.busy = value;
  $('create-button').disabled = value;
  renderControls();
}

async function createProject({ overrideType = null, overrideDimension = null } = {}) {
  if (!state.server) {
    banner('The execution server is offline. Start it with `node builder-server.mjs` and reload this page.', true);
    return;
  }
  if (state.mode === 'existing') {
    $('history-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    await refreshProjects();
    toast('Choose a saved workspace in Project history.');
    return;
  }
  const brief = $('brief').value.trim();
  if (!brief) {
    toast('Write a project brief first.');
    $('brief').focus();
    return;
  }
  const type = overrideType || state.type;
  const dimension = overrideDimension || state.dimension;
  setBusy(true);
  clearBanner();
  state.files = null;
  state.filesProject = null;
  state.file = null;
  state.code = '';
  state.selectedTask = null;
  state.browserReportedFor = null;
  try {
    const data = await api('/projects', {
      method: 'POST',
      body: {
        brief,
        mode: state.mode,
        projectTypeId: type,
        dimension,
        deviceId: state.device,
        qualityId: dimension === '4d' ? (state.quality === 'immersive' ? 'immersive' : state.quality) : state.quality,
      },
    });
    applyPayload(data);
    await refreshActive();
    renderAll();
    toast(`Workspace ${data.project.id} created. Running the pipeline…`);
    await runToBrowser();
    await refreshProjects();
  } catch (error) {
    banner(error.message, true);
    toast(error.message);
  } finally {
    setBusy(false);
    await refreshActive();
    renderAll();
  }
}

async function runToBrowser() {
  if (!state.project) return null;
  const data = await api(`/projects/${encodeURIComponent(state.project.id)}/run`, { method: 'POST', body: { maxSteps: 26 } });
  applyPayload(data);
  renderAll();
  mountPreview();
  if (data.queue?.status === 'blocked') {
    const failed = Object.values(data.queue.tasks).find((task) => task.status === 'failed');
    const blocked = Object.values(data.queue.tasks).find((task) => task.status === 'blocked');
    if (failed) toast(`BLOCKED at ${failed.title}. Use AUTO FIX after inspecting the test/build output.`);
    else if (blocked) toast(`BLOCKED at ${blocked.title}. ${blocked.output || ''}`);
  }
  return data;
}

async function continueAfterBrowser() {
  if (!state.project || state.busy) return;
  const browser = state.queue?.tasks?.browser;
  if (!browser || browser.status !== 'passed') return;
  setBusy(true);
  try {
    const data = await api(`/projects/${encodeURIComponent(state.project.id)}/run`, { method: 'POST', body: { maxSteps: 12 } });
    applyPayload(data);
    renderAll();
    await refreshProjects();
  } catch (error) {
    banner(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function loadProject(id) {
  if (!state.server) return;
  state.activeId = id;
  state.files = null;
  state.filesProject = null;
  state.file = null;
  state.code = '';
  state.selectedTask = null;
  state.browserReportedFor = null;
  setBusy(true);
  try {
    await refreshActive();
    if (!state.project) return;
    state.type = state.project.type?.id || state.type;
    state.dimension = state.project.dimension || state.dimension;
    state.device = state.project.deviceId || state.device;
    state.quality = state.project.qualityId || state.quality;
    $('quality-select').value = state.quality;
    $('device-select').value = state.device;
    $('brief').value = state.project.brief;
    renderAll();
    mountPreview();
    if (state.queue?.tasks?.scaffold?.status !== 'passed' && state.queue?.status !== 'complete') await runToBrowser();
    $('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    banner(error.message, true);
  } finally {
    setBusy(false);
    renderAll();
  }
}

async function refreshProjects() {
  if (!state.server) return;
  try {
    const data = await api('/projects');
    state.projects = data.projects || [];
    renderHistory();
  } catch (error) {
    banner(error.message, true);
  }
}

function mountPreview() {
  if (!state.project) return;
  const quality = state.project.qualityId || state.quality;
  const src = `/builder-api/projects/${encodeURIComponent(state.project.id)}/preview/?quality=${encodeURIComponent(quality)}&seed=7`;
  if (state.previewSrc !== src) {
    state.previewSrc = src;
    state.browserReportedFor = null;
  }
  renderStage();
  setTimeout(inspectPreview, 3200);
}

function inspectPreview() {
  const frame = $('preview-frame');
  if (!state.project || frame.hidden) return;
  if (state.browserReportedFor === state.project.id) return;
  let scene = null;
  try {
    scene = frame.contentWindow?.__TGG_SCENE__ || null;
  } catch {
    scene = null;
  }
  const dimension = state.project.dimension;
  const needsScene = dimension === '3d' || dimension === '4d';
  let webgl = false;
  try {
    const canvas = document.createElement('canvas');
    webgl = Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    webgl = false;
  }
  let sceneState = null;
  try {
    sceneState = scene?.getState?.() || null;
  } catch {
    sceneState = null;
  }
  const ready = Boolean(scene) || !needsScene;
  reportBrowser({
    ready,
    webgl: scene ? true : needsScene ? false : webgl,
    fps: sceneState?.fps || 0,
    quality: state.project.qualityId,
    blocked: ready ? [] : ['The generated scene did not expose a running renderer. Inspect the preview console and run AUTO FIX.'],
  });
}

async function reportBrowser(payload) {
  if (!state.project) return;
  if (state.browserReportedFor === state.project.id) return;
  state.browserReportedFor = state.project.id;
  const needsWebgl = ['3d', '4d'].includes(state.project.dimension);
  const passed = payload.ready && (!needsWebgl || payload.webgl);
  $('preview-perf').textContent = passed ? `${Math.round(payload.fps || 0)} FPS` : 'BLOCKED';
  try {
    const data = await api(`/projects/${encodeURIComponent(state.project.id)}/browser-check`, { method: 'POST', body: payload });
    applyPayload(data);
    renderAll();
    if (passed) {
      if (payload.fps) $('preview-perf').textContent = `${Math.round(payload.fps)} FPS`;
      toast('Browser check passed. Continuing independent review and packaging.');
      await continueAfterBrowser();
    } else {
      toast(`Browser check BLOCKED. ${needsWebgl ? 'The preview did not report a running WebGL scene.' : 'The preview runtime did not report ready.'}`);
    }
  } catch (error) {
    banner(error.message, true);
    state.browserReportedFor = null;
  }
}

function readSceneState() {
  const frame = $('preview-frame');
  if (!state.project || frame.hidden) return;
  let scene = null;
  try {
    scene = frame.contentWindow?.__TGG_SCENE__;
  } catch {
    scene = null;
  }
  if (!scene?.getState) return;
  try {
    const value = scene.getState();
    $('state-time').textContent = `DAY ${value.day} · ${fmtClock(value.time)}`;
    $('state-weather').textContent = String(value.weather || '—').toUpperCase();
    $('state-event').textContent = value.event?.label || '—';
    $('state-fps').textContent = `${value.fps || 0} FPS`;
    $('state-objective').textContent = value.completed ? 'All signals changed' : value.near ? `Ring ${String(value.near).replace('signal-', '').toUpperCase()} in range · E` : `${value.interacted}/3 signals changed`;
    $('preview-perf').textContent = `${value.fps || 0} FPS · ${String(value.quality || '').toUpperCase()}`;
  } catch {
    // scene can be between initialisation frames
  }
}

/* ---------------------------------------------------------------- auto flow --- */

async function stepOnce() {
  if (!state.project || state.busy) return null;
  setBusy(true);
  try {
    const data = await api(`/projects/${encodeURIComponent(state.project.id)}/step`, { method: 'POST' });
    applyPayload(data);
    if (data.task?.id === 'scaffold') {
      state.files = null;
      state.filesProject = null;
    }
    renderAll();
    if (data.task?.id === 'browser' && data.task?.status === 'blocked') {
      mountPreview();
      toast('Tests and build are checked. Attach the live preview to unlock the browser check.');
    } else if (data.task?.status === 'failed') {
      toast(`Check failed: ${data.task.error || data.task.output || data.task.id}. AUTO FIX can regenerate and rerun.`);
    }
    await refreshProjects();
    return data;
  } catch (error) {
    banner(error.message, true);
    return null;
  } finally {
    setBusy(false);
    renderAll();
  }
}

async function runUntil(targetId) {
  if (!state.project) return;
  for (let index = 0; index < 24; index += 1) {
    const task = state.queue?.tasks?.[targetId];
    if (!task || task.status === 'passed') {
      renderAll();
      return;
    }
    if (task.status === 'failed' || task.status === 'blocked') {
      renderAll();
      return;
    }
    const data = await stepOnce();
    if (!data?.task) return;
    if (data.task.status === 'blocked' || data.task.status === 'failed') {
      if (data.task.id === 'browser') mountPreview();
      return;
    }
  }
}

async function repairProject() {
  if (!state.project || state.busy) return;
  setBusy(true);
  try {
    const data = await api(`/projects/${encodeURIComponent(state.project.id)}/repair`, { method: 'POST' });
    applyPayload(data);
    state.files = null;
    state.filesProject = null;
    renderAll();
    toast(data.message || 'Auto Fix completed.');
    await refreshProjects();
  } catch (error) {
    banner(error.message, true);
  } finally {
    setBusy(false);
    renderAll();
  }
}

async function applyOptimizedQuality() {
  if (!state.project) return;
  const recommended = defaultQualityFor(state.project.deviceId, state.project.dimension);
  try {
    const data = await api(`/projects/${encodeURIComponent(state.project.id)}/quality`, { method: 'POST', body: { qualityId: recommended } });
    applyPayload(data);
    state.quality = recommended;
    $('quality-select').value = recommended;
    renderAll();
    postPreview('builder:set-quality', { quality: recommended });
    toast(`Optimized to ${qualityById(recommended)?.label || recommended}. Live preview updated.`);
  } catch (error) {
    banner(error.message, true);
  }
}

async function manualCommit() {
  if (!state.project || state.busy) return;
  setBusy(true);
  try {
    const data = await api(`/projects/${encodeURIComponent(state.project.id)}/commit`, { method: 'POST' });
    await refreshActive();
    renderAll();
    toast(`Local recovery commit ${data.commit?.hash || 'created'} (not pushed).`);
  } catch (error) {
    banner(error.message, true);
  } finally {
    setBusy(false);
  }
}

function postPreview(type, extra = {}) {
  try {
    $('preview-frame').contentWindow?.postMessage({ type, ...extra }, location.origin);
  } catch {
    // preview not attached
  }
}

async function runAuto(action) {
  if (!state.server && action !== 'auto-mode') {
    banner('The execution server is offline. Start it with `node builder-server.mjs`.', true);
    return;
  }
  if (state.pref === 'speed' && ['auto-mode', 'auto-build', 'auto-3d', 'auto-4d'].includes(action)) {
    state.quality = state.dimension === '4d' ? 'balanced' : 'mobile';
    $('quality-select').value = state.quality;
  }
  if (action === 'speed' || action === 'quality' || action === 'focus') {
    state.pref = action;
    $('autonomy-segments').querySelectorAll('[data-pref]').forEach((entry) => entry.classList.toggle('on', entry.dataset.pref === action));
    toast(`${AUTO_LABELS.get(action)?.label || action} selected.`);
    return;
  }
  if (action === 'auto-mode') {
    if (!state.project) await createProject();
    else if (state.queue?.status === 'complete') toast('This queue is complete. Open Report or Export.');
    else if (state.queue?.tasks?.browser?.status !== 'passed') await runToBrowser();
    else await continueAfterBrowser();
    return;
  }
  if (action === 'auto-3d') {
    await createProject({ overrideType: 'game-3d', overrideDimension: '3d' });
    return;
  }
  if (action === 'auto-4d') {
    await createProject({ overrideType: 'experience-4d', overrideDimension: '4d' });
    return;
  }
  if (!state.project) {
    toast('Create or open a workspace first.');
    return;
  }
  if (action === 'auto-next') { await stepOnce(); return; }
  if (action === 'auto-fix') { await repairProject(); return; }
  if (action === 'auto-test') { await runUntil('tests'); return; }
  if (action === 'auto-build') { await runUntil('build'); mountPreview(); return; }
  if (action === 'auto-review') { await runUntil('review'); return; }
  if (action === 'auto-recovery') { await manualCommit(); return; }
  if (action === 'auto-optimize') { await applyOptimizedQuality(); return; }
  await runToBrowser();
}

/* ------------------------------------------------------------------ wireup --- */

async function downloadReport() {
  if (!state.project) return;
  try {
    const response = await fetch(`/builder-api/projects/${encodeURIComponent(state.project.id)}/file?path=REPORT.md`);
    if (!response.ok) throw new Error('The delivery report has not been written yet.');
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${state.project.id}-REPORT.md`;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    toast(error.message);
  }
}

function wireStatic() {
  $('create-form').addEventListener('submit', (event) => { event.preventDefault(); createProject(); });
  $('existing-button').addEventListener('click', () => {
    $('history-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    refreshProjects();
  });
  $('refresh-projects').addEventListener('click', () => {
    refreshProjects();
    $('history-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('history-refresh').addEventListener('click', refreshProjects);
  $('download-report').addEventListener('click', downloadReport);
  $('reload-preview').addEventListener('click', () => {
    if (!state.project) return;
    state.browserReportedFor = null;
    const frame = $('preview-frame');
    try {
      frame.contentWindow?.location.reload();
    } catch {
      state.previewSrc = null;
      mountPreview();
    }
    toast('Preview reloaded. Re-running the live browser check.');
  });
  $('preview-quality').addEventListener('change', (event) => {
    if (!state.project) return;
    const qualityId = event.target.value;
    postPreview('builder:set-quality', { quality: qualityId });
    api(`/projects/${encodeURIComponent(state.project.id)}/quality`, { method: 'POST', body: { qualityId } })
      .then((data) => {
        applyPayload(data);
        state.quality = qualityId;
        $('quality-select').value = qualityId;
        renderAll();
        toast(`Preview quality: ${qualityById(qualityId)?.label || qualityId}`);
      })
      .catch((error) => toast(error.message));
  });
  $('preview-interact').addEventListener('click', () => {
    postPreview('builder:interact');
    toast('Interaction sent to the live world. Move near a signal ring to change it.');
  });
  $('preview-camera').addEventListener('click', () => {
    postPreview('builder:reset-camera');
    toast('Camera perspective toggled in the live scene.');
  });
  $('detail-tabs').addEventListener('click', (event) => {
    const button = event.target.closest('[data-tab]');
    if (!button) return;
    state.view = button.dataset.tab;
    $('detail-tabs').querySelectorAll('[data-tab]').forEach((tab) => tab.classList.toggle('on', tab === button));
    renderDetail();
  });
  document.addEventListener('keydown', (event) => {
    if (event.target.matches('input, textarea, select')) return;
    if (event.code === 'KeyG' && state.project) postPreview('builder:interact');
  });
  window.addEventListener('message', (event) => {
    const frame = $('preview-frame');
    if (!frame || event.source !== frame.contentWindow) return;
    const data = event.data || {};
    if (data.type === 'builder:ready') {
      $('preview-perf').textContent = `${Math.round(data.state?.fps || 0)} FPS`;
      // Let one frame window elapse so the recorded browser check includes a
      // measured frame rate instead of the zero value at initialisation.
      if (state.project) setTimeout(inspectPreview, 1600);
    }
    if (data.type === 'builder:perf') {
      $('preview-perf').textContent = `${Math.round(data.fps || 0)} FPS · ${String(data.quality || '').toUpperCase()}`;
      $('state-fps').textContent = `${Math.round(data.fps || 0)} FPS`;
      if (data.time != null) $('state-time').textContent = `DAY ${data.day || state.project?.day || 1} · ${fmtClock(data.time)}`;
      if (data.weather) $('state-weather').textContent = String(data.weather).toUpperCase();
    }
  });
  $('preview-frame').addEventListener('load', () => setTimeout(inspectPreview, 2800));
}

function wireGameMaker() {
  const controls = $('game-maker-targets');
  const download = $('game-maker-export');
  const summary = $('game-maker-summary');
  let preset = null;

  const syncPreset = () => {
    const match = preset && state.type === preset.projectTypeId &&
      state.dimension === preset.dimension && state.device === preset.deviceId &&
      state.quality === preset.qualityId && state.mode === preset.mode;
    controls.querySelectorAll('button').forEach(button => {
      const selected = Boolean(match && button.dataset.makerTarget === preset.target);
      button.classList.toggle('on', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    download.disabled = !match;
    summary.textContent = match
      ? preset.label + ' target · ' + preset.input + ' · ' +
        (qualityById(preset.qualityId)?.label || preset.qualityId) + '. Press Build Project when the executor is connected, or save this brief.'
      : 'Pick a target to load a 3D game preset. Custom controls remain available below.';
    return Boolean(match);
  };

  const select = (target) => {
    const p = gameMakerTarget(target);
    if (!p) return;
    preset = p;
    $('type-grid').querySelector('[data-type="game-3d"]').click();
    $('dimension-segments').querySelector('[data-dimension="3d"]').click();
    $('mode-segments').querySelector('[data-mode="new"]').click();
    // Detecting the current browser may help suggest a profile, but an explicit
    // target always wins. Reuse the existing form's state and build pipeline.
    $('device-select').value = p.deviceId;
    $('device-select').dispatchEvent(new Event('change'));
    $('quality-select').value = p.qualityId;
    $('quality-select').dispatchEvent(new Event('change'));
    syncPreset();
  };

  controls.addEventListener('click', event => {
    const button = event.target.closest('[data-maker-target]');
    if (button) select(button.dataset.makerTarget);
  });
  for (const id of ['type-grid', 'dimension-segments', 'mode-segments'])
    $(id).addEventListener('click', syncPreset);
  for (const id of ['device-select', 'quality-select'])
    $(id).addEventListener('change', syncPreset);
  download.addEventListener('click', () => {
    const draft = syncPreset() ? gameMakerHandoff(preset.target, $('brief').value) : null;
    if (!draft) { toast('Enter a short project brief and choose a preset.'); return; }
    const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' }));
    const link = Object.assign(document.createElement('a'), {
      href: url, download: 'tgg-game-maker-' + preset.target + '-brief.json',
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Brief saved. No build or publish was run.');
  });

  const requested = new URLSearchParams(location.search).get('maker');
  if (requested) select(requested);
}

async function boot() {
  detectProfile();
  populateSelectors();
  wireStatic();
  wireGameMaker();
  renderHistory();
  renderControls();
  try {
    const health = await api('/health');
    state.server = Boolean(health.ok);
    clearBanner();
    $('create-note').textContent = `Execution server online · ${health.workspaces} workspace${health.workspaces === 1 ? '' : 's'} · Node ${health.node} · no external calls.`;
    await refreshProjects();
  } catch {
    state.server = false;
    banner('Execution server offline. In the project terminal run `node builder-server.mjs`, then reload. The cockpit will not pretend a build ran.', true);
    $('create-note').textContent = 'Execution server offline. Start it with node builder-server.mjs.';
  }
  renderServer();
  renderControls();
  clearInterval(state.tickTimer);
  state.tickTimer = setInterval(readSceneState, 1000);
}

boot();
