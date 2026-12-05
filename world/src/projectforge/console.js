/**
 * TGG ProjectForge — Console.
 *
 * A working workspace over the existing ProjectForge API: dashboard, creation
 * wizard, file explorer, editor, read-only command console, static preview,
 * version history, export and settings. It adds no second engine: every write
 * goes through ProjectForgeWorkspace, so the four-outcome audit and the per-file
 * receipts still apply.
 *
 * Deliberate limits, shown in the page rather than hidden:
 * - no language model is connected; the builder uses the deterministic templates
 * - React/JSX has no bundler or isolated execution here, so it is not previewed
 * - the preview is stored files rendered in a sandboxed iframe, not a build
 * - the terminal answers from the project store; it starts no process
 */
import './console.css';
import {
  ProjectForgeWorkspace,
  PROJECTFORGE_STORAGE_KEY,
  languageOf,
} from './index.js';
import {
  buildPreview,
  recommendTemplate,
  runConsoleCommand,
  sortFilePaths,
} from './console-model.js';
import { validateSource } from './validate.js';

const workspace = new ProjectForgeWorkspace({});
const root = document.getElementById('projectforge-root');

const state = {
  view: 'dashboard',
  projectId: null,
  path: null,
  draft: null,
  device: 'desktop',
  busy: false,
  message: null,
  terminal: [],
  form: blankForm(),
  historyPath: null,
  exported: null,
  auditResult: null,
};

function blankForm() {
  return { name: '', description: '', template: 'static-site', touched: false, references: [] };
}

const VIEWS = [
  { id: 'dashboard', glyph: '▦', label: 'Dashboard', note: 'projects and counts' },
  { id: 'new', glyph: '+', label: 'New project', note: 'wizard and builder' },
  { id: 'code', glyph: '</>', label: 'Code workspace', note: 'files, editor, console' },
  { id: 'preview', glyph: '▷', label: 'Preview', note: 'stored files, iframe' },
  { id: 'history', glyph: '↺', label: 'History', note: 'versions and reverts' },
  { id: 'export', glyph: '↓', label: 'Export', note: 'portable JSON' },
  { id: 'settings', glyph: '⚙', label: 'Settings', note: 'limits and audit' },
];

/* ------------------------------------------------------------------------- */
/* DOM helpers                                                               */
/* ------------------------------------------------------------------------- */

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'value') node.value = value;
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key === 'dataset' && typeof value === 'object') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  const add = (child) => {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) child.forEach(add);
    else if (child instanceof Node) node.appendChild(child);
    else node.appendChild(document.createTextNode(String(child)));
  };
  children.forEach(add);
  return node;
}

function button(label, { onClick = null, variant = '', disabled = false, title = '' } = {}) {
  return el('button', { type: 'button', class: `pf-btn ${variant}`.trim(), onclick: onClick, disabled, title }, label);
}

function chip(label, tone = '') {
  return el('span', { class: `pf-chip ${tone}`.trim(), text: label });
}

function panel({ kicker, title, note, actions = [] }, ...body) {
  return el('section', { class: 'pf-panel' },
    el('header', { class: 'pf-panel-head' },
      el('div', {},
        kicker ? el('div', { class: 'pf-kicker', text: kicker }) : null,
        el('h2', { text: title }),
        note ? el('p', { class: 'pf-note', text: note }) : null,
      ),
      actions.length ? el('div', { class: 'pf-panel-actions' }, ...actions) : null,
    ),
    el('div', { class: 'pf-panel-body' }, ...body),
  );
}

function metric(label, value, sub) {
  return el('div', { class: 'pf-metric' },
    el('span', { class: 'pf-metric-label', text: label }),
    el('strong', { class: 'pf-metric-value', text: String(value) }),
    sub ? el('span', { class: 'pf-metric-sub', text: sub }) : null,
  );
}

/* ------------------------------------------------------------------------- */
/* Data access                                                               */
/* ------------------------------------------------------------------------- */

let snapCache = null;

/** One store read per paint; every write path drops the cache. */
function snapshot() {
  if (!snapCache) snapCache = workspace.snapshot();
  return snapCache;
}

function projects() {
  return snapshot().projects;
}

/** Same-named projects stay distinguishable in a picker. */
function projectLabels(list) {
  const counts = new Map();
  for (const item of list) counts.set(item.name, (counts.get(item.name) || 0) + 1);
  return new Map(list.map((item) => [
    item.id,
    counts.get(item.name) > 1 ? `${item.name} · ${item.template} · ${item.id.slice(-4)}` : `${item.name} · ${item.template}`,
  ]));
}

function currentProject() {
  return projects().find((project) => project.id === state.projectId) || null;
}

function fileRows(projectId) {
  return snapshot().files.filter((file) => file.projectId === projectId);
}

function loadFile(projectId, path) {
  return workspace.getFile(projectId, path);
}

function receiptFor(version) {
  if (!version?.receiptId) return null;
  try {
    return workspace.getReceipt(version.receiptId);
  } catch {
    return null;
  }
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().slice(0, 16).replace('T', ' ');
}

function filesWithContent(projectId) {
  return fileRows(projectId)
    .map((row) => {
      const file = loadFile(projectId, row.path);
      const current = file?.versions?.[file.versions.length - 1];
      return { path: row.path, version: current?.version ?? 1, content: current?.content ?? '' };
    })
    .filter((file) => typeof file.content === 'string');
}

function openProject(projectId, view = 'code') {
  state.projectId = projectId;
  state.path = null;
  state.draft = null;
  state.historyPath = null;
  state.view = view;
  state.exported = null;
  state.auditResult = null;
  render();
}

/* ------------------------------------------------------------------------- */
/* Shell                                                                     */
/* ------------------------------------------------------------------------- */

function render() {
  snapCache = null;
  root.innerHTML = '';
  const project = currentProject();
  const shell = el('div', { class: 'pf-shell' },
    rail(project),
    el('main', { class: 'pf-main' },
      topbar(project),
      el('div', { class: 'pf-content' },
        state.message ? el('div', { class: `pf-message ${state.message.tone || ''}`.trim(), role: 'status', 'aria-live': 'polite' },
          el('strong', { text: state.message.title }),
          el('span', { text: state.message.body }),
          button('Dismiss', { variant: 'ghost', onClick: () => { state.message = null; render(); } }),
        ) : null,
        state.busy ? el('div', { class: 'pf-busy', text: 'Working…' }) : null,
        viewBody(project),
      ),
      el('footer', { class: 'pf-footer' },
        el('span', { text: 'TGG PROJECTFORGE · CONSOLE' }),
        el('span', { text: `storage ${PROJECTFORGE_STORAGE_KEY}` }),
        el('span', { text: 'TGG Flow frozen · no deployment' }),
      ),
    ),
  );
  root.appendChild(shell);
}

function rail(project) {
  const nav = el('div', { class: 'pf-nav' },
    ...VIEWS.map((view) => el('button', {
      type: 'button',
      class: `pf-nav-btn ${state.view === view.id ? 'active' : ''}`.trim(),
      'aria-current': state.view === view.id ? 'page' : null,
      onclick: () => { state.view = view.id; state.message = null; render(); },
    },
    el('span', { class: 'pf-nav-glyph', text: view.glyph }),
    el('span', { class: 'pf-nav-copy' },
      el('strong', { text: view.label }),
      el('small', { text: view.note }),
    ),
    )),
  );

  const labels = projectLabels(projects());
  const projectPicker = el('div', { class: 'pf-picker' },
    el('label', { class: 'pf-kicker', for: 'pf-project-select', text: 'OPEN PROJECT' }),
    el('select', {
      id: 'pf-project-select',
      class: 'pf-select',
      onchange: (event) => {
        const value = event.target.value;
        if (value) openProject(value, state.view === 'dashboard' ? 'code' : state.view);
      },
    },
    el('option', { value: '', text: projects().length ? 'Select a project…' : 'No projects yet' }),
    ...projects().map((item) => el('option', {
      value: item.id,
      text: labels.get(item.id),
      selected: item.id === project?.id,
    })),
    ),
  );

  return el('aside', { class: 'pf-rail' },
    el('div', { class: 'pf-brand' },
      el('div', { class: 'pf-brand-mark', text: 'PF' }),
      el('div', { class: 'pf-brand-copy' },
        el('strong', { text: 'PROJECTFORGE' }),
        el('span', { text: 'console · v1' }),
      ),
    ),
    projectPicker,
    nav,
    el('div', { class: 'pf-rail-bottom' },
      el('div', { class: 'pf-local' },
        el('span', { class: 'pf-dot' }),
        el('div', {},
          el('strong', { text: 'LOCAL FIRST' }),
          el('span', { text: 'browser storage, one owner' }),
        ),
      ),
      el('a', { class: 'pf-rail-link', href: './engineering.html' }, 'Engineering control plane', el('span', { text: '↗' })),
      el('a', { class: 'pf-rail-link', href: './forge.html' }, 'TGG Forge', el('span', { text: '↗' })),
      el('p', { class: 'pf-build', text: 'templates static-site · react-vite' }),
    ),
  );
}

function topbar(project) {
  return el('header', { class: 'pf-top' },
    el('div', { class: 'pf-crumb' },
      el('span', { text: 'PROJECTFORGE' }),
      el('span', { text: '/' }),
      el('b', { text: project ? project.name : 'workspace' }),
      project ? el('span', { class: 'pf-crumb-template', text: project.template }) : null,
    ),
    el('div', { class: 'pf-top-actions' },
      chip('Flow frozen', 'muted'),
      project ? chip(`${fileRows(project.id).length} files`) : chip('no project open'),
      project ? button('Preview', { variant: 'ghost', onClick: () => { state.view = 'preview'; render(); } }) : null,
      project ? button('New project', { onClick: () => { state.view = 'new'; render(); } }) : null,
    ),
  );
}

/* ------------------------------------------------------------------------- */
/* Views                                                                     */
/* ------------------------------------------------------------------------- */

function viewBody(project) {
  if (state.view === 'new') return newProjectView();
  if (!project) {
    const fallback = projects()[0];
    if (!fallback) return emptyWorkspace();
    state.projectId = fallback.id;
    return viewBody(fallback);
  }
  if (state.view === 'code') return codeView(project);
  if (state.view === 'preview') return previewView(project);
  if (state.view === 'history') return historyView(project);
  if (state.view === 'export') return exportView(project);
  if (state.view === 'settings') return settingsView(project);
  return dashboardView(project);
}

function emptyWorkspace() {
  return el('div', { class: 'pf-stack' },
    el('section', { class: 'pf-hero' },
      el('div', { class: 'pf-hero-copy' },
        el('div', { class: 'pf-kicker', text: 'TGG PROJECTFORGE · CONSOLE' }),
        el('h1', {}, 'Describe it. ', el('span', { text: 'Build it.' })),
        el('p', {
          text: 'The console is a working workspace over the existing ProjectForge engine. Start with a template, then edit files, check versions, preview plain HTML projects and export the result.',
        }),
        el('div', { class: 'pf-hero-actions' },
          button('Create the first project', { onClick: () => { state.view = 'new'; render(); } }),
          button('Open Engineering', { variant: 'ghost', onClick: () => { window.location.href = './engineering.html'; } }),
        ),
      ),
      el('div', { class: 'pf-hero-mark' },
        el('span', { text: '</>' }),
        el('small', { text: 'STORED FILES · REAL RECEIPTS' }),
      ),
    ),
    panel({ kicker: 'WHAT IS REAL HERE', title: 'Capabilities and limits', note: 'Everything below is enforced by the existing API, not by the console.' },
      el('ul', { class: 'pf-truth-list' },
        el('li', {}, el('b', { text: 'Real: ' }), 'deterministic template generation, per-file receipts, selective rebuild, versioned history and revert, structural validation, audited export.'),
        el('li', {}, el('b', { text: 'Not connected: ' }), 'no language model, no bundler or dev server, no isolated execution, no deployment. The console says so where it matters.'),
        el('li', {}, el('b', { text: 'Preview: ' }), 'plain HTML projects render from their stored files in a sandboxed iframe. React projects are listed with their entry files instead of a fake page.'),
      ),
    ),
  );
}

function dashboardView(project) {
  const snap = snapshot();
  const rows = fileRows(project.id);
  return el('div', { class: 'pf-stack' },
    el('section', { class: 'pf-hero compact' },
      el('div', { class: 'pf-hero-copy' },
        el('div', { class: 'pf-kicker', text: 'PROJECT DASHBOARD' }),
        el('h1', {}, project.name),
        el('p', { text: project.summary || 'No summary yet. The project template is stored and every file has a receipt.' }),
        el('div', { class: 'pf-hero-actions' },
          button('Open code workspace', { onClick: () => { state.view = 'code'; render(); } }),
          button('Preview', { variant: 'ghost', onClick: () => { state.view = 'preview'; render(); } }),
          button('History', { variant: 'ghost', onClick: () => { state.view = 'history'; render(); } }),
        ),
      ),
      el('div', { class: 'pf-hero-meta' },
        chip(project.template, 'violet'),
        chip(project.status, 'mint'),
        el('small', { text: `created ${formatDate(project.createdAt)}` }),
        el('small', { text: `updated ${formatDate(project.updatedAt)}` }),
      ),
    ),
    el('div', { class: 'pf-metrics' },
      metric('PROJECTS', snap.projects.length, 'in this workspace'),
      metric('FILES', rows.length, 'current versions'),
      metric('GENERATIONS', snap.generationCount, 'receipts recorded'),
      metric('AUDIT RECORDS', snap.auditCount, snap.auditError ? 'write error reported' : 'append-only log'),
    ),
    el('div', { class: 'pf-grid two' },
      panel({ kicker: 'PROJECTS', title: 'All projects', note: 'Selecting a project opens its code workspace.' },
        el('div', { class: 'pf-table' },
          el('div', { class: 'pf-row head' },
            el('span', { text: 'NAME' }), el('span', { text: 'TEMPLATE' }),
            el('span', { text: 'FILES' }), el('span', { text: 'STATE' }), el('span', { text: '' }),
          ),
          ...snap.projects.map((item) => el('div', { class: `pf-row ${item.id === project.id ? 'selected' : ''}`.trim() },
            el('strong', { text: item.name }),
            el('code', { text: item.template }),
            el('span', { text: String(fileRows(item.id).length) }),
            el('span', {}, chip(item.status, 'mint')),
            button('Open', { variant: 'ghost', onClick: () => openProject(item.id, 'code') }),
          )),
        ),
        el('p', { class: 'pf-small', text: `Storage ${PROJECTFORGE_STORAGE_KEY}. Projects stay in this browser; there is no server or account layer.` }),
      ),
      panel({ kicker: 'PROJECT HEALTH', title: 'Structural check', note: 'A structural scan of the current file contents — not a build or a test run.' },
        ...validationReport(project.id),
        el('div', { class: 'pf-hero-actions' },
          button('Re-check', { variant: 'ghost', onClick: () => render() }),
          button('Settings', { variant: 'ghost', onClick: () => { state.view = 'settings'; render(); } }),
        ),
      ),
    ),
  );
}

function validationReport(projectId) {
  let report;
  try {
    report = workspace.validateProject(projectId);
  } catch (error) {
    return [el('p', { class: 'pf-error', text: error.message })];
  }
  const failures = report.files.filter((file) => !file.ok);
  return [
    el('div', { class: 'pf-verdict' },
      el('strong', { class: report.ok ? 'ok' : 'bad', text: report.ok ? 'PASSED' : 'FAILED' }),
      el('span', { text: `${report.files.length} files · ${report.checked} checked · ${report.skipped} skipped` }),
    ),
    ...failures.map((file) => el('div', { class: 'pf-issue' },
      el('code', { text: file.path }),
      el('span', { text: file.issues.map((issue) => `${issue.code}${issue.line ? ` at line ${issue.line}` : ''}`).join(', ') }),
    )),
    failures.length ? null : el('p', { class: 'pf-small', text: 'No structural issues found. Delimiters and JSON parse cleanly.' }),
  ].filter(Boolean);
}

function newProjectView() {
  const catalog = workspace.templates();
  const form = state.form;
  const recommendation = el('p', { class: 'pf-recommend' });
  const paintRecommendation = () => {
    const hint = recommendTemplate(form.description);
    recommendation.textContent = `${hint.reason} Suggested template: ${hint.template}.`;
    return hint;
  };

  const nameInput = el('input', {
    class: 'pf-input',
    id: 'pf-name',
    maxlength: '120',
    placeholder: 'Harbour Notes',
    value: form.name,
  });
  nameInput.addEventListener('input', () => { form.name = nameInput.value; });

  const descriptionInput = el('textarea', {
    class: 'pf-textarea',
    id: 'pf-description',
    rows: '5',
    placeholder: 'Build me a music streaming application with artist profiles, playlists, search, an upload center and an admin dashboard.',
  });
  descriptionInput.value = form.description;

  const templateSelect = el('select', { class: 'pf-select', id: 'pf-template' },
    ...catalog.map((template) => el('option', {
      value: template.id,
      text: `${template.name || template.id} · ${template.id}`,
      selected: template.id === form.template,
    })),
  );
  templateSelect.addEventListener('change', () => {
    form.template = templateSelect.value;
    form.touched = true;
    paintRecommendation();
  });

  descriptionInput.addEventListener('input', () => {
    form.description = descriptionInput.value;
    const hint = paintRecommendation();
    if (!form.touched) {
      form.template = hint.template;
      templateSelect.value = hint.template;
    }
  });

  const referenceList = el('ul', { class: 'pf-references' });
  const paintReferences = () => {
    referenceList.innerHTML = '';
    for (const file of form.references) {
      referenceList.appendChild(el('li', {},
        el('strong', { text: file.name }),
        el('span', { text: `${file.type} · ${Math.round(file.size / 1024)} KB · reference only` }),
      ));
    }
  };
  paintReferences();
  paintRecommendation();

  const referenceInput = el('input', {
    type: 'file',
    id: 'pf-reference',
    accept: 'image/*',
    multiple: true,
    class: 'pf-file',
    onchange: (event) => {
      form.references = Array.from(event.target.files || []).map((file) => ({
        name: file.name,
        size: file.size,
        type: file.type || 'unknown',
      }));
      paintReferences();
    },
  });

  const create = async () => {
    const name = form.name.trim();
    if (!name) {
      state.message = { tone: 'warn', title: 'Name required', body: 'Give the project a name before creating it.' };
      render();
      return;
    }
    state.busy = true;
    render();
    try {
      const result = await workspace.generateProject({
        name,
        summary: form.description.trim(),
        template: form.template,
      });
      const suggested = recommendTemplate(form.description).template;
      state.busy = false;
      state.form = blankForm();
      state.message = {
        tone: '',
        title: 'Project created',
        body: `${result.files.length} files written with ${result.receipts?.length ?? result.files.length} receipts.${suggested === form.template ? '' : ' The description suggested a different template.'}`,
      };
      openProject(result.project.id, 'code');
    } catch (error) {
      state.busy = false;
      state.message = { tone: 'warn', title: 'Creation failed', body: `${error.code || 'error'}: ${error.message}` };
      render();
    }
  };

  return el('div', { class: 'pf-stack' },
    panel({
      kicker: 'PHASE 1 · NEW PROJECT',
      title: 'Create a project',
      note: 'The description is stored as the project summary and drives the template suggestion. No model is connected, so nothing is generated from the words themselves.',
    },
      el('div', { class: 'pf-form' },
        el('label', { class: 'pf-field', for: 'pf-name' }, el('span', { text: 'PROJECT NAME' }), nameInput),
        el('label', { class: 'pf-field', for: 'pf-description' },
          el('span', { text: 'DESCRIBE THE APPLICATION' }),
          descriptionInput,
          recommendation,
        ),
        el('label', { class: 'pf-field', for: 'pf-template' },
          el('span', { text: 'STARTING TEMPLATE' }),
          templateSelect,
        ),
        el('div', { class: 'pf-field' },
          el('span', { text: 'SCREENSHOT OR SKETCH (OPTIONAL)' }),
          referenceInput,
          el('p', { class: 'pf-small', text: 'Files stay in this page and are never uploaded, analysed or sent to a model. They are listed as references only.' }),
          referenceList,
        ),
        el('div', { class: 'pf-hero-actions' },
          button('Create project', { onClick: create, disabled: state.busy }),
          button('Back to dashboard', { variant: 'ghost', onClick: () => { state.view = 'dashboard'; render(); } }),
        ),
      ),
    ),
    panel({ kicker: 'TEMPLATES IN THIS BUILD', title: 'What each template writes', note: 'Both templates come from the existing deterministic engine.' },
      el('div', { class: 'pf-grid two tight' },
        ...catalog.map((template) => el('div', { class: 'pf-template-card' },
          el('strong', { text: template.name || template.id }),
          el('code', { text: template.id }),
          el('p', { text: template.description || 'Deterministic starter files.' }),
          el('small', { text: (template.files || []).join(' · ') || '' }),
        )),
      ),
    ),
  );
}

function codeView(project) {
  const listing = fileRows(project.id);
  const byPath = new Map(listing.map((file) => [file.path, file]));
  const rows = sortFilePaths(listing.map((file) => file.path)).map((path) => byPath.get(path));
  if (!state.path) state.path = rows[0]?.path ?? null;
  const file = state.path ? loadFile(project.id, state.path) : null;
  const current = file?.versions?.[file.versions.length - 1];
  if (current && state.draft === null) state.draft = current.content;

  const explorer = el('div', { class: 'pf-explorer' },
    el('div', { class: 'pf-explorer-head' },
      el('span', { class: 'pf-kicker', text: 'FILES' }),
      el('span', { class: 'pf-small', text: `${rows.length} paths` }),
    ),
    ...rows.map((row) => el('button', {
      type: 'button',
      class: `pf-file-row ${row.path === state.path ? 'active' : ''}`.trim(),
      onclick: () => { state.path = row.path; state.draft = null; state.terminal = []; render(); },
    },
    el('span', { class: 'pf-file-name', text: row.path }),
    el('span', { class: 'pf-file-version', text: `v${row.version}` }),
    )),
  );

  const issuesBox = el('div', { class: 'pf-issues' });
  const paintIssues = (content) => {
    issuesBox.innerHTML = '';
    if (!state.path) return;
    const result = validateSource(state.path, content);
    issuesBox.appendChild(el('span', { class: `pf-chip ${result.ok ? 'mint' : 'amber'}`.trim(), text: result.ok ? 'structural check passed' : `${result.issues.length} structural issue(s)` }));
    for (const issue of result.issues) {
      issuesBox.appendChild(el('code', { text: `${issue.code}${issue.line ? ` · line ${issue.line}` : ''}` }));
    }
  };

  const editor = el('textarea', {
    class: 'pf-editor',
    spellcheck: 'false',
    'aria-label': `Editor for ${state.path || 'file'}`,
    oninput: (event) => {
      state.draft = event.target.value;
      paintIssues(state.draft);
    },
  });
  editor.value = state.draft ?? '';

  if (state.path) paintIssues(state.draft ?? '');

  const save = async (content) => {
    if (!state.path) return;
    state.busy = true;
    render();
    try {
      const result = await workspace.rebuildFile({
        projectId: project.id,
        path: state.path,
        content,
        instructions: content == null ? 'Console: re-render from template' : 'Console: manual edit',
      });
      state.busy = false;
      state.draft = null;
      state.message = {
        tone: '',
        title: `Saved ${state.path} as v${result.version}`,
        body: result.duplicate
          ? 'The content matched the current version, so no new generation was recorded.'
          : `${result.impacted?.length || 0} dependent file(s) reported as impacted; no other file was rewritten.`,
      };
      render();
    } catch (error) {
      state.busy = false;
      state.message = { tone: 'warn', title: 'Save failed', body: `${error.code || 'error'}: ${error.message}` };
      render();
    }
  };

  const terminalOutput = el('pre', { class: 'pf-terminal-output' });
  const appendTerminal = (lines) => {
    state.terminal = [...state.terminal, ...lines].slice(-300);
    terminalOutput.textContent = state.terminal.join('\n');
    terminalOutput.scrollTop = terminalOutput.scrollHeight;
  };
  terminalOutput.textContent = state.terminal.join('\n');
  const terminalInput = el('input', {
    class: 'pf-terminal-input',
    placeholder: 'help',
    'aria-label': 'Console command',
    onkeydown: (event) => {
      if (event.key !== 'Enter') return;
      const value = event.target.value;
      event.target.value = '';
      appendTerminal([`› ${value}`]);
      const context = {
        project,
        files: filesWithContent(project.id),
        validation: value.trim().toLowerCase().startsWith('validate') ? workspace.validateProject(project.id) : null,
      };
      const result = runConsoleCommand(value, context);
      if (result.action === 'clear') {
        state.terminal = [];
        terminalOutput.textContent = '';
      } else {
        appendTerminal(result.lines);
      }
    },
  });

  return el('div', { class: 'pf-stack' },
    el('div', { class: 'pf-workspace' },
      explorer,
      el('div', { class: 'pf-editor-pane' },
        el('div', { class: 'pf-editor-head' },
          el('div', {},
            el('code', { class: 'pf-path', text: state.path || 'no file selected' }),
            el('span', { class: 'pf-small', text: current ? `v${current.version} · ${languageOf(state.path || '')}` : 'select a file' }),
          ),
          el('div', { class: 'pf-editor-actions' },
            button('Save & rebuild', { onClick: () => save(state.draft), disabled: !state.path || state.busy }),
            button('Re-render from template', { variant: 'ghost', onClick: () => save(null), disabled: !state.path || state.busy, title: 'Replace this file with the current template output' }),
            button('Discard', { variant: 'ghost', onClick: () => { state.draft = null; render(); }, disabled: state.draft === null }),
          ),
        ),
        issuesBox,
        editor,
        el('div', { class: 'pf-terminal' },
          el('div', { class: 'pf-terminal-head' },
            el('span', { class: 'pf-kicker', text: 'CONSOLE' }),
            el('span', { class: 'pf-small', text: 'reads the project store · starts no process' }),
          ),
          terminalOutput,
          el('div', { class: 'pf-terminal-prompt' }, el('span', { text: '›' }), terminalInput),
        ),
      ),
    ),
  );
}

function previewView(project) {
  const files = filesWithContent(project.id);
  const preview = buildPreview(files);
  const frame = el('iframe', {
    class: `pf-frame ${state.device}`.trim(),
    title: 'Project preview',
    sandbox: 'allow-scripts allow-forms',
  });
  if (preview.ok) frame.setAttribute('srcdoc', preview.html);

  return el('div', { class: 'pf-stack' },
    panel({
      kicker: 'PREVIEW',
      title: preview.ok ? 'Stored files rendered in a sandboxed frame' : 'Preview unavailable — and not faked',
      note: 'This is not a build and not a running server. Scripts run in an opaque origin; nothing is installed or executed outside the iframe.',
      actions: [
        button('Desktop', { variant: state.device === 'desktop' ? '' : 'ghost', onClick: () => { state.device = 'desktop'; render(); } }),
        button('Mobile', { variant: state.device === 'mobile' ? '' : 'ghost', onClick: () => { state.device = 'mobile'; render(); } }),
        button('Refresh', { variant: 'ghost', onClick: () => render() }),
      ],
    },
      preview.ok
        ? el('div', { class: 'pf-frame-wrap' },
          frame,
          el('p', { class: 'pf-small', text: `Inlined from stored files: ${preview.inlined.join(', ') || 'index.html only'}.` }),
        )
        : el('div', { class: 'pf-unavailable' },
          el('strong', { text: 'Why there is no preview' }),
          el('p', { text: preview.reason }),
          el('div', { class: 'pf-boundary' },
            el('b', { text: 'What would make this real' }),
            el('p', { text: 'An isolated execution environment that installs dependencies, runs the project\'s own build, applies resource limits and returns a verified URL. That does not exist in this build, so React projects are listed rather than previewed.' }),
          ),
          el('div', { class: 'pf-table compact' },
            el('div', { class: 'pf-row head' }, el('span', { text: 'FILE' }), el('span', { text: 'VERSION' }), el('span', { text: 'LANGUAGE' })),
            ...sortFilePaths(files.map((file) => file.path)).map((path) => el('div', { class: 'pf-row' },
              el('code', { text: path }),
              el('span', { text: `v${files.find((file) => file.path === path)?.version ?? 1}` }),
              el('span', { text: languageOf(path) }),
            )),
          ),
        ),
    ),
  );
}

function historyView(project) {
  const rows = sortFilePaths(fileRows(project.id).map((file) => file.path));
  if (!state.historyPath || !rows.includes(state.historyPath)) state.historyPath = rows[0] || null;
  const file = state.historyPath ? loadFile(project.id, state.historyPath) : null;
  const versions = [...(file?.versions || [])].reverse();

  return el('div', { class: 'pf-stack' },
    panel({
      kicker: 'VERSION HISTORY',
      title: state.historyPath || 'Select a file',
      note: 'Each save, template re-render and revert appends a version with its own receipt. Reverting writes a new version; it never rewrites history.',
      actions: [
        el('select', {
          class: 'pf-select pf-history-select',
          'aria-label': 'File to inspect',
          onchange: (event) => { state.historyPath = event.target.value; render(); },
        },
        ...rows.map((path) => el('option', {
          value: path,
          text: path,
          selected: path === state.historyPath,
        })),
        ),
      ],
    },
      versions.length ? el('div', { class: 'pf-table' },
        el('div', { class: 'pf-row head history' },
          el('span', { text: 'VERSION' }), el('span', { text: 'MODE' }),
          el('span', { text: 'CREATED' }), el('span', { text: 'RECEIPT' }), el('span', { text: 'HASH' }), el('span', { text: '' }),
        ),
        ...versions.map((version) => {
          const receipt = receiptFor(version);
          const isCurrent = version.version === file.versions[file.versions.length - 1].version;
          return el('div', { class: `pf-row history ${isCurrent ? 'selected' : ''}`.trim() },
            el('strong', { text: `v${version.version}` }),
            el('span', {}, chip(receipt?.generationMode || 'version', isCurrent ? 'mint' : '')),
            el('span', { text: formatDate(receipt?.createdAt || version.createdAt) }),
            el('code', { text: String(version.receiptId || '—').slice(0, 22) }),
            el('code', { text: `${String(receipt?.contentHash || '').slice(0, 10)}…` }),
            isCurrent
              ? el('span', { class: 'pf-small', text: 'current' })
              : button('Restore', {
                variant: 'ghost',
                onClick: async () => {
                  state.busy = true;
                  render();
                  try {
                    const result = await workspace.revertFile({ projectId: project.id, path: state.historyPath, toVersion: version.version });
                    state.busy = false;
                    state.draft = null;
                    state.message = { tone: '', title: `Restored v${version.version}`, body: `Written as v${result.version}; the earlier versions remain.` };
                    render();
                  } catch (error) {
                    state.busy = false;
                    state.message = { tone: 'warn', title: 'Restore failed', body: `${error.code || 'error'}: ${error.message}` };
                    render();
                  }
                },
              }),
          );
        }),
      ) : el('p', { class: 'pf-small', text: 'No versions for this path.' }),
    ),
  );
}

function exportView(project) {
  const doExport = async () => {
    state.busy = true;
    render();
    try {
      const result = await workspace.exportProject(project.id);
      state.busy = false;
      state.exported = result;
      const filename = `${project.name.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}-projectforge.json`;
      const payload = JSON.stringify(result, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = el('a', { href: url, download: filename });
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      state.message = { tone: '', title: 'Export written', body: `Downloaded ${filename} with ${result.fileCount ?? result.files?.length ?? 0} files; audit record appended.` };
      render();
    } catch (error) {
      state.busy = false;
      state.message = { tone: 'warn', title: 'Export failed', body: `${error.code || 'error'}: ${error.message}` };
      render();
    }
  };

  return el('div', { class: 'pf-stack' },
    panel({
      kicker: 'EXPORT',
      title: 'Portable project JSON',
      note: 'Export records what is stored: paths, versions and contents. Secret-shaped paths are refused when written, so they cannot appear here.',
      actions: [button('Export project', { onClick: doExport, disabled: state.busy })],
    },
      state.exported
        ? el('div', { class: 'pf-stack tight' },
          el('div', { class: 'pf-kv' },
            el('span', { text: 'EXPORT HASH' }), el('code', { text: state.exported.exportHash || '—' }),
            el('span', { text: 'FILES' }), el('strong', { text: String(state.exported.fileCount ?? state.exported.files?.length ?? 0) }),
            el('span', { text: 'FORMAT' }), el('code', { text: state.exported.format || 'project' }),
          ),
          el('div', { class: 'pf-table compact' },
            el('div', { class: 'pf-row head' }, el('span', { text: 'PATH' }), el('span', { text: 'VERSION' }), el('span', { text: 'BYTES' })),
            ...(state.exported.files || []).map((file) => el('div', { class: 'pf-row' },
              el('code', { text: file.path }),
              el('span', { text: `v${file.version}` }),
              el('span', { text: String(file.content?.length ?? 0) }),
            )),
          ),
          el('pre', { class: 'pf-json', text: JSON.stringify(state.exported, null, 2).slice(0, 2500) }),
        )
        : el('p', { class: 'pf-small', text: 'Nothing exported in this session yet. Exporting appends a projectforge.export audit decision.' }),
    ),
  );
}

function settingsView(project) {
  const snap = snapshot();
  const models = workspace.models();
  const verify = async () => {
    state.busy = true;
    render();
    try {
      state.auditResult = await workspace.verifyAudit();
    } catch (error) {
      state.auditResult = { ok: false, issues: [error.message] };
    }
    state.busy = false;
    render();
  };

  return el('div', { class: 'pf-stack' },
    panel({ kicker: 'PROJECT', title: 'Settings', note: 'Read-only identity from the stored project record.' },
      el('div', { class: 'pf-kv' },
        el('span', { text: 'NAME' }), el('strong', { text: project.name }),
        el('span', { text: 'PROJECT ID' }), el('code', { text: project.id }),
        el('span', { text: 'TEMPLATE' }), el('code', { text: project.template }),
        el('span', { text: 'STATUS' }), el('span', {}, chip(project.status, 'mint')),
        el('span', { text: 'GENERATION ID' }), el('code', { text: project.generationId || '—' }),
        el('span', { text: 'CREATED' }), el('span', { text: formatDate(project.createdAt) }),
      ),
      el('p', { class: 'pf-small', text: 'The project API does not expose delete, rename or template change; the console does not invent them.' }),
    ),
    el('div', { class: 'pf-grid two' },
      panel({ kicker: 'OWNER', title: 'Local access', note: 'There is no sign-in in this build.' },
        el('div', { class: 'pf-kv' },
          el('span', { text: 'ROLE' }), el('code', { text: snap.owner.role }),
          el('span', { text: 'ACTOR' }), el('span', { text: snap.owner.actor.name }),
          el('span', { text: 'AUTHENTICATED' }), el('span', {}, chip('no · local owner', 'amber')),
          el('span', { text: 'STORAGE' }), el('code', { text: PROJECTFORGE_STORAGE_KEY }),
          el('span', { text: 'AUDIT ERRORS' }), el('span', { text: snap.auditError || 'none' }),
          el('span', { text: 'STORE ERRORS' }), el('span', { text: snap.storageError || 'none' }),
        ),
      ),
      panel({
        kicker: 'AUDIT',
        title: 'Append-only log',
        note: 'Verify checks the audit chain; it does not rewrite it.',
        actions: [button('Verify chain', { variant: 'ghost', onClick: verify, disabled: state.busy })],
      },
        el('div', { class: 'pf-kv' },
          el('span', { text: 'RECORDS' }), el('strong', { text: String(snap.auditCount) }),
          el('span', { text: 'EVENTS' }), el('span', { text: String(snap.eventCount) }),
          el('span', { text: 'GENERATIONS' }), el('span', { text: String(snap.generationCount) }),
        ),
        state.auditResult
          ? el('div', { class: 'pf-verdict' },
            el('strong', { class: state.auditResult.ok ? 'ok' : 'bad', text: state.auditResult.ok ? 'CHAIN VERIFIED' : 'CHAIN FAILED' }),
            el('span', { text: (state.auditResult.issues || []).join(' ') || 'No issues reported.' }),
          )
          : el('p', { class: 'pf-small', text: 'Not verified in this session.' }),
      ),
    ),
    panel({ kicker: 'MODEL REGISTRY', title: 'Honest availability', note: 'The router reports what is actually configured. Unavailable entries are not silently replaced.' },
      el('div', { class: 'pf-table' },
        el('div', { class: 'pf-row head' }, el('span', { text: 'MODEL' }), el('span', { text: 'KIND' }), el('span', { text: 'STATUS' }), el('span', { text: 'TASKS' })),
        ...models.map((model) => el('div', { class: 'pf-row' },
          el('strong', { text: model.name }),
          el('code', { text: model.kind }),
          el('span', {}, chip(model.status, model.status === 'available' ? 'mint' : 'amber')),
          el('span', { class: 'pf-small', text: (model.tasks || []).join(', ') }),
        )),
      ),
      el('div', { class: 'pf-boundary' },
        el('b', { text: 'Boundaries' }),
        el('p', { text: 'TGG Flow stays frozen and is not imported here. There is no isolated execution, deployment, sharing, integration or billing in this build; those phases need their own infrastructure and evidence.' }),
      ),
    ),
  );
}

// Open the first stored project instead of showing an empty workspace that lies
// about the store having nothing in it.
state.projectId = projects()[0]?.id ?? null;
render();
