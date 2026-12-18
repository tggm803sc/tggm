/**
 * TGG Workbench — platform shell.
 *
 * A working local shell over the Workbench store: workspaces, a work-order
 * board with validated status moves, checkpoints with forward-only restore,
 * an activity history, export and the shared Engineering audit chain.
 *
 * Deliberate limits, shown in the page rather than hidden:
 * - work orders are planning records; nothing here executes code or provisions
 *   an environment
 * - there is no sign-in, no model call, no GitHub call and no remote sync
 * - a work order's ProjectForge reference is a recorded link, not proof that a
 *   project was generated
 */
import './workbench.css';
import {
  WorkbenchWorkspace,
  ADAPTER_APPROVAL_LABELS,
  ADAPTER_CATALOG,
  ADAPTER_STATUS_LABELS,
  AGENT_STATUSES,
  TASK_STATUS_LABELS,
  WORKBENCH_LIMITS,
  WORKBENCH_STORAGE_KEY,
  WORK_ORDER_PRIORITIES,
  WORK_ORDER_STATUS_LABELS,
  allowedAdapterStatuses,
  allowedStatuses,
  verifyCheckpoint,
  workOrderCount,
} from './index.js';
import {
  adapterConnectionLabel,
  adapterStateTone,
  adapterStatusLabel,
  adapterUsable,
  agentStatusLabel,
  checkpointDiff,
  filterActivities,
  formatWhen,
  groupWorkOrders,
  pinnedSkills,
  projectForgeLinkState,
  searchSkills,
  shortId,
  skillStatusLabel,
  skillVersions,
  sortAgents,
  sortSkills,
  sortWorkspaces,
  taskProgress,
  taskStatusLabel,
  workOrderProgress,
} from './workbench-model.js';

const workbench = new WorkbenchWorkspace({});
const root = document.getElementById('workbench-root');

const state = {
  view: 'command',
  workspaceId: null,
  busy: false,
  message: null,
  exported: null,
  restorePreview: null,
  digestResults: {},
  activityGroup: null,
  auditResult: null,
  confirmReset: false,
  blockDraft: null,
  taskCancel: null,
  skillVersion: null,
  adapterConfig: null,
  pin: {},
  search: { skills: '' },
  form: {
    workspace: { name: '', summary: '', mission: '', defaultBranch: 'main', projectForgeProjectId: '' },
    workOrder: { title: '', brief: '', priority: 'normal', projectForgeProjectId: '' },
    checkpoint: { label: '', note: '' },
    agent: {
      name: '',
      role: 'general',
      adapterId: 'not-connected',
      capabilities: '',
      allowedAdapterIds: '',
    },
    task: { title: '', brief: '', workOrderId: '', agentId: '' },
    skill: { name: '', description: '', instructions: '', capabilities: '', requiredPermissions: '' },
    adapter: { catalogId: '', credentialReference: '' },
  },
};

const VIEWS = [
  { id: 'command', glyph: '◈', label: 'Command Center', note: 'overview' },
  { id: 'spaces', glyph: '▤', label: 'Workspaces', note: 'project center' },
  { id: 'orders', glyph: '☰', label: 'Work orders', note: 'validated board' },
  { id: 'agents', glyph: '⌬', label: 'Agent Studio', note: 'agents and tasks' },
  { id: 'skills', glyph: '✦', label: 'Skills library', note: 'versions and pins' },
  { id: 'adapters', glyph: '⇄', label: 'Tool adapters', note: 'declared interfaces' },
  { id: 'activity', glyph: '≡', label: 'Activity', note: 'history' },
  { id: 'checkpoints', glyph: '◷', label: 'Checkpoints', note: 'capture and restore' },
  { id: 'settings', glyph: '⚙', label: 'Settings', note: 'storage and audit' },
];

/* ------------------------------------------------------------------------- */
/* DOM helpers                                                               */
/* ------------------------------------------------------------------------- */

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  const pendingValue = attrs && attrs.value;
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'value') node.value = value;
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key === 'dataset' && typeof value === 'object') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  const add = (child) => {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) child.forEach(add);
    else node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  };
  children.forEach(add);
  // A select ignores a value set before its options exist, so apply it after.
  if (tag === 'select' && pendingValue !== undefined) node.value = pendingValue;
  return node;
}

function button(label, { onClick, variant = 'solid', disabled = false, title = null, type = 'button' } = {}) {
  return el('button', {
    type,
    class: `wb-btn ${variant}`,
    onclick: onClick,
    disabled: disabled || state.busy,
    title,
  }, label);
}

function chip(text, tone = 'muted') {
  return el('span', { class: `wb-chip ${tone}`, text });
}

function panel({ kicker = null, title, note = null, actions = [] } = {}, ...children) {
  return el('section', { class: 'wb-panel' },
    el('div', { class: 'wb-panel-head' },
      el('div', { class: 'wb-panel-title' },
        kicker ? el('span', { class: 'wb-kicker', text: kicker }) : null,
        el('h2', { text: title }),
        note ? el('p', { text: note }) : null,
      ),
      actions.length ? el('div', { class: 'wb-panel-actions' }, ...actions) : null,
    ),
    ...children,
  );
}

function metric(label, value, note) {
  return el('div', { class: 'wb-metric' },
    el('span', { class: 'wb-kicker', text: label }),
    el('strong', { text: String(value) }),
    el('small', { text: note }),
  );
}

function emptyState(title, note, action = null) {
  return el('div', { class: 'wb-empty' },
    el('strong', { text: title }),
    el('p', { text: note }),
    action,
  );
}

function field(label, control, hint = null) {
  return el('label', { class: 'wb-field' },
    el('span', { class: 'wb-field-label', text: label }),
    control,
    hint ? el('small', { class: 'wb-field-hint', text: hint }) : null,
  );
}

function bind(section, key) {
  return (event) => { state.form[section][key] = event.target.value; };
}

function bar(percent) {
  return el('div', { class: 'wb-bar', role: 'progressbar', 'aria-valuenow': String(percent), 'aria-valuemin': '0', 'aria-valuemax': '100' },
    el('i', { style: { width: `${Math.max(0, Math.min(100, percent))}%` } }),
  );
}

function when(iso) {
  return el('time', { class: 'wb-when', datetime: String(iso || ''), text: formatWhen(iso, Date.now()) });
}

function readout(rows) {
  return el('div', { class: 'wb-kv' }, ...rows.flatMap(([label, value]) => [
    el('span', { class: 'wb-kv-label', text: label }),
    typeof value === 'string' || typeof value === 'number'
      ? el('span', { class: 'wb-kv-value', text: String(value) })
      : value,
  ]));
}

/* ------------------------------------------------------------------------- */
/* Store access                                                              */
/* ------------------------------------------------------------------------- */

function snapshot() {
  return workbench.snapshot();
}

function spaces() {
  return sortWorkspaces(workbench.store.listWorkspaces());
}

function space() {
  return state.workspaceId ? workbench.store.getWorkspace(state.workspaceId) : null;
}

function orders(spaceId = null) {
  return workbench.store.listWorkOrders(spaceId);
}

function spaceName(spaceId) {
  return workbench.store.getWorkspace(spaceId)?.name || 'Removed workspace';
}

function setWorkspace(spaceId, view = null) {
  state.workspaceId = spaceId;
  state.restorePreview = null;
  state.blockDraft = null;
  if (view) state.view = view;
  render();
}

async function run(action, successText = null) {
  if (state.busy) return null;
  state.busy = true;
  state.message = null;
  render();
  try {
    const result = await action();
    if (successText) state.message = { tone: 'ok', text: successText };
    return result;
  } catch (error) {
    state.message = { tone: 'bad', text: error.message };
    return null;
  } finally {
    state.busy = false;
    render();
  }
}

/** Keep the selection pointing at a workspace that still exists. */
function reconcileSelection() {
  const list = spaces();
  if (state.workspaceId && !list.some((item) => item.id === state.workspaceId)) {
    state.workspaceId = null;
  }
  if (!state.workspaceId && list.length) {
    state.workspaceId = (list.find((item) => item.status === 'active') || list[0]).id;
  }
}

function downloadJson(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: filename, rel: 'noopener' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function slugFileName(value) {
  return String(value || 'workspace')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'workspace';
}

/* ------------------------------------------------------------------------- */
/* Shared fragments                                                          */
/* ------------------------------------------------------------------------- */

function loadFailureBlock(error) {
  return panel({
    kicker: 'STORAGE',
    title: 'The stored Workbench document cannot be read',
    note: 'Nothing has been overwritten. Settings shows the raw text and the explicit reset.',
    actions: [button('Open settings', { variant: 'ghost', onClick: () => { state.view = 'settings'; render(); } })],
  },
    readout([
      ['CODE', error.code],
      ['MESSAGE', error.message],
    ]),
    el('p', { class: 'wb-small', text: 'Creating, moving and checkpointing are disabled until the document is readable or deliberately discarded.' }),
  );
}

function pendingBlock(spaceId, order) {
  if (state.blockDraft?.workOrderId !== order.id) return null;
  return el('div', { class: 'wb-inline-form' },
    el('input', {
      class: 'wb-input',
      value: state.blockDraft.reason,
      placeholder: 'What is blocking this?',
      maxlength: WORKBENCH_LIMITS.maxNote,
      oninput: (event) => { state.blockDraft.reason = event.target.value; },
    }),
    el('div', { class: 'wb-inline-actions' },
      button('Confirm block', {
        onClick: async () => {
          const reason = state.blockDraft.reason;
          const result = await run(
            () => workbench.moveWorkOrder({ workspaceId: spaceId, workOrderId: order.id, status: 'blocked', reason }),
            `Blocked “${order.title}”.`,
          );
          // A refused move keeps the draft so the reason is not retyped.
          if (result) {
            state.blockDraft = null;
            render();
          }
        },
      }),
      button('Cancel', { variant: 'ghost', onClick: () => { state.blockDraft = null; render(); } }),
    ),
  );
}

/**
 * A work order's ProjectForge reference, resolved against the real store.
 * The chip says what is known now; the select can only choose what exists.
 */
function projectForgeRow(spaceId, order, catalog) {
  const link = projectForgeLinkState(order, catalog);
  const project = link.project;
  const tone = link.state === 'verified' ? 'mint' : link.state === 'missing' ? 'amber' : 'muted';
  const label = {
    verified: 'PROJECTFORGE VERIFIED',
    missing: 'PROJECTFORGE MISSING',
    unavailable: 'PROJECTFORGE UNVERIFIED',
    unlinked: 'NO PROJECTFORGE LINK',
  }[link.state];
  return el('div', { class: 'wb-pf-row' },
    el('div', { class: 'wb-actions-row' },
      chip(label, tone),
      project ? el('a', { class: 'wb-link wb-small', href: './projectforge.html' }, `${project.name} ↗`) : null,
    ),
    project
      ? el('p', { class: 'wb-small', text: `${project.fileCount} files · ${project.receiptCount} receipts · latest validation ${project.lastValidationOk === null ? 'unknown' : project.lastValidationOk ? 'passed' : 'failed'}` })
      : null,
    catalog.available
      ? el('select', {
        class: 'wb-mini-select',
        value: order.projectForgeProjectId || '',
        onchange: (event) => {
          const value = event.target.value;
          run(
            () => workbench.linkWorkOrderToProjectForge({
              workspaceId: spaceId,
              workOrderId: order.id,
              projectForgeProjectId: value || null,
            }),
            value ? `Linked “${order.title}” to ProjectForge.` : `Cleared the ProjectForge link on “${order.title}”.`,
          );
        },
      },
        el('option', { value: '' }, 'No ProjectForge project'),
        ...catalog.projects.map((item) => el('option', { value: item.id }, `${item.name} · ${item.id}`)),
      )
      : el('p', { class: 'wb-small', text: 'ProjectForge storage is unreadable, so no reference can be verified or changed.' }),
  );
}

function orderCard(spaceId, order, projectForge) {
  const next = allowedStatuses(order.status);
  return el('article', { class: 'wb-card', dataset: { status: order.status } },
    el('div', { class: 'wb-card-head' },
      el('strong', { text: order.title }),
      chip(order.priority, order.priority === 'urgent' || order.priority === 'high' ? 'amber' : 'muted'),
    ),
    order.brief ? el('p', { class: 'wb-card-brief', text: order.brief }) : null,
    order.blockingReason ? el('p', { class: 'wb-card-blocked', text: `Blocked: ${order.blockingReason}` }) : null,
    projectForgeRow(spaceId, order, projectForge),
    el('div', { class: 'wb-card-foot' },
      el('span', { class: 'wb-small', text: order.ownerId }),
      when(order.updatedAt),
    ),
    el('div', { class: 'wb-card-move' },
      el('label', { class: 'wb-visually-hidden', for: `move-${order.id}` }, 'Move work order'),
      el('select', {
        id: `move-${order.id}`,
        class: 'wb-mini-select',
        value: order.status,
        onchange: (event) => {
          const target = event.target.value;
          if (target === order.status) return;
          if (target === 'blocked') {
            state.blockDraft = { workOrderId: order.id, reason: '' };
            render();
            return;
          }
          run(
            () => workbench.moveWorkOrder({ workspaceId: spaceId, workOrderId: order.id, status: target }),
            `Moved “${order.title}” to ${WORK_ORDER_STATUS_LABELS[target]}.`,
          );
        },
      },
        el('option', { value: order.status, selected: true }, `${WORK_ORDER_STATUS_LABELS[order.status]} (now)`),
        ...next.map((status) => el('option', { value: status }, `→ ${WORK_ORDER_STATUS_LABELS[status]}`)),
      ),
    ),
    pendingBlock(spaceId, order),
  );
}

function activityRow(activity) {
  return el('div', { class: 'wb-activity-row' },
    el('code', { class: 'wb-seq', text: `#${activity.sequence}` }),
    el('div', { class: 'wb-activity-copy' },
      el('div', { class: 'wb-activity-head' },
        chip(activity.kind, activity.kind.startsWith('checkpoint') ? 'mint' : activity.kind.startsWith('workorder') ? 'iris' : 'muted'),
        el('strong', { text: activity.summary }),
      ),
      el('span', { class: 'wb-small', text: `${spaceName(activity.workspaceId)} · ${activity.actor.name}` }),
    ),
    when(activity.createdAt),
  );
}

/* ------------------------------------------------------------------------- */
/* Views                                                                     */
/* ------------------------------------------------------------------------- */

function commandView(snap) {
  const allOrders = orders();
  const progress = workOrderProgress(allOrders);
  const allSpaces = spaces();
  const allSkills = workbench.store.listSkills();
  const allAdapters = workbench.store.listAdapters();
  const active = allSpaces.filter((item) => item.status === 'active');
  const attention = allOrders
    .filter((order) => order.status === 'blocked' || order.status === 'review')
    .sort((left, right) => (left.status === right.status ? 0 : left.status === 'blocked' ? -1 : 1));
  const recent = workbench.store.listActivities({ limit: 8 }).reverse();
  const checkpointCount = workbench.store.listCheckpoints().length;

  return el('div', { class: 'wb-stack' },
    el('header', { class: 'wb-page-head' },
      el('span', { class: 'wb-kicker', text: 'PROGRAM SLICE · WORKBENCH 03' }),
      el('h1', { text: 'Command Center' }),
      el('p', { text: 'The work that is planned, what is blocked, and what changed. Planning records only — this slice executes nothing.' }),
    ),
    el('div', { class: 'wb-metrics' },
      metric('WORKSPACES', active.length, `${allSpaces.length} total`),
      metric('OPEN WORK ORDERS', progress.open, `${progress.total} recorded`),
      metric('BLOCKED', progress.blocked, 'need a reason to stay here'),
      metric('IN REVIEW', progress.inReview, 'awaiting a decision'),
      metric('DONE', `${progress.percent}%`, `${progress.done} finished`),
      metric('CHECKPOINTS', checkpointCount, `${snap.activityCount} activity records`),
      metric('SKILLS', allSkills.length, `${allSkills.filter((skill) => skill.status === 'active').length} active`),
      metric('TOOL ADAPTERS', allAdapters.length, `${allAdapters.filter(adapterUsable).length} usable`),
    ),
    el('div', { class: 'wb-grid two' },
      panel({
        kicker: 'ATTENTION',
        title: 'Blocked and in review',
        note: 'Blocked work orders always carry the stated blocker.',
      },
        attention.length
          ? el('div', { class: 'wb-list' }, ...attention.slice(0, 6).map((order) => el('div', { class: 'wb-list-row' },
            el('div', { class: 'wb-list-copy' },
              el('strong', { text: order.title }),
              el('span', { class: 'wb-small', text: `${spaceName(order.workspaceId)}${order.blockingReason ? ` · ${order.blockingReason}` : ''}` }),
            ),
            chip(WORK_ORDER_STATUS_LABELS[order.status], order.status === 'blocked' ? 'red' : 'amber'),
            button('Open', { variant: 'ghost', onClick: () => setWorkspace(order.workspaceId, 'orders') }),
          )))
          : emptyState('Nothing blocked or awaiting review', 'Move a work order to review or blocked and it appears here.'),
      ),
      panel({
        kicker: 'HISTORY',
        title: 'Recent activity',
        note: 'Every accepted change appends one record.',
        actions: [button('All activity', { variant: 'ghost', onClick: () => { state.view = 'activity'; render(); } })],
      },
        recent.length
          ? el('div', { class: 'wb-timeline' }, ...recent.map(activityRow))
          : emptyState('No activity yet', 'Creating a workspace writes the first record.'),
      ),
    ),
    allSpaces.length === 0
      ? panel({ kicker: 'START', title: 'The store is empty', note: 'No demo data is seeded. Create the first workspace to begin.' },
        el('div', { class: 'wb-actions-row' },
          button('Create the first workspace', { onClick: () => { state.view = 'spaces'; render(); } }),
        ))
      : null,
    boundaryPanel(),
  );
}

function boundaryPanel() {
  return el('section', { class: 'wb-boundary' },
    el('div', {},
      el('b', { text: 'In this slice' }),
      el('ul', {},
        el('li', { text: 'Workspace records, work-order board with validated status moves, checkpoints with digest and forward-only restore, activity history, local persistence, JSON export and the shared Engineering audit chain.' }),
        el('li', { text: 'Agent Studio: agent identity records, task assignment, a task lifecycle, reviewer-only approval, cancellation with a reason, and the execution adapter boundary.' }),
        el('li', { text: 'Skills Library: versioned skill definitions with validation, reviewer activation, rollback as a new version, and pins that refuse a capability the agent does not declare.' }),
        el('li', { text: 'Tool adapter registry: declarations for ProjectForge, DevSpaces, GitHub, local execution and build services, each with a health probe that records what it actually found.' }),
      ),
    ),
    el('div', {},
      el('b', { text: 'Not in this slice' }),
      el('ul', {},
        el('li', { text: 'No execution, provisioning, isolated runtime, DevSpaces, model call, GitHub call or remote sync. Those are separate workstreams and need their own evidence.' }),
        el('li', { text: 'No tool adapter is connected: every adapter reports unavailable until its host bridge exists, and a passing probe would still not enable execution.' }),
        el('li', { text: 'A task status is a record you set. No runtime moves it and no agent acts without one.' }),
        el('li', { text: 'No sign-in: the local owner is an unauthenticated bootstrap identity for one browser profile.' }),
      ),
    ),
  );
}

function spacesView() {
  const list = spaces();
  const form = state.form.workspace;

  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      const result = await workbench.createWorkspace({
        name: form.name,
        summary: form.summary,
        mission: form.mission,
        defaultBranch: form.defaultBranch || 'main',
        projectForgeProjectId: form.projectForgeProjectId || null,
      });
      state.form.workspace = { name: '', summary: '', mission: '', defaultBranch: 'main', projectForgeProjectId: '' };
      setWorkspace(result.workspace.id, 'orders');
      return result;
    }, `Created workspace “${form.name}”.`);
  };

  return el('div', { class: 'wb-stack' },
    el('header', { class: 'wb-page-head' },
      el('span', { class: 'wb-kicker', text: 'PROJECT CENTER' }),
      el('h1', { text: 'Workspaces' }),
      el('p', { text: 'A workspace is a named body of work with its own branch, work orders, checkpoints and history.' }),
    ),
    panel({ kicker: 'NEW', title: 'Create a workspace', note: 'Name it for the outcome, not the tool.' },
      el('form', { class: 'wb-form', onsubmit: submit },
        el('div', { class: 'wb-form-grid' },
          field('NAME', el('input', {
            class: 'wb-input',
            value: form.name,
            placeholder: 'Harbour release',
            maxlength: WORKBENCH_LIMITS.maxName,
            oninput: bind('workspace', 'name'),
          })),
          field('DEFAULT BRANCH', el('input', {
            class: 'wb-input',
            value: form.defaultBranch,
            placeholder: 'main',
            maxlength: WORKBENCH_LIMITS.maxBranch,
            oninput: bind('workspace', 'defaultBranch'),
          }), 'Recorded as a plan. Nothing is cloned or checked out.'),
          field('PROJECTFORGE PROJECT ID (OPTIONAL)', el('input', {
            class: 'wb-input',
            value: form.projectForgeProjectId,
            placeholder: 'project-…',
            maxlength: WORKBENCH_LIMITS.maxProjectReference,
            oninput: bind('workspace', 'projectForgeProjectId'),
          }), 'A recorded reference; it does not prove a project exists.'),
        ),
        field('SUMMARY', el('input', {
          class: 'wb-input',
          value: form.summary,
          placeholder: 'One line a teammate can act on.',
          maxlength: WORKBENCH_LIMITS.maxSummary,
          oninput: bind('workspace', 'summary'),
        })),
        field('MISSION', el('textarea', {
          class: 'wb-textarea',
          rows: 3,
          placeholder: 'What is deliberately out of scope?',
          maxlength: WORKBENCH_LIMITS.maxMission,
          oninput: bind('workspace', 'mission'),
        })),
        el('div', { class: 'wb-actions-row' }, button('Create workspace', { type: 'submit' })),
      ),
    ),
    panel({
      kicker: 'STORED',
      title: 'Your workspaces',
      note: `${list.length} of ${WORKBENCH_LIMITS.maxWorkspaces} allowed in this local store.`,
    },
      list.length
        ? el('div', { class: 'wb-cards' }, ...list.map((item) => {
          const itemOrders = orders(item.id);
          const progress = workOrderProgress(itemOrders);
          const checkpointCount = workbench.store.listCheckpoints(item.id).length;
          return el('article', { class: 'wb-space-card', dataset: { status: item.status } },
            el('div', { class: 'wb-space-head' },
              el('strong', { text: item.name }),
              chip(item.status, item.status === 'active' ? 'mint' : 'muted'),
            ),
            item.summary ? el('p', { class: 'wb-small', text: item.summary }) : null,
            readout([
              ['BRANCH', item.defaultBranch],
              ['WORK ORDERS', `${progress.open} open · ${progress.done} done`],
              ['CHECKPOINTS', String(checkpointCount)],
              ['UPDATED', formatWhen(item.updatedAt)],
            ]),
            item.projectForgeProjectId
              ? el('a', { class: 'wb-link wb-small', href: './projectforge.html' }, `ProjectForge ${item.projectForgeProjectId} ↗`)
              : null,
            el('div', { class: 'wb-actions-row' },
              button('Open board', { onClick: () => setWorkspace(item.id, 'orders') }),
              button(item.status === 'archived' ? 'Unarchive' : 'Archive', {
                variant: 'ghost',
                onClick: () => run(
                  () => workbench.archiveWorkspace({ workspaceId: item.id, archived: item.status !== 'archived' }),
                  item.status === 'archived' ? `Unarchived “${item.name}”.` : `Archived “${item.name}”.`,
                ),
              }),
            ),
          );
        }))
        : emptyState('No workspaces stored', 'The form above writes the first one; nothing is pre-filled.'),
    ),
  );
}

function ordersView() {
  const current = space();
  if (!current) {
    return el('div', { class: 'wb-stack' },
      el('header', { class: 'wb-page-head' },
        el('span', { class: 'wb-kicker', text: 'WORK ORDERS' }),
        el('h1', { text: 'No workspace selected' }),
      ),
      emptyState('Nothing to plan yet', 'Create a workspace first, then add work orders to it.', button('Go to workspaces', { onClick: () => { state.view = 'spaces'; render(); } })),
    );
  }
  const list = orders(current.id);
  const progress = workOrderProgress(list);
  const columns = groupWorkOrders(list);
  const form = state.form.workOrder;
  const projectForge = workbench.readProjectForgeCatalog();
  const linkCounts = { verified: 0, missing: 0 };
  for (const order of list) {
    const link = projectForgeLinkState(order, projectForge).state;
    if (link === 'verified') linkCounts.verified += 1;
    if (link === 'missing') linkCounts.missing += 1;
  }
  const projectForgeField = projectForge.available && projectForge.projects.length
    ? field('PROJECTFORGE PROJECT (OPTIONAL)', el('select', {
        class: 'wb-select',
        value: form.projectForgeProjectId,
        onchange: bind('workOrder', 'projectForgeProjectId'),
      },
        el('option', { value: '' }, 'No ProjectForge project'),
        ...projectForge.projects.map((project) => el('option', { value: project.id }, `${project.name} · ${project.id}`)),
      ), `${projectForge.projects.length} project${projectForge.projects.length === 1 ? '' : 's'} readable now. A link, not an execution.`)
    : field('PROJECTFORGE PROJECT ID (OPTIONAL)', el('input', {
        class: 'wb-input',
        value: form.projectForgeProjectId,
        placeholder: 'project-…',
        maxlength: WORKBENCH_LIMITS.maxProjectReference,
        oninput: bind('workOrder', 'projectForgeProjectId'),
      }), projectForge.available
        ? 'ProjectForge holds no project yet, so a reference cannot be verified.'
        : 'ProjectForge storage is unreadable, so a reference cannot be verified.');

  const submit = (event) => {
    event.preventDefault();
    const title = form.title;
    run(async () => {
      const result = await workbench.createWorkOrder({
        workspaceId: current.id,
        title: form.title,
        brief: form.brief,
        priority: form.priority,
        projectForgeProjectId: form.projectForgeProjectId || null,
      });
      state.form.workOrder = { ...form, title: '', brief: '', projectForgeProjectId: '' };
      return result;
    }, `Added work order “${title}”.`);
  };

  return el('div', { class: 'wb-stack' },
    el('header', { class: 'wb-page-head' },
      el('span', { class: 'wb-kicker', text: 'PROJECT CENTER · WORK ORDERS' }),
      el('h1', { text: current.name }),
      el('p', { text: current.summary || 'No summary recorded for this workspace.' }),
      el('div', { class: 'wb-actions-row' },
        chip(current.defaultBranch, 'iris'),
        chip(current.status, current.status === 'active' ? 'mint' : 'muted'),
        button('Checkpoint now', { variant: 'ghost', onClick: () => { state.view = 'checkpoints'; render(); } }),
        button('Agent Studio', { variant: 'ghost', onClick: () => { state.view = 'agents'; render(); } }),
        button('Skills', { variant: 'ghost', onClick: () => { state.view = 'skills'; render(); } }),
      ),
    ),
    panel({ kicker: 'PROGRESS', title: `${progress.done} of ${progress.total - progress.cancelled} completed`, note: `${progress.blocked} blocked · ${progress.inReview} in review · ${progress.cancelled} cancelled` },
      bar(progress.percent),
      el('div', { class: 'wb-metrics tight' },
        metric('OPEN', progress.open, 'not done or cancelled'),
        metric('BLOCKED', progress.blocked, 'with a stated reason'),
        metric('DONE', progress.percent + '%', 'of counted work'),
      ),
    ),
    current.status === 'archived'
      ? panel({ kicker: 'ARCHIVED', title: 'This workspace is archived', note: 'New work orders are refused until it is unarchived.' },
        button('Unarchive workspace', { onClick: () => run(() => workbench.archiveWorkspace({ workspaceId: current.id, archived: false }), 'Workspace unarchived.') }))
      : panel({ kicker: 'NEW', title: 'Add a work order', note: 'One outcome per order; the brief says how you will know it is done.' },
        el('form', { class: 'wb-form', onsubmit: submit },
          el('div', { class: 'wb-form-grid' },
            field('TITLE', el('input', {
              class: 'wb-input',
              value: form.title,
              placeholder: 'Add intake form',
              maxlength: WORKBENCH_LIMITS.maxTitle,
              oninput: bind('workOrder', 'title'),
            })),
            field('PRIORITY', el('select', {
              class: 'wb-select',
              value: form.priority,
              onchange: bind('workOrder', 'priority'),
            }, ...WORK_ORDER_PRIORITIES.map((priority) => el('option', { value: priority }, priority)))),
            projectForgeField,
          ),
          field('BRIEF', el('textarea', {
            class: 'wb-textarea',
            rows: 2,
            placeholder: 'Acceptance: what must be true when this is done?',
            maxlength: WORKBENCH_LIMITS.maxBrief,
            oninput: bind('workOrder', 'brief'),
          })),
          el('div', { class: 'wb-actions-row' }, button('Add work order', { type: 'submit' })),
        )),
    panel({ kicker: 'BOARD', title: 'Work order board', note: 'Only the moves the store accepts are offered. Blocked always needs a reason.' },
      el('div', { class: 'wb-board' }, ...columns.map((column) => el('div', { class: 'wb-column', dataset: { status: column.status } },
        el('div', { class: 'wb-column-head' },
          el('strong', { text: column.label }),
          el('span', { class: 'wb-count', text: String(column.orders.length) }),
        ),
        column.orders.length
          ? column.orders.map((order) => orderCard(current.id, order, projectForge))
          : el('p', { class: 'wb-column-empty', text: 'Empty' }),
      ))),
    ),
    panel({ kicker: 'PROJECTFORGE', title: 'Linking is read from ProjectForge itself', note: projectForge.note },
      el('div', { class: 'wb-metrics tight' },
        metric('PROJECTS', projectForge.available ? projectForge.projects.length : '—', projectForge.available ? 'readable now' : 'store unreadable'),
        metric('LINKED', linkCounts.verified, 'resolve to a real project'),
        metric('MISSING', linkCounts.missing, 'referenced but absent'),
      ),
      el('p', { class: 'wb-small', text: 'Generation, selective rebuild and revert stay in the ProjectForge Console under its own audit. A link never becomes a build claim: nothing executes until a runtime runs the command and returns its own evidence.' }),
      el('a', { class: 'wb-link', href: './projectforge.html' }, 'Open ProjectForge ↗'),
    ),
  );
}

const TASK_TONES = Object.freeze({
  approved: 'mint',
  'awaiting-approval': 'amber',
  cancelled: 'muted',
});

function agentName(agents, agentId) {
  if (!agentId) return null;
  return agents.find((agent) => agent.id === agentId)?.name || 'Removed agent';
}

function pendingTaskCancel(task) {
  if (state.taskCancel?.taskId !== task.id) return null;
  return el('div', { class: 'wb-inline-form' },
    el('input', {
      class: 'wb-input',
      value: state.taskCancel.reason,
      placeholder: 'Why is this task being cancelled?',
      maxlength: WORKBENCH_LIMITS.maxCancelReason,
      oninput: (event) => { state.taskCancel.reason = event.target.value; },
    }),
    el('div', { class: 'wb-inline-actions' },
      button('Confirm cancel', {
        onClick: async () => {
          const reason = state.taskCancel.reason;
          const result = await run(
            () => workbench.cancelTask({ taskId: task.id, reason }),
            `Cancelled “${task.title}”.`,
          );
          // A refused cancellation keeps the typed reason.
          if (result) {
            state.taskCancel = null;
            render();
          }
        },
      }),
      button('Keep task', { variant: 'ghost', onClick: () => { state.taskCancel = null; render(); } }),
    ),
  );
}

function taskCard(task, agents, workOrderList) {
  const assignable = agents.filter((agent) => agent.status === 'available' || agent.id === task.agentId);
  const order = task.workOrderId ? workOrderList.find((item) => item.id === task.workOrderId) : null;
  const canAssign = task.status === 'queued' || task.status === 'assigned';
  const tone = TASK_TONES[task.status] || 'iris';
  const approval = task.approval?.decidedAt
    ? `Approved ${formatWhen(task.approval.decidedAt)} by ${task.approval.decidedBy || 'unknown'}`
    : task.approval?.requestedAt
      ? `Approval requested ${formatWhen(task.approval.requestedAt)}`
      : null;

  return el('article', { class: 'wb-card wb-task', dataset: { status: task.status } },
    el('div', { class: 'wb-card-head' },
      el('strong', { text: task.title }),
      chip(taskStatusLabel(task.status), tone),
    ),
    task.brief ? el('p', { class: 'wb-card-brief', text: task.brief }) : null,
    task.cancelReason ? el('p', { class: 'wb-card-blocked', text: `Cancelled: ${task.cancelReason}` }) : null,
    readout([
      ['AGENT', agentName(agents, task.agentId) || 'unassigned'],
      ['WORK ORDER', order ? order.title : task.workOrderId ? 'removed work order' : 'none linked'],
      ['APPROVAL', approval || 'not requested'],
    ]),
    el('div', { class: 'wb-actions-row' },
      canAssign && assignable.length
        ? el('label', { class: 'wb-visually-hidden', for: `assign-${task.id}` }, 'Assign agent')
        : null,
      canAssign && assignable.length
        ? el('select', {
          id: `assign-${task.id}`,
          class: 'wb-mini-select',
          value: task.agentId || '',
          onchange: (event) => {
            const agentId = event.target.value;
            if (!agentId || agentId === task.agentId) return;
            run(() => workbench.assignTask({ workspaceId: task.workspaceId, taskId: task.id, agentId }), `Assigned “${task.title}”.`);
          },
        },
          el('option', { value: '' }, task.agentId ? 'Reassign agent…' : 'Assign agent…'),
          ...assignable.map((agent) => el('option', { value: agent.id }, agent.name)),
        )
        : null,
      canAssign && !assignable.length
        ? el('span', { class: 'wb-small', text: 'Register an available agent to assign this task.' })
        : null,
      task.status === 'assigned'
        ? button('Begin work', {
          onClick: () => run(
            () => workbench.moveTask({ workspaceId: task.workspaceId, taskId: task.id, status: 'in-progress' }),
            `“${task.title}” is recorded as in progress.`,
          ),
        })
        : null,
      task.status === 'in-progress'
        ? button('Request approval', {
          onClick: () => run(
            () => workbench.moveTask({ workspaceId: task.workspaceId, taskId: task.id, status: 'awaiting-approval' }),
            `“${task.title}” is waiting for approval.`,
          ),
        })
        : null,
      task.status === 'awaiting-approval'
        ? button('Approve', {
          onClick: () => run(() => workbench.approveTask({ taskId: task.id }), `Approved “${task.title}”.`),
        })
        : null,
      task.status === 'awaiting-approval'
        ? button('Send back', {
          variant: 'ghost',
          onClick: () => run(
            () => workbench.moveTask({ workspaceId: task.workspaceId, taskId: task.id, status: 'in-progress' }),
            `Sent “${task.title}” back to in progress.`,
          ),
        })
        : null,
      task.status !== 'approved' && task.status !== 'cancelled'
        ? button('Cancel…', {
          variant: 'ghost',
          onClick: () => { state.taskCancel = { taskId: task.id, reason: '' }; render(); },
        })
        : null,
    ),
    pendingTaskCancel(task),
  );
}

function agentsView() {
  const current = space();
  if (!current) {
    return el('div', { class: 'wb-stack' },
      el('header', { class: 'wb-page-head' },
        el('span', { class: 'wb-kicker', text: 'AGENT STUDIO' }),
        el('h1', { text: 'No workspace selected' }),
      ),
      emptyState('Nothing to staff yet', 'Create a workspace first, then register an agent and give it a task.', button('Go to workspaces', { onClick: () => { state.view = 'spaces'; render(); } })),
    );
  }
  const snap = snapshot();
  const agents = sortAgents(workbench.store.listAgents(current.id));
  const tasks = workbench.store.listTasks(current.id).slice().reverse();
  const progress = taskProgress(tasks);
  const workOrderList = orders(current.id);
  const skillList = workbench.store.listSkills(current.id);
  const agentForm = state.form.agent;
  const taskForm = state.form.task;

  const submitAgent = (event) => {
    event.preventDefault();
    const name = agentForm.name;
    run(async () => {
      const result = await workbench.registerAgent({
        workspaceId: current.id,
        name: agentForm.name,
        role: agentForm.role,
        adapterId: agentForm.adapterId,
        capabilities: agentForm.capabilities.split(',').map((item) => item.trim()).filter(Boolean),
        allowedAdapterIds: agentForm.allowedAdapterIds.split(',').map((item) => item.trim()).filter(Boolean),
      });
      state.form.agent = { ...state.form.agent, name: '', capabilities: '', allowedAdapterIds: '' };
      return result;
    }, `Registered agent “${name}”.`);
  };

  const submitTask = (event) => {
    event.preventDefault();
    const title = taskForm.title;
    run(async () => {
      const result = await workbench.createTask({
        workspaceId: current.id,
        title: taskForm.title,
        brief: taskForm.brief,
        workOrderId: taskForm.workOrderId || null,
        agentId: taskForm.agentId || null,
      });
      state.form.task = { ...state.form.task, title: '', brief: '', workOrderId: '', agentId: '' };
      return result;
    }, `Added task “${title}”.`);
  };

  return el('div', { class: 'wb-stack' },
    el('header', { class: 'wb-page-head' },
      el('span', { class: 'wb-kicker', text: 'AGENT STUDIO · AGENTS AND TASKS' }),
      el('h1', { text: current.name }),
      el('p', { text: 'Agents are governed identities; tasks are their assignments. Both are records: no runtime is connected, so no task has run.' }),
    ),
    el('div', { class: 'wb-metrics' },
      metric('AGENTS', agents.length, `${agents.filter((agent) => agent.status === 'available').length} available`),
      metric('TASKS', progress.total, `${progress.open} open`),
      metric('AWAITING APPROVAL', progress.awaitingApproval, 'needs a reviewer'),
      metric('APPROVED', progress.approved, 'signed off'),
      metric('EXECUTION', 'none', 'no adapter connected'),
    ),
    panel({
      kicker: 'EXECUTION BOUNDARY',
      title: 'Execution is unavailable in this slice',
      note: 'An agent is a governed record, not a running worker. Assigning or moving a task records intent; nothing starts.',
    },
      readout([
        ['AVAILABLE', chip('no', 'red')],
        ['REASON', snap.execution.reason],
      ]),
      el('div', { class: 'wb-actions-row' }, ...snap.execution.adapters.map((adapter) => chip(
        `${adapter.label} · ${adapter.connected ? 'connected' : 'not connected'}`,
        adapter.connected ? 'mint' : 'muted',
      ))),
      el('p', { class: 'wb-small', text: 'The adapter interface is defined in src/workbench/execution.js and every execution request is refused before it reaches a record. No button pretends a task ran.' }),
    ),
    el('div', { class: 'wb-grid two' },
      panel({ kicker: 'REGISTRY', title: 'Register an agent', note: 'A name, a role and the capabilities you expect it to use.' },
        el('form', { class: 'wb-form', onsubmit: submitAgent },
          el('div', { class: 'wb-form-grid' },
            field('NAME', el('input', {
              class: 'wb-input',
              value: agentForm.name,
              placeholder: 'Harbour reviewer',
              maxlength: WORKBENCH_LIMITS.maxName,
              oninput: bind('agent', 'name'),
            })),
            field('ROLE', el('input', {
              class: 'wb-input',
              value: agentForm.role,
              placeholder: 'review',
              maxlength: WORKBENCH_LIMITS.maxAgentRole,
              oninput: bind('agent', 'role'),
            }), 'A label, not a permission role.'),
            field('ADAPTER', el('select', {
              class: 'wb-select',
              value: agentForm.adapterId,
              onchange: bind('agent', 'adapterId'),
            }, ...snap.execution.adapters.map((adapter) => el('option', { value: adapter.id }, `${adapter.label}${adapter.connected ? '' : ' (not connected)'}`))), 'Declared only; nothing connects.'),
          ),
          field('CAPABILITIES (COMMA SEPARATED)', el('input', {
            class: 'wb-input',
            value: agentForm.capabilities,
            placeholder: 'read-brief, draft-notes',
            maxlength: 400,
            oninput: bind('agent', 'capabilities'),
          }), 'A capability is a declaration; a skill can only be pinned if it is already here.'),
          field('TOOL ADAPTER ALLOW-LIST (COMMA SEPARATED)', el('input', {
            class: 'wb-input',
            value: agentForm.allowedAdapterIds,
            placeholder: 'projectforge, github',
            maxlength: 400,
            oninput: bind('agent', 'allowedAdapterIds'),
          }), 'Empty means this agent may use no tool adapter.'),
          el('div', { class: 'wb-actions-row' }, button('Register agent', { type: 'submit' })),
        ),
      ),
      panel({ kicker: 'TASKS', title: 'Create a task', note: 'Link it to a work order so the plan and the assignment stay connected.' },
        el('form', { class: 'wb-form', onsubmit: submitTask },
          el('div', { class: 'wb-form-grid' },
            field('TITLE', el('input', {
              class: 'wb-input',
              value: taskForm.title,
              placeholder: 'Draft the release notes',
              maxlength: WORKBENCH_LIMITS.maxTitle,
              oninput: bind('task', 'title'),
            })),
            field('WORK ORDER (OPTIONAL)', el('select', {
              class: 'wb-select',
              value: taskForm.workOrderId,
              onchange: bind('task', 'workOrderId'),
            },
              el('option', { value: '' }, 'No work order'),
              ...workOrderList.map((order) => el('option', { value: order.id }, `${order.title} · ${WORK_ORDER_STATUS_LABELS[order.status]}`)),
            )),
            field('AGENT (OPTIONAL)', el('select', {
              class: 'wb-select',
              value: taskForm.agentId,
              onchange: bind('task', 'agentId'),
            },
              el('option', { value: '' }, 'Leave unassigned'),
              ...agents.filter((agent) => agent.status === 'available').map((agent) => el('option', { value: agent.id }, agent.name)),
            ), 'Only available agents are offered.'),
          ),
          field('BRIEF', el('textarea', {
            class: 'wb-textarea',
            rows: 2,
            placeholder: 'What should be true when this task is done?',
            maxlength: WORKBENCH_LIMITS.maxBrief,
            oninput: bind('task', 'brief'),
          })),
          el('div', { class: 'wb-actions-row' }, button('Add task', { type: 'submit' })),
        ),
      ),
    ),
    panel({
      kicker: 'REGISTRY',
      title: `${agents.length} of ${WORKBENCH_LIMITS.maxAgentsPerWorkspace} registered`,
      note: 'Pausing or retiring an agent stops it being offered new work; tasks already assigned keep their record.',
    },
      agents.length
        ? el('div', { class: 'wb-cards' }, ...agents.map((agent) => {
          const assigned = tasks.filter((task) => task.agentId === agent.id).length;
          return el('article', { class: 'wb-agent-card', dataset: { status: agent.status } },
            el('div', { class: 'wb-space-head' },
              el('strong', { text: agent.name }),
              chip(agent.role, 'iris'),
              chip(agentStatusLabel(agent.status), agent.status === 'available' ? 'mint' : 'muted'),
            ),
            readout([
              ['EXECUTION ADAPTER', agent.adapterId],
              ['CAPABILITIES', agent.capabilities.length ? agent.capabilities.join(', ') : 'none recorded'],
              ['PINNED SKILLS', agent.skills.length
                ? pinnedSkills(agent, skillList).map((pin) => `${pin.name} v${pin.version}`).join(', ')
                : 'none pinned'],
              ['TOOL ADAPTERS', agent.allowedAdapterIds.length ? agent.allowedAdapterIds.join(', ') : 'none allowed'],
              ['TASKS', String(assigned)],
            ]),
            el('p', { class: 'wb-small', text: 'Declared adapter, never connected. This agent has no workspace, process or file access.' }),
            el('div', { class: 'wb-actions-row' },
              ...AGENT_STATUSES.filter((status) => status !== agent.status).map((status) => button(`Set ${agentStatusLabel(status).toLowerCase()}`, {
                variant: 'ghost',
                onClick: () => run(
                  () => workbench.setAgentStatus({ workspaceId: current.id, agentId: agent.id, status }),
                  `“${agent.name}” is now ${agentStatusLabel(status).toLowerCase()}.`,
                ),
              })),
            ),
          );
        }))
        : emptyState('No agents registered', 'Register one above. An agent is an identity record, not a running worker.'),
    ),
    panel({
      kicker: 'BOARD',
      title: 'Tasks',
      note: `${progress.awaitingApproval} awaiting approval · ${progress.approved} approved · ${progress.cancelled} cancelled. Statuses are recorded by you; no runtime moves them.`,
    },
      tasks.length
        ? el('div', { class: 'wb-cards' }, ...tasks.map((task) => taskCard(task, agents, workOrderList)))
        : emptyState('No tasks yet', 'Add one above, then assign it to an available agent.'),
    ),
    boundaryPanel(),
  );
}

/* ------------------------------------------------------------------------- */
/* Skills library and tool adapters                                          */
/* ------------------------------------------------------------------------- */

function splitList(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Buttons name the action; the chip beside them names the state. */
const ADAPTER_ACTION_LABELS = Object.freeze({
  enabled: 'Enable',
  disabled: 'Disable',
  retired: 'Retire',
});

const SKILL_STATUS_TONES = Object.freeze({
  active: 'mint',
  validated: 'iris',
  draft: 'amber',
  deprecated: 'muted',
  archived: 'muted',
});

function noWorkspaceSelected(kicker, title, note) {
  return el('div', { class: 'wb-stack' },
    el('header', { class: 'wb-page-head' },
      el('span', { class: 'wb-kicker', text: kicker }),
      el('h1', { text: 'No workspace selected' }),
    ),
    emptyState(title, note, button('Go to workspaces', { onClick: () => { state.view = 'spaces'; render(); } })),
  );
}

/**
 * Re-render on each keystroke and put the caret back in the rebuilt input, so
 * typing stays in one place while the list filters live.
 */
function setSkillSearch(value) {
  state.search.skills = value;
  render();
  const input = document.getElementById('skill-search');
  if (input) {
    input.focus();
    input.setSelectionRange(value.length, value.length);
  }
}

function skillVersionEditor(skill) {
  const draft = state.skillVersion;
  if (!draft || draft.skillId !== skill.id) return null;
  const change = (field) => (event) => { draft[field] = event.target.value; };
  return el('div', { class: 'wb-inline-form' },
    field('INSTRUCTIONS', el('textarea', {
      class: 'wb-textarea',
      rows: 3,
      value: draft.instructions,
      maxlength: WORKBENCH_LIMITS.maxInstructions,
      oninput: change('instructions'),
    })),
    el('div', { class: 'wb-form-grid' },
      field('CAPABILITIES', el('input', { class: 'wb-input', value: draft.capabilities, oninput: change('capabilities') })),
      field('REQUIRED PERMISSIONS', el('input', { class: 'wb-input', value: draft.requiredPermissions, oninput: change('requiredPermissions') })),
      field('INPUTS', el('input', { class: 'wb-input', value: draft.inputs, oninput: change('inputs') })),
      field('OUTPUTS', el('input', { class: 'wb-input', value: draft.outputs, oninput: change('outputs') })),
    ),
    el('div', { class: 'wb-inline-actions' },
      button('Record as new version', {
        onClick: async () => {
          const result = await run(
            () => workbench.versionSkill({
              workspaceId: skill.workspaceId,
              skillId: skill.id,
              instructions: draft.instructions,
              capabilities: splitList(draft.capabilities),
              requiredPermissions: splitList(draft.requiredPermissions),
              inputs: splitList(draft.inputs),
              outputs: splitList(draft.outputs),
            }),
            `Recorded a new version of “${skill.name}”.`,
          );
          if (result) {
            state.skillVersion = null;
            render();
          }
        },
      }),
      button('Cancel', { variant: 'ghost', onClick: () => { state.skillVersion = null; render(); } }),
    ),
  );
}

function skillPinControls(skill, agents) {
  const draft = state.pin[skill.id] || { agentId: '', version: String(skill.currentVersion) };
  return el('div', { class: 'wb-inline-form' },
    el('div', { class: 'wb-inline-actions' },
      el('label', { class: 'wb-visually-hidden', for: `pin-agent-${skill.id}` }, 'Pin to agent'),
      el('select', {
        id: `pin-agent-${skill.id}`,
        class: 'wb-mini-select',
        value: draft.agentId,
        onchange: (event) => { state.pin[skill.id] = { ...draft, agentId: event.target.value }; render(); },
      },
        el('option', { value: '' }, 'Pin to agent…'),
        ...agents.map((agent) => el('option', { value: agent.id }, `${agent.name}${agent.status === 'retired' ? ' · retired' : ''}`)),
      ),
      el('select', {
        class: 'wb-mini-select',
        value: draft.version,
        onchange: (event) => { state.pin[skill.id] = { ...draft, version: event.target.value }; render(); },
      },
        ...skillVersions(skill).map((version) => el('option', { value: String(version.number) }, version.label)),
      ),
      button('Pin version', {
        variant: 'ghost',
        disabled: !draft.agentId,
        onClick: () => run(
          () => workbench.pinSkill({
            workspaceId: skill.workspaceId,
            agentId: draft.agentId,
            skillId: skill.id,
            version: Number(draft.version),
          }),
          `Pinned “${skill.name}” v${draft.version}.`,
        ),
      }),
    ),
    el('p', { class: 'wb-small', text: 'A pin is refused unless the agent already declares every capability in that version.' }),
  );
}

function skillCard(skill, agents) {
  const version = skill.versions.find((item) => item.number === skill.currentVersion);
  const earlier = skill.versions
    .filter((item) => item.number !== skill.currentVersion)
    .sort((left, right) => right.number - left.number);
  const actions = [];
  if (skill.status === 'draft') {
    actions.push(button('Validate', {
      onClick: () => run(
        () => workbench.validateSkill({ workspaceId: skill.workspaceId, skillId: skill.id }),
        `Validated “${skill.name}”.`,
      ),
    }));
  }
  if (skill.status === 'validated' || skill.status === 'deprecated') {
    actions.push(button('Activate', {
      onClick: () => run(
        () => workbench.setSkillStatus({ workspaceId: skill.workspaceId, skillId: skill.id, status: 'active' }),
        `Activated “${skill.name}”.`,
      ),
    }));
  }
  if (skill.status === 'active') {
    actions.push(button('Deprecate', {
      variant: 'ghost',
      onClick: () => run(
        () => workbench.setSkillStatus({ workspaceId: skill.workspaceId, skillId: skill.id, status: 'deprecated' }),
        `Deprecated “${skill.name}”.`,
      ),
    }));
  }
  if (skill.status !== 'archived') {
    actions.push(button('New version', {
      variant: 'ghost',
      onClick: () => {
        state.skillVersion = {
          skillId: skill.id,
          instructions: version.instructions,
          capabilities: version.capabilities.join(', '),
          requiredPermissions: version.requiredPermissions.join(', '),
          inputs: version.inputs.join(', '),
          outputs: version.outputs.join(', '),
        };
        render();
      },
    }));
    actions.push(button('Archive', {
      variant: 'ghost',
      onClick: () => run(
        () => workbench.setSkillStatus({ workspaceId: skill.workspaceId, skillId: skill.id, status: 'archived' }),
        `Archived “${skill.name}”.`,
      ),
    }));
  }

  return el('article', { class: 'wb-card wb-skill', dataset: { status: skill.status } },
    el('div', { class: 'wb-card-head' },
      el('strong', { text: skill.name }),
      chip(skillStatusLabel(skill.status), SKILL_STATUS_TONES[skill.status] || 'muted'),
      chip(`v${skill.currentVersion}`, 'iris'),
    ),
    skill.description ? el('p', { class: 'wb-card-brief', text: skill.description }) : null,
    el('p', { class: 'wb-small', text: version.instructions || 'No instructions recorded.' }),
    el('div', { class: 'wb-actions-row' }, ...version.capabilities.map((capability) => chip(capability, 'muted'))),
    readout([
      ['PERMISSIONS', version.requiredPermissions.length ? version.requiredPermissions.join(', ') : 'none declared'],
      ['INPUTS → OUTPUTS', `${version.inputs.length ? version.inputs.join(', ') : 'none'} → ${version.outputs.length ? version.outputs.join(', ') : 'none'}`],
      ['OWNER', skill.ownerId],
      ['VERSIONS', `${skill.versions.length} recorded`],
    ]),
    earlier.length
      ? el('div', { class: 'wb-actions-row' },
        el('span', { class: 'wb-small', text: 'History:' }),
        ...earlier.slice(0, 4).map((item) => button(`Rollback to v${item.number}`, {
          variant: 'ghost',
          onClick: () => run(
            () => workbench.rollbackSkill({ workspaceId: skill.workspaceId, skillId: skill.id, version: item.number }),
            `Restored v${item.number} of “${skill.name}” as a new version.`,
          ),
        })),
      )
      : null,
    el('div', { class: 'wb-actions-row' }, ...actions),
    skillVersionEditor(skill),
    skill.status === 'active' && agents.length ? skillPinControls(skill, agents) : null,
  );
}

function skillsView() {
  const current = space();
  if (!current) {
    return noWorkspaceSelected('SKILLS LIBRARY', 'Nothing to teach yet', 'Create a workspace first, then write the first skill.');
  }
  const library = sortSkills(workbench.store.listSkills(current.id));
  const query = state.search.skills;
  const skills = searchSkills(library, query);
  const agents = sortAgents(workbench.store.listAgents(current.id));
  const drafts = library.filter((skill) => skill.status === 'draft');
  const active = library.filter((skill) => skill.status === 'active');
  const pins = agents.reduce((total, agent) => total + agent.skills.length, 0);
  const form = state.form.skill;

  const submit = (event) => {
    event.preventDefault();
    const name = form.name;
    run(async () => {
      const result = await workbench.createSkill({
        workspaceId: current.id,
        name: form.name,
        description: form.description,
        instructions: form.instructions,
        capabilities: splitList(form.capabilities),
        requiredPermissions: splitList(form.requiredPermissions),
      });
      state.form.skill = { name: '', description: '', instructions: '', capabilities: '', requiredPermissions: '' };
      return result;
    }, `Added skill “${name}” as a draft.`);
  };

  return el('div', { class: 'wb-stack' },
    el('header', { class: 'wb-page-head' },
      el('span', { class: 'wb-kicker', text: 'SKILLS LIBRARY · VERSIONS AND PINS' }),
      el('h1', { text: current.name }),
      el('p', { text: 'A skill is a versioned definition an agent may be pinned to. Holding one is not evidence that anything ran.' }),
    ),
    el('div', { class: 'wb-metrics' },
      metric('SKILLS', library.length, `${drafts.length} draft`),
      metric('ACTIVE', active.length, 'pinnable'),
      metric('PINS', pins, `${agents.length} agents`),
      metric('EXECUTION', 'none', 'a definition runs nothing'),
    ),
    panel({
      kicker: 'CONTRACT',
      title: 'What a skill is here',
      note: 'Versioned text, declared capabilities and declared permissions. Nothing below grants them.',
    },
      el('ul', { class: 'wb-list-plain' },
        el('li', { text: 'Editing records a new version and returns the skill to draft; the earlier version is never rewritten.' }),
        el('li', { text: 'Validation checks the version as written; activation is a separate reviewer decision.' }),
        el('li', { text: 'A pin names an exact version and is refused if the agent does not already declare its capabilities.' }),
        el('li', { text: 'A skill never widens an agent’s permissions, and no skill executes anything in this build.' }),
      ),
    ),
    panel({ kicker: 'NEW', title: 'Write a skill', note: 'Comma separate capabilities and permissions. A permission that is not a real Engineering action fails validation.' },
      el('form', { class: 'wb-form', onsubmit: submit },
        el('div', { class: 'wb-form-grid' },
          field('NAME', el('input', {
            class: 'wb-input',
            value: form.name,
            placeholder: 'Release-note drafting',
            maxlength: WORKBENCH_LIMITS.maxName,
            oninput: bind('skill', 'name'),
          })),
          field('DESCRIPTION', el('input', {
            class: 'wb-input',
            value: form.description,
            placeholder: 'What it is for, in one line.',
            maxlength: WORKBENCH_LIMITS.maxSkillDescription,
            oninput: bind('skill', 'description'),
          })),
        ),
        field('INSTRUCTIONS', el('textarea', {
          class: 'wb-textarea',
          rows: 3,
          value: form.instructions,
          placeholder: 'How the work is done, precisely enough to review.',
          maxlength: WORKBENCH_LIMITS.maxInstructions,
          oninput: bind('skill', 'instructions'),
        })),
        el('div', { class: 'wb-form-grid' },
          field('CAPABILITIES', el('input', {
            class: 'wb-input',
            value: form.capabilities,
            placeholder: 'read-brief, draft-notes',
            oninput: bind('skill', 'capabilities'),
          })),
          field('REQUIRED PERMISSIONS', el('input', {
            class: 'wb-input',
            value: form.requiredPermissions,
            placeholder: 'workbench.read',
            oninput: bind('skill', 'requiredPermissions'),
          }), 'A declaration, not a grant.'),
        ),
        el('div', { class: 'wb-actions-row' }, button('Add skill', { type: 'submit' })),
      ),
    ),
    panel({
      kicker: 'LIBRARY',
      title: query
        ? `${skills.length} of ${library.length} shown`
        : `${library.length} of ${WORKBENCH_LIMITS.maxSkillsPerWorkspace} recorded`,
      note: 'Active skills first. History is append-only; rollback writes a new version.',
    },
      el('div', { class: 'wb-actions-row' },
        el('label', { class: 'wb-visually-hidden', for: 'skill-search' }, 'Search skills'),
        el('input', {
          id: 'skill-search',
          class: 'wb-input',
          type: 'search',
          value: query,
          placeholder: 'Search name, description or capability',
          maxlength: WORKBENCH_LIMITS.maxName,
          oninput: (event) => setSkillSearch(event.target.value),
        }),
      ),
      skills.length
        ? el('div', { class: 'wb-cards' }, ...skills.map((skill) => skillCard(skill, agents)))
        : query
          ? emptyState(
            `No skill matches “${query}”`,
            'Search covers the name, the description and the capabilities the current version declares.',
          )
          : emptyState('No skills recorded', 'Write one above; it starts as a draft at version 1.'),
    ),
    boundaryPanel(),
  );
}

function adapterConfigEditor(adapter) {
  const draft = state.adapterConfig;
  if (!draft || draft.adapterId !== adapter.id) return null;
  return el('div', { class: 'wb-inline-form' },
    el('input', {
      class: 'wb-input',
      value: draft.reference,
      placeholder: 'Credential reference, e.g. host:github-token',
      maxlength: WORKBENCH_LIMITS.maxCredentialReference,
      oninput: (event) => { draft.reference = event.target.value; },
    }),
    el('div', { class: 'wb-inline-actions' },
      button('Save reference', {
        onClick: async () => {
          const result = await run(
            () => workbench.configureAdapter({
              workspaceId: adapter.workspaceId,
              adapterId: adapter.id,
              credentialReference: draft.reference,
            }),
            `Recorded the configuration reference for “${adapter.label}”.`,
          );
          if (result) {
            state.adapterConfig = null;
            render();
          }
        },
      }),
      button('Cancel', { variant: 'ghost', onClick: () => { state.adapterConfig = null; render(); } }),
    ),
    el('p', { class: 'wb-small', text: 'A reference is the name the host resolves. A value that looks like a token is refused outright.' }),
  );
}

function adapterCard(adapter) {
  const next = allowedAdapterStatuses(adapter.status);
  const test = adapter.lastTest;
  return el('article', { class: 'wb-card wb-adapter', dataset: { status: adapter.status } },
    el('div', { class: 'wb-card-head' },
      el('strong', { text: adapter.label }),
      chip(adapterConnectionLabel(adapter.connectionState), adapterStateTone(adapter)),
      chip(adapterStatusLabel(adapter.status), adapter.status === 'enabled' ? 'iris' : 'muted'),
    ),
    el('p', { class: 'wb-card-brief', text: adapter.description }),
    el('div', { class: 'wb-actions-row' }, ...adapter.capabilities.map((capability) => chip(capability, 'muted'))),
    readout([
      ['PROVIDER', `${adapter.provider} · ${adapter.adapterVersion}`],
      ['OPERATIONS', adapter.operations.join(', ')],
      ['APPROVAL', ADAPTER_APPROVAL_LABELS[adapter.approvalPolicy]],
      ['REQUIRED PERMISSIONS', adapter.requiredPermissions.join(', ')],
      ['CREDENTIAL REFERENCE', adapter.credentialReference || 'none recorded'],
      ['LAST TEST', adapter.lastTestedAt
        ? `${test && test.ok ? 'healthy' : 'unavailable'} · ${formatWhen(adapter.lastTestedAt)}`
        : 'never tested'],
    ]),
    test && !test.ok ? el('p', { class: 'wb-verdict bad', text: `UNAVAILABLE — ${test.message}` }) : null,
    test && test.ok
      ? el('p', { class: 'wb-verdict ok', text: 'TESTED — the probe answered. Execution still needs a runtime, which is not connected.' })
      : null,
    el('div', { class: 'wb-actions-row' },
      adapter.status !== 'retired'
        ? button('Configure…', {
          variant: 'ghost',
          onClick: () => {
            state.adapterConfig = { adapterId: adapter.id, reference: adapter.credentialReference || '' };
            render();
          },
        })
        : null,
      adapter.connectionState !== 'not-connected' && adapter.status !== 'retired'
        ? button('Test health', {
          onClick: async () => {
            const result = await run(() => workbench.testAdapter({
              workspaceId: adapter.workspaceId,
              adapterId: adapter.id,
            }));
            if (result) {
              state.message = result.result.ok
                ? { tone: 'ok', text: `“${adapter.label}” passed its health check.` }
                : { tone: 'bad', text: `“${adapter.label}” reported unavailable: ${result.result.message}` };
              render();
            }
          },
        })
        : null,
      ...next.map((status) => button(ADAPTER_ACTION_LABELS[status] || status, {
        variant: 'ghost',
        onClick: () => run(
          () => workbench.setAdapterStatus({ workspaceId: adapter.workspaceId, adapterId: adapter.id, status }),
          `“${adapter.label}” is now ${ADAPTER_STATUS_LABELS[status].toLowerCase()}.`,
        ),
      })),
    ),
    adapterConfigEditor(adapter),
  );
}

function adaptersView() {
  const current = space();
  if (!current) {
    return noWorkspaceSelected('TOOL ADAPTERS', 'No registry yet', 'Create a workspace first, then register the interfaces it may use.');
  }
  const registered = workbench.store.listAdapters(current.id);
  const available = ADAPTER_CATALOG.filter(
    (entry) => !registered.some((adapter) => adapter.catalogId === entry.id),
  );
  const usable = registered.filter(adapterUsable);
  const form = state.form.adapter;
  const chosen = available.find((entry) => entry.id === form.catalogId) || available[0] || null;

  const submit = (event) => {
    event.preventDefault();
    // Read the live selection: the handler is rebuilt on render, but the select
    // changes without a render, so a render-time value would be stale.
    const catalogId = form.catalogId || (chosen ? chosen.id : null);
    if (!catalogId) return;
    run(async () => {
      const result = await workbench.registerAdapter({
        workspaceId: current.id,
        catalogId,
        credentialReference: form.credentialReference || null,
      });
      state.form.adapter = { ...state.form.adapter, credentialReference: '' };
      return result;
    }, `Registered ${catalogId}.`);
  };

  return el('div', { class: 'wb-stack' },
    el('header', { class: 'wb-page-head' },
      el('span', { class: 'wb-kicker', text: 'TOOL ADAPTERS · DECLARED INTERFACES' }),
      el('h1', { text: current.name }),
      el('p', { text: 'An adapter record states what an interface would do and whether its host answered. None is connected in this build.' }),
    ),
    el('div', { class: 'wb-metrics' },
      metric('REGISTERED', registered.length, `${available.length} declared and unregistered`),
      metric('USABLE', usable.length, 'enabled and tested'),
      metric('UNAVAILABLE', registered.filter((adapter) => adapter.connectionState === 'unavailable').length, 'health check failed'),
      metric('EXECUTION', 'none', 'a tested adapter runs nothing'),
    ),
    panel({
      kicker: 'CONTRACT',
      title: 'What the registry does and does not claim',
      note: 'Each health check is a real probe of this build’s host bridges, and it records exactly what it found.',
    },
      el('ul', { class: 'wb-list-plain' },
        el('li', { text: 'Not connected → configured → tested, or unavailable. Only an enabled, tested adapter is reported usable.' }),
        el('li', { text: 'A credential reference is a name the host resolves; a value shaped like a token is refused before it is stored.' }),
        el('li', { text: 'Changing the configuration clears the previous test result: it described a different setup.' }),
        el('li', { text: 'Retiring is permanent. A retired adapter is never tested or reported usable.' }),
        el('li', { text: 'No bridge ships in this build, so every probe reports unavailable and execution stays refused.' }),
      ),
    ),
    available.length
      ? panel({ kicker: 'REGISTER', title: 'Add an adapter interface', note: 'Registration records intent. Configuration and a passing probe are separate steps.' },
        el('form', { class: 'wb-form', onsubmit: submit },
          el('div', { class: 'wb-form-grid' },
            field('DECLARED ADAPTER', el('select', {
              class: 'wb-select',
              value: chosen ? chosen.id : '',
              onchange: bind('adapter', 'catalogId'),
            }, ...available.map((entry) => el('option', { value: entry.id }, `${entry.label} · ${entry.capabilities.join(', ')}`)))),
            field('CREDENTIAL REFERENCE (OPTIONAL)', el('input', {
              class: 'wb-input',
              value: form.credentialReference,
              placeholder: 'host:github-token',
              maxlength: WORKBENCH_LIMITS.maxCredentialReference,
              oninput: bind('adapter', 'credentialReference'),
            }), 'Never the secret itself.'),
          ),
          el('div', { class: 'wb-actions-row' }, button('Register adapter', { type: 'submit' })),
        ))
      : panel({ kicker: 'REGISTER', title: 'Every declared adapter is registered', note: 'There are five declarations in this build; all of them are in the registry.' }),
    panel({
      kicker: 'REGISTRY',
      title: `${registered.length} of ${WORKBENCH_LIMITS.maxAdaptersPerWorkspace} registered`,
      note: 'Health results are recorded with the adapter, not inferred from a configuration.',
    },
      registered.length
        ? el('div', { class: 'wb-cards' }, ...registered.map(adapterCard))
        : emptyState('No adapters registered', 'Register one above. Nothing connects by registering it.'),
    ),
    boundaryPanel(),
  );
}

function activityView() {
  const groups = [
    { id: null, label: 'All' },
    { id: 'workspace', label: 'Workspaces' },
    { id: 'workorder', label: 'Work orders' },
    { id: 'checkpoint', label: 'Checkpoints' },
    { id: 'agent', label: 'Agents' },
    { id: 'task', label: 'Tasks' },
    { id: 'skill', label: 'Skills' },
    { id: 'adapter', label: 'Adapters' },
  ];
  const filtered = filterActivities(
    workbench.store.listActivities(),
    { group: state.activityGroup },
  ).reverse();

  return el('div', { class: 'wb-stack' },
    el('header', { class: 'wb-page-head' },
      el('span', { class: 'wb-kicker', text: 'HISTORY' }),
      el('h1', { text: 'Activity' }),
      el('p', { text: 'Append-only: a record is written with the change it describes, never edited afterwards.' }),
      el('div', { class: 'wb-actions-row' }, ...groups.map((group) => button(group.label, {
        variant: state.activityGroup === group.id ? 'solid' : 'ghost',
        onClick: () => { state.activityGroup = group.id; render(); },
      }))),
    ),
    panel({ kicker: 'RECORDS', title: `${filtered.length} shown`, note: `Sequence numbers come from the store and never repeat.` },
      filtered.length
        ? el('div', { class: 'wb-timeline' }, ...filtered.map(activityRow))
        : emptyState('No records for this filter', 'Create or move work to write a record.'),
    ),
  );
}

function checkpointsView() {
  const current = space();
  if (!current) {
    return el('div', { class: 'wb-stack' },
      el('header', { class: 'wb-page-head' },
        el('span', { class: 'wb-kicker', text: 'CHECKPOINTS' }),
        el('h1', { text: 'No workspace selected' }),
      ),
      emptyState('Nothing to capture', 'Create a workspace first.', button('Go to workspaces', { onClick: () => { state.view = 'spaces'; render(); } })),
    );
  }
  const list = workbench.store.listCheckpoints(current.id).reverse();
  const currentOrders = orders(current.id);
  const form = state.form.checkpoint;

  const submit = (event) => {
    event.preventDefault();
    const label = form.label;
    run(async () => {
      const result = await workbench.checkpointWorkspace({ workspaceId: current.id, label: form.label, note: form.note });
      state.form.checkpoint = { label: '', note: '' };
      return result;
    }, `Captured checkpoint “${label}”.`);
  };

  return el('div', { class: 'wb-stack' },
    el('header', { class: 'wb-page-head' },
      el('span', { class: 'wb-kicker', text: 'CHECKPOINTS' }),
      el('h1', { text: current.name }),
      el('p', { text: 'A checkpoint captures the workspace fields and every work order status. Restore is forward-only: nothing is deleted and checkpoints are never edited.' }),
    ),
    panel({ kicker: 'CAPTURE', title: 'Take a checkpoint', note: 'A SHA-256 digest is computed over the captured state.' },
      el('form', { class: 'wb-form', onsubmit: submit },
        el('div', { class: 'wb-form-grid' },
          field('LABEL', el('input', {
            class: 'wb-input',
            value: form.label,
            placeholder: 'Before the review',
            maxlength: WORKBENCH_LIMITS.maxLabel,
            oninput: bind('checkpoint', 'label'),
          })),
          field('NOTE (OPTIONAL)', el('input', {
            class: 'wb-input',
            value: form.note,
            placeholder: 'What should this capture be used for?',
            maxlength: WORKBENCH_LIMITS.maxNote,
            oninput: bind('checkpoint', 'note'),
          })),
        ),
        el('div', { class: 'wb-actions-row' }, button('Capture checkpoint', { type: 'submit' })),
      ),
    ),
    panel({
      kicker: 'STORED',
      title: 'Checkpoint history',
      note: `${list.length} of ${WORKBENCH_LIMITS.maxCheckpointsPerWorkspace} allowed for this workspace.`,
    },
      list.length
        ? el('div', { class: 'wb-list' }, ...list.map((checkpoint) => {
          const diff = checkpointDiff(checkpoint.capture, currentOrders, current);
          const previewing = state.restorePreview === checkpoint.id;
          const digestResult = state.digestResults[checkpoint.id];
          return el('article', { class: 'wb-checkpoint' },
            el('div', { class: 'wb-space-head' },
              el('strong', { text: checkpoint.label }),
              chip(workOrderCount(checkpoint.capture.workOrders.length), 'iris'),
              when(checkpoint.createdAt),
            ),
            checkpoint.note ? el('p', { class: 'wb-small', text: checkpoint.note }) : null,
            readout([
              ['DIGEST', el('code', { class: 'wb-code', text: `${checkpoint.digest.slice(0, 16)}…` })],
              ['CAPTURED BRANCH', checkpoint.capture.workspace.defaultBranch],
            ]),
            el('div', { class: 'wb-actions-row' },
              button('Verify digest', {
                variant: 'ghost',
                onClick: async () => {
                  if (state.busy) return;
                  state.busy = true;
                  render();
                  try {
                    state.digestResults[checkpoint.id] = await verifyCheckpoint(checkpoint);
                  } catch (error) {
                    state.digestResults[checkpoint.id] = { ok: false, issues: [error.message] };
                  }
                  state.busy = false;
                  render();
                },
              }),
              button(previewing ? 'Hide preview' : 'Preview restore', {
                variant: 'ghost',
                onClick: () => {
                  state.restorePreview = previewing ? null : checkpoint.id;
                  render();
                },
              }),
              previewing
                ? button('Confirm restore', {
                  onClick: () => run(async () => {
                    const result = await workbench.restoreCheckpoint({ checkpointId: checkpoint.id });
                    state.restorePreview = null;
                    return result;
                  }, `Restored “${checkpoint.label}”.`),
                })
                : null,
            ),
            digestResult
              ? el('p', { class: `wb-verdict ${digestResult.ok ? 'ok' : 'bad'}`, text: digestResult.ok ? 'DIGEST VERIFIED — the capture matches its hash.' : `DIGEST FAILED — ${digestResult.issues.join(' ')}` })
              : null,
            previewing
              ? el('div', { class: 'wb-preview' },
                el('strong', { text: 'A restore would apply:' }),
                diff.workspaceUpdates.length
                  ? el('ul', {}, ...diff.workspaceUpdates.map((item) => el('li', { text: `${item.label} — “${item.from || 'empty'}” → “${item.to || 'empty'}”` })))
                  : null,
                diff.updates.length
                  ? el('ul', {}, ...diff.updates.map((item) => el('li', { text: `${item.title} — ${item.changes.join(', ')}` })))
                  : (diff.workspaceUpdates.length
                    ? null
                    : el('p', { class: 'wb-small', text: 'No existing work order or workspace field would change.' })),
                diff.skipped.length
                  ? el('p', { class: 'wb-small', text: `Skipped: ${diff.skipped.map((item) => `${item.title} (${item.reason === 'removed' ? 'no longer exists' : 'created after the capture'})`).join('; ')}.` })
                  : null,
                el('p', { class: 'wb-small', text: `Already matching: ${workOrderCount(diff.unchanged.length)}.` }),
              )
              : null,
          );
        }))
        : emptyState('No checkpoints yet', 'Capture one before a risky change; it costs one record.'),
    ),
  );
}

async function verifyChain() {
  if (state.busy) return;
  state.busy = true;
  render();
  try {
    state.auditResult = await workbench.verifyAudit();
  } catch (error) {
    state.auditResult = { ok: false, errors: [error.message] };
  }
  state.busy = false;
  render();
}

async function doExport() {
  const current = space();
  if (!current) {
    state.message = { tone: 'bad', text: 'Select a workspace before exporting.' };
    render();
    return;
  }
  const result = await run(() => workbench.exportWorkspace({ workspaceId: current.id }), 'Export complete.');
  if (!result) return;
  const filename = `${slugFileName(current.name)}-workbench-export.json`;
  state.exported = { ...result, filename };
  downloadJson(result, filename);
  state.message = {
    tone: 'ok',
    text: `Exported ${filename} · ${workOrderCount(result.payload.counts.workOrders)} · hash ${result.exportHash.slice(0, 12)}…`,
  };
  render();
}

function settingsView(snap) {
  const current = space();
  const error = snap.loadError;
  return el('div', { class: 'wb-stack' },
    el('header', { class: 'wb-page-head' },
      el('span', { class: 'wb-kicker', text: 'SETTINGS' }),
      el('h1', { text: 'Local storage and audit' }),
      el('p', { text: 'Everything in this build lives in one browser profile. There is no server, no account and no background job.' }),
    ),
    el('div', { class: 'wb-grid two' },
      panel({ kicker: 'IDENTITY', title: 'Local owner', note: 'A policy identity, not authentication.' },
        readout([
          ['ROLE', snap.owner.role],
          ['ACTOR', `${snap.owner.actor.name} (${snap.owner.actor.id})`],
          ['AUTHENTICATED', chip('no · local owner', 'amber')],
          ['STORAGE KEY', el('code', { class: 'wb-code', text: WORKBENCH_STORAGE_KEY })],
          ['REVISION', `r${snap.revision}`],
          ['UPDATED', snap.updatedAt ? formatWhen(snap.updatedAt) : 'never'],
        ]),
      ),
      panel({ kicker: 'STORE', title: error ? 'Unreadable document' : 'Readable document', note: 'A newer or unreadable document is never overwritten automatically.' },
        readout([
          ['DOCUMENT VERSION', `v${snap.storeVersion}${snap.migratedFrom ? ` · migrated from v${snap.migratedFrom}` : ''}`],
          ['WORKSPACES', String(snap.workspaceCount)],
          ['WORK ORDERS', String(snap.workOrderCount)],
          ['CHECKPOINTS', String(snap.checkpointCount)],
          ['AGENTS', String(snap.agentCount)],
          ['TASKS', String(snap.taskCount)],
          ['SKILLS', String(snap.skillCount)],
          ['TOOL ADAPTERS', String(snap.adapterCount)],
          ['ACTIVITY', String(snap.activityCount)],
          ['LOAD ERROR', error ? `${error.code}: ${error.message}` : 'none'],
        ]),
        error
          ? el('div', { class: 'wb-stack tight' },
            el('pre', { class: 'wb-raw', text: (workbench.store.raw || 'No raw text available.').slice(0, 4000) }),
            el('p', { class: 'wb-small', text: 'Copy this text out before discarding it. Discarding is the only action that overwrites the stored document.' }),
            state.confirmReset
              ? el('div', { class: 'wb-actions-row' },
                button('Yes, discard and start empty', {
                  onClick: () => run(async () => {
                    const result = await workbench.resetStore();
                    state.workspaceId = null;
                    state.exported = null;
                    state.confirmReset = false;
                    return result;
                  }, 'Unreadable store discarded. The Workbench is empty.'),
                }),
                button('Cancel', { variant: 'ghost', onClick: () => { state.confirmReset = false; render(); } }),
              )
              : button('Discard unreadable store…', { variant: 'ghost', onClick: () => { state.confirmReset = true; render(); } }),
          )
          : null,
      ),
    ),
    panel({
      kicker: 'AUDIT',
      title: 'Shared Engineering audit chain',
      note: 'Each accepted change appends one domain record; denials and failures are written by the shared runner.',
      actions: [button('Verify chain', { variant: 'ghost', onClick: verifyChain })],
    },
      readout([
        ['RECORDS', String(snap.auditCount)],
        ['AUDIT ERRORS', snap.auditError || 'none'],
      ]),
      state.auditResult
        ? el('p', { class: `wb-verdict ${state.auditResult.ok ? 'ok' : 'bad'}`, text: state.auditResult.ok
          ? `CHAIN VERIFIED — ${state.auditResult.records} records, head ${String(state.auditResult.headHash).slice(0, 12)}…`
          : `CHAIN FAILED — ${(state.auditResult.errors || []).join(' ')}` })
        : el('p', { class: 'wb-small', text: 'Not verified in this session. Verification recomputes every hash; it never rewrites a record.' }),
    ),
    panel({
      kicker: 'EXPORT',
      title: 'Portable workspace JSON',
      note: 'Workspace, work orders, checkpoints and activity in one file. Downloading appends a workbench.workspace.exported audit record.',
      actions: [button('Export JSON', { onClick: doExport, disabled: !current })],
    },
      current
        ? readout([
          ['WORKSPACE', current.name],
          ['SHORT ID', shortId(current.id)],
        ])
        : el('p', { class: 'wb-small', text: 'No workspace selected.' }),
      state.exported
        ? el('div', { class: 'wb-stack tight' },
          readout([
            ['FILE', state.exported.filename],
            ['WORK ORDERS', String(state.exported.payload.counts.workOrders)],
            ['CHECKPOINTS', String(state.exported.payload.counts.checkpoints)],
            ['AGENTS', String(state.exported.payload.counts.agents)],
            ['TASKS', String(state.exported.payload.counts.tasks)],
            ['SKILLS', String(state.exported.payload.counts.skills)],
            ['TOOL ADAPTERS', String(state.exported.payload.counts.adapters)],
            ['ALGORITHM', state.exported.algorithm],
            ['EXPORT HASH', el('code', { class: 'wb-code', text: state.exported.exportHash })],
          ]),
          el('p', { class: 'wb-small', text: 'The hash covers the payload exactly as downloaded: hash the payload’s stable JSON and compare. Nothing else is needed to verify the file.' }),
          el('pre', { class: 'wb-raw', text: JSON.stringify(state.exported, null, 2).slice(0, 1600) }),
        )
        : null,
    ),
    el('div', { class: 'wb-grid two' },
      panel({ kicker: 'LIMITS', title: 'What the store refuses', note: 'Limits are enforced in the store, not only in this page.' },
        el('ul', { class: 'wb-list-plain' },
          el('li', { text: `At most ${WORKBENCH_LIMITS.maxWorkspaces} workspaces, ${WORKBENCH_LIMITS.maxWorkOrdersPerWorkspace} work orders and ${WORKBENCH_LIMITS.maxCheckpointsPerWorkspace} checkpoints per workspace.` }),
          el('li', { text: `At most ${WORKBENCH_LIMITS.maxAgentsPerWorkspace} agents and ${WORKBENCH_LIMITS.maxTasksPerWorkspace} tasks per workspace.` }),
          el('li', { text: `At most ${WORKBENCH_LIMITS.maxSkillsPerWorkspace} skills with ${WORKBENCH_LIMITS.maxSkillVersions} versions each, and ${WORKBENCH_LIMITS.maxAdaptersPerWorkspace} tool adapters per workspace.` }),
          el('li', { text: 'A skill pin is refused unless the skill is active and the agent already declares its capabilities.' }),
          el('li', { text: 'A credential reference that looks like a secret is refused; changing it clears the last health result.' }),
          el('li', { text: 'A status move outside the board graph is refused, and a blocked move without a reason is refused.' }),
          el('li', { text: 'Archived workspaces refuse new work orders, agents and tasks.' }),
          el('li', { text: 'A work order, agent or task must belong to a workspace that exists.' }),
          el('li', { text: 'A task cannot be assigned to a paused or retired agent; approval and cancellation have their own actions.' }),
          el('li', { text: 'A checkpoint digest must be a SHA-256 of the captured state.' }),
          el('li', { text: 'Execution is refused: no runtime adapter is connected.' }),
        ),
      ),
      panel({ kicker: 'ECOSYSTEM', title: 'Cross-product links', note: 'Links open the other product; no record is synchronized.' },
        el('div', { class: 'wb-actions-row' },
          el('a', { class: 'wb-btn ghost', href: './projectforge.html' }, 'ProjectForge Console ↗'),
          el('a', { class: 'wb-btn ghost', href: './engineering.html' }, 'Engineering ↗'),
          el('a', { class: 'wb-btn ghost', href: './index.html' }, 'Creative Universe ↗'),
        ),
        el('p', { class: 'wb-small', text: 'Workbench reads and writes only its own store. ProjectForge keeps its engine, receipts and version history; TGG Flow stays frozen.' }),
      ),
    ),
    boundaryPanel(),
  );
}

/* ------------------------------------------------------------------------- */
/* Shell                                                                     */
/* ------------------------------------------------------------------------- */

function rail(snap) {
  const list = spaces();
  return el('aside', { class: 'wb-rail' },
    el('div', { class: 'wb-brand' },
      el('div', { class: 'wb-brand-mark', text: 'WB' }),
      el('div', { class: 'wb-brand-copy' },
        el('strong', { text: 'TGG WORKBENCH' }),
        el('span', { text: 'PLATFORM SLICE 03' }),

      ),
    ),
    el('div', { class: 'wb-picker' },
      el('span', { class: 'wb-kicker', text: 'WORKSPACE' }),
      list.length
        ? el('select', {
          class: 'wb-select',
          value: state.workspaceId || '',
          onchange: (event) => setWorkspace(event.target.value || null),
        },
          ...(state.workspaceId ? [] : [el('option', { value: '' }, 'Select a workspace')]),
          ...list.map((item) => el('option', { value: item.id }, `${item.name}${item.status === 'archived' ? ' · archived' : ''}`)),
        )
        : el('button', {
          type: 'button',
          class: 'wb-btn ghost wide',
          onclick: () => { state.view = 'spaces'; render(); },
        }, 'Create a workspace'),
      el('small', { class: 'wb-rail-note', text: `${snap.activeWorkspaceCount} active · ${snap.workspaceCount} stored` }),
    ),
    el('nav', { class: 'wb-nav', 'aria-label': 'Workbench sections' },
      ...VIEWS.map((view) => el('button', {
        type: 'button',
        class: `wb-nav-btn${state.view === view.id ? ' active' : ''}`,
        'aria-current': state.view === view.id ? 'page' : null,
        onclick: () => { state.view = view.id; render(); },
      },
        el('span', { class: 'wb-nav-glyph', text: view.glyph }),
        el('span', { class: 'wb-nav-copy' },
          el('strong', { text: view.label }),
          el('small', { text: view.note }),
        ),
      )),
    ),
    el('div', { class: 'wb-rail-foot' },
      el('span', { class: 'wb-kicker', text: 'LOCAL ONLY' }),
      el('p', { class: 'wb-small', text: 'No sign-in, no server, no background jobs. Records live in this browser profile.' }),
    ),
  );
}

function topbar(snap) {
  const view = VIEWS.find((item) => item.id === state.view) || VIEWS[0];
  return el('div', { class: 'wb-topbar' },
    el('div', { class: 'wb-crumb' },
      el('span', { text: 'TGG Workbench' }),
      el('b', { text: '/' }),
      el('strong', { text: view.label }),
    ),
    el('div', { class: 'wb-topbar-chips' },
      snap.loadError ? chip('store unreadable', 'red') : chip('store readable', 'mint'),
      chip(`r${snap.revision}`, 'muted'),
      chip('local · admin', 'iris'),
    ),
  );
}

function messageBar() {
  if (!state.message) return null;
  return el('div', { class: `wb-message ${state.message.tone}`, role: 'status' },
    el('strong', { text: state.message.tone === 'ok' ? 'DONE' : 'STOPPED' }),
    el('span', { text: state.message.text }),
    el('button', {
      type: 'button',
      class: 'wb-dismiss',
      'aria-label': 'Dismiss message',
      onclick: () => { state.message = null; render(); },
    }, '×'),
  );
}

function mainView(snap) {
  const error = snap.loadError;
  if (error && state.view !== 'settings') return loadFailureBlock(error);
  switch (state.view) {
    case 'spaces': return spacesView();
    case 'orders': return ordersView();
    case 'agents': return agentsView();
    case 'skills': return skillsView();
    case 'adapters': return adaptersView();
    case 'activity': return activityView();
    case 'checkpoints': return checkpointsView();
    case 'settings': return settingsView(snap);
    default: return commandView(snap);
  }
}

function render() {
  reconcileSelection();
  const snap = snapshot();
  root.replaceChildren(el('div', { class: 'wb-shell' },
    rail(snap),
    el('main', { class: 'wb-main' },
      topbar(snap),
      messageBar(),
      el('div', { class: 'wb-view' }, mainView(snap)),
    ),
  ));
}

render();
