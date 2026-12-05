/**
 * TGG Engineering — Phase B control plane and Pulse foundation.
 *
 * The page reads the existing local Forge workspace through a read-only
 * projection, persists Pulse events separately and shows the shared adapter,
 * registry, permission and audit boundaries. It does not edit Forge pages.
 */
import './engineering.css';
import {
  EngineeringPulseWorkspace,
  pulseErrorLabel,
  pulseTypeLabel,
} from './engineering/pulse-service.js';

const root = document.getElementById('engineering-root');
const state = {
  view: 'pulse',
  projectId: 'all',
  type: 'all',
  days: 14,
  selectedEventId: null,
  health: null,
  audit: null,
  error: null,
  busy: false,
};

/* ------------------------------------------------------------------------- */
/* DOM helpers                                                               */
/* ------------------------------------------------------------------------- */

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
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
    else if (child instanceof Node) node.appendChild(child);
    else node.appendChild(document.createTextNode(String(child)));
  };
  children.forEach(add);
  return node;
}

function button(label, { onClick = null, variant = '', size = '', disabled = false, title = '' } = {}) {
  return el('button', {
    type: 'button',
    class: `eng-btn ${variant} ${size}`.trim(),
    onclick: onClick,
    disabled,
    title,
  }, label);
}

function badge(label, tone = '') {
  return el('span', { class: `eng-badge ${tone}`.trim(), text: label });
}

function chip(label, tone = '') {
  return el('span', { class: `eng-chip ${tone}`.trim(), text: label });
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function shortDate(value) {
  const date = parseDate(value);
  return date ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—';
}

function shortTime(value) {
  const date = parseDate(value);
  return date ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '—';
}

function dateTime(value) {
  const date = parseDate(value);
  return date ? `${shortDate(value)}, ${shortTime(value)}` : 'Unknown time';
}

function timeAgo(value) {
  const then = parseDate(value)?.getTime();
  if (!then) return 'unknown';
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 45) return 'just now';
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86400)}d ago`;
}

function projectName(snapshot, projectId) {
  return snapshot.projects.find((project) => project.id === projectId)?.name || 'Unknown project';
}

function hashPreview(hash) {
  return hash ? `${hash.slice(0, 10)}…${hash.slice(-6)}` : '—';
}

function download(filename, content, type = 'application/json') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = el('a', { href: url, download: filename });
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ------------------------------------------------------------------------- */
/* Workspace                                                                 */
/* ------------------------------------------------------------------------- */

let workspace;
try {
  workspace = new EngineeringPulseWorkspace();
} catch (error) {
  root.replaceChildren(el('div', { class: 'eng-fatal' },
    el('div', { class: 'eng-brand-mark', text: 'TGG' }),
    el('h1', { text: 'Engineering local storage is unavailable' }),
    el('p', { text: error.message }),
    el('p', { text: 'Use a browser with localStorage enabled. No sample telemetry was generated.' }),
  ));
  throw error;
}

async function readStatus() {
  try {
    const [health, audit] = await Promise.all([
      workspace.adapterHealth(),
      workspace.verifyAudit(),
    ]);
    state.health = health;
    state.audit = audit;
  } catch (error) {
    state.error = error.message;
  }
}

async function load({ refresh = false } = {}) {
  state.busy = true;
  state.error = null;
  render();
  try {
    const result = await workspace.refresh();
    if (!result.ok && result.code !== 'no_forge_workspace') {
      state.error = result.message || pulseErrorLabel(result.code);
    }
    if (state.selectedEventId && !workspace.getEvent(state.selectedEventId)) {
      state.selectedEventId = null;
    }
    await readStatus();
  } catch (error) {
    state.error = error.message;
  } finally {
    state.busy = false;
    if (refresh) state.selectedEventId = null;
    render();
  }
}

/* ------------------------------------------------------------------------- */
/* Render                                                                    */
/* ------------------------------------------------------------------------- */

function render() {
  if (!root) return;
  const snapshot = workspace.snapshot({ days: state.days, projectId: state.projectId === 'all' ? null : state.projectId, type: state.type === 'all' ? null : state.type });
  const selected = state.selectedEventId ? workspace.getEvent(state.selectedEventId) : null;
  root.replaceChildren(
    el('div', { class: 'eng-shell' },
      renderRail(),
      el('div', { class: 'eng-main' },
        renderTop(snapshot),
        el('main', { class: 'eng-content' },
          state.view === 'control' ? renderControl(snapshot) : renderPulse(snapshot, selected),
        ),
      ),
    ),
    renderFooter(),
  );
}

function renderRail() {
  const navItem = (id, glyph, label, note = null) => el('button', {
    type: 'button',
    class: `eng-nav ${state.view === id ? 'active' : ''}`,
    onclick: () => {
      state.view = id;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  },
  el('span', { class: 'eng-nav-glyph', text: glyph }),
  el('span', { class: 'eng-nav-copy' }, el('strong', { text: label }), note ? el('small', { text: note }) : null),
  );

  return el('aside', { class: 'eng-rail' },
    el('a', { class: 'eng-brand', href: './engineering.html', 'aria-label': 'TGG Engineering home' },
      el('div', { class: 'eng-brand-mark', text: 'TGG' }),
      el('div', { class: 'eng-brand-copy' },
        el('strong', { text: 'ENGINEERING' }),
        el('span', { text: 'CONTROL PLANE / PULSE' }),
      ),
    ),
    el('div', { class: 'eng-rail-section' },
      el('div', { class: 'eng-rail-label', text: 'INTELLIGENCE' }),
      navItem('pulse', '◫', 'Pulse', 'Activity intelligence'),
      navItem('control', '⌘', 'Control plane', 'Contracts & adapters'),
    ),
    el('div', { class: 'eng-rail-section' },
      el('div', { class: 'eng-rail-label', text: 'SOURCE SYSTEMS' }),
      el('a', { class: 'eng-source-link', href: './forge.html#projects', target: '_blank', rel: 'noopener' },
        el('span', { class: 'eng-source-icon', text: '◇' }),
        el('span', {}, el('strong', { text: 'TGG Forge' }), el('small', { text: 'LOCAL READ-ONLY' })),
        el('span', { class: 'eng-source-arrow', text: '↗' }),
      ),
      el('a', { class: 'eng-source-link', href: './index.html', target: '_blank', rel: 'noopener' },
        el('span', { class: 'eng-source-icon', text: '◎' }),
        el('span', {}, el('strong', { text: 'Creative Universe' }), el('small', { text: 'EXISTING SURFACE' })),
        el('span', { class: 'eng-source-arrow', text: '↗' }),
      ),
      el('div', { class: 'eng-source-link muted' },
        el('span', { class: 'eng-source-icon', text: '⌁' }),
        el('span', {}, el('strong', { text: 'Sentinel / Quality' }), el('small', { text: 'ADAPTERS NOT CONFIGURED' })),
      ),
    ),
    el('div', { class: 'eng-rail-bottom' },
      el('div', { class: 'eng-local-tag' },
        el('span', { class: 'eng-live-dot' }),
        el('div', {}, el('strong', { text: 'LOCAL-FIRST' }), el('span', { text: 'No hosted account' })),
      ),
      el('div', { class: 'eng-owner' },
        el('span', { class: 'eng-avatar', text: 'LO' }),
        el('div', {}, el('strong', { text: 'Local owner' }), el('span', { text: 'ADMIN · UNAUTHENTICATED' })),
      ),
      el('div', { class: 'eng-build', text: 'PHASE B FOUNDATION · v0.2' }),
    ),
  );
}

function renderTop(snapshot) {
  const forgeConnected = Boolean(state.health?.connected?.includes('tgg-forge'));
  return el('header', { class: 'eng-top' },
    el('div', { class: 'eng-crumb' },
      el('span', { text: 'TGG ENGINEERING' }),
      el('b', { text: state.view === 'control' ? 'CONTROL PLANE' : 'PULSE' }),
    ),
    el('div', { class: 'eng-top-actions' },
      chip(forgeConnected ? 'FORGE SOURCE READ' : 'FORGE SOURCE NOT READ', forgeConnected ? 'mint' : 'amber'),
      chip('LOCAL ONLY', 'outline'),
      button(state.busy ? 'Reading…' : 'Refresh source', {
        size: 'sm',
        variant: 'ghost',
        disabled: state.busy,
        onClick: () => load({ refresh: true }),
      }),
      button('Export events', {
        size: 'sm',
        onClick: () => download('tgg-pulse-events.json', workspace.exportEvents()),
        disabled: snapshot.allEventCount === 0,
      }),
    ),
  );
}

function renderPulse(snapshot, selected) {
  const connected = state.health?.connected?.includes('tgg-forge');
  const auditVerified = state.audit?.ok;
  const auditWriteFailed = Boolean(snapshot.auditError);
  const sourceCount = snapshot.forgeLoad?.projectCount || 0;
  const sourceMessage = snapshot.forgeLoad?.ok
    ? `Read from ${sourceCount} Forge project${sourceCount === 1 ? '' : 's'} in local storage.`
    : pulseErrorLabel(snapshot.forgeLoad?.code || 'no_forge_workspace');
  const hero = el('section', { class: 'eng-hero' },
    el('div', { class: 'eng-hero-copy' },
      el('div', { class: 'eng-eyebrow' }, 'TGG ENGINEERING // PRODUCT INTELLIGENCE'),
      el('h1', {}, 'Pulse', el('span', { text: 'Activity, with provenance.' })),
      el('p', {
        text: 'A local activity layer for real Forge projects and audit records. Every signal keeps its source reference; nothing here is invented when the source is absent.',
      }),
      el('div', { class: 'eng-hero-meta' },
        el('span', { class: 'eng-live-line' }, el('span', { class: 'eng-live-dot' }), connected ? 'SOURCE CONNECTED' : 'AWAITING SOURCE'),
        el('span', { text: sourceMessage }),
      ),
    ),
    el('div', { class: 'eng-hero-mark', 'aria-hidden': 'true' },
      el('span', { class: 'eng-radar-ring r1' }),
      el('span', { class: 'eng-radar-ring r2' }),
      el('span', { class: 'eng-radar-ring r3' }),
      el('span', { class: 'eng-radar-core', text: 'P' }),
      el('span', { class: 'eng-radar-caption', text: 'LOCAL / OBSERVED' }),
    ),
  );

  const metrics = el('section', { class: 'eng-metrics' },
    metric('PROJECTS IN REGISTRY', snapshot.projects.length, snapshot.projects.length ? 'Shared Engineering IDs' : 'No local projects'),
    metric('PROJECT EVENTS', snapshot.allEventCount, snapshot.importResult.imported ? `+${snapshot.importResult.imported} imported this read` : 'Persisted locally'),
    metric('LAST OBSERVATION', snapshot.lastEventAt ? timeAgo(snapshot.lastEventAt) : 'None', snapshot.lastEventAt ? dateTime(snapshot.lastEventAt) : 'No project-scoped audit yet'),
    metric(
      'AUDIT CHAIN',
      auditWriteFailed ? 'WRITE FAILED' : auditVerified ? 'VERIFIED' : snapshot.auditCount ? 'CHECK' : 'EMPTY',
      auditWriteFailed
        ? `Older chain has ${snapshot.auditCount} record${snapshot.auditCount === 1 ? '' : 's'}; latest import is not audited`
        : `${snapshot.auditCount} local record${snapshot.auditCount === 1 ? '' : 's'}`,
      auditWriteFailed ? 'amber' : auditVerified ? 'mint' : snapshot.auditCount ? 'amber' : '',
    ),
  );

  const trendPanel = el('section', { class: 'eng-panel eng-trend-panel' },
    el('div', { class: 'eng-panel-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'OBSERVATION VOLUME' }), el('h2', { text: 'Activity trend' })),
      el('span', { class: 'eng-panel-note', text: `LAST ${state.days} DAYS` }),
    ),
    renderTrend(snapshot.trend),
    el('div', { class: 'eng-chart-caption' },
      el('span', { text: 'Counts use event occurrence time from Forge audit records.' }),
      el('span', { text: `${snapshot.trend.reduce((sum, day) => sum + day.count, 0)} events in window` }),
    ),
  );

  const mixPanel = el('section', { class: 'eng-panel' },
    el('div', { class: 'eng-panel-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'SIGNAL MIX' }), el('h2', { text: 'What happened' })),
      el('span', { class: 'eng-panel-note', text: 'ALL TIME' }),
    ),
    snapshot.typeCounts.length ? el('div', { class: 'eng-mix' },
      ...snapshot.typeCounts.slice(0, 7).map((row) => {
        const width = Math.max(3, Math.round((row.count / snapshot.typeCounts[0].count) * 100));
        return el('div', { class: 'eng-mix-row' },
          el('div', { class: 'eng-mix-top' }, el('span', { text: pulseTypeLabel(row.type) }), el('strong', { text: String(row.count) })),
          el('div', { class: 'eng-mix-track' }, el('span', { style: { width: `${width}%` } })),
        );
      }),
    ) : el('div', { class: 'eng-empty compact' }, el('strong', { text: 'No signals yet' }), 'The mix fills from real Forge audit actions.'),
  );

  const projectsPanel = el('section', { class: 'eng-panel eng-projects-panel' },
    el('div', { class: 'eng-panel-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'SHARED PROJECT REGISTRY' }), el('h2', { text: 'Projects' })),
      el('a', { class: 'eng-text-link', href: './forge.html#projects', target: '_blank', rel: 'noopener', text: 'Open Forge ↗' }),
    ),
    snapshot.projects.length ? el('div', { class: 'eng-project-list' },
      ...snapshot.projects.map((project) => {
        const stats = snapshot.projectStats.find((row) => row.projectId === project.id);
        return el('button', {
          type: 'button',
          class: `eng-project-row ${state.projectId === project.id ? 'selected' : ''}`,
          onclick: () => { state.projectId = state.projectId === project.id ? 'all' : project.id; state.selectedEventId = null; render(); },
        },
        el('span', { class: 'eng-project-dot' }),
        el('span', { class: 'eng-project-copy' },
          el('strong', { text: project.name }),
          el('small', { text: `${project.native.sourceSystem} · ${project.native.sourceProjectId}` }),
        ),
        el('span', { class: 'eng-project-count' }, el('strong', { text: String(stats?.count || 0) }), el('small', { text: 'events' })),
        );
      }),
    ) : el('div', { class: 'eng-empty compact' }, el('strong', { text: 'No projects mapped' }), 'Open Forge and create a real local project.'),
  );

  const stream = el('section', { class: 'eng-panel eng-stream-panel' },
    el('div', { class: 'eng-panel-head stream-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'EVIDENCE STREAM' }), el('h2', { text: 'Observations' })),
      el('div', { class: 'eng-filters' },
        filterSelect('Project', state.projectId, [
          ['all', 'All projects'],
          ...snapshot.projects.map((project) => [project.id, project.name]),
        ], (value) => { state.projectId = value; state.selectedEventId = null; render(); }),
        filterSelect('Type', state.type, [
          ['all', 'All types'],
          ...snapshot.typeCounts.map((row) => [row.type, pulseTypeLabel(row.type)]),
        ], (value) => { state.type = value; state.selectedEventId = null; render(); }),
        filterSelect('Window', String(state.days), [['7', '7 days'], ['14', '14 days'], ['30', '30 days']], (value) => { state.days = Number(value); render(); }),
      ),
    ),
    snapshot.events.length ? el('div', { class: 'eng-event-list' },
      ...snapshot.events.map((event) => eventRow(snapshot, event, state.selectedEventId === event.id)),
    ) : el('div', { class: 'eng-empty' },
      el('strong', { text: snapshot.forgeLoad?.ok ? 'No project-scoped observations in this window' : 'No Forge source available' }),
      snapshot.forgeLoad?.ok
        ? 'The local Forge workspace has no matching project audit records yet. Create or edit a project in Forge, then refresh.'
        : snapshot.forgeLoad?.message || 'Open Forge to create a real local workspace.',
      snapshot.forgeLoad?.ok ? null : el('a', { class: 'eng-inline-action', href: './forge.html#projects', text: 'Open TGG Forge →' }),
    ),
  );

  const content = el('div', { class: 'eng-stack' },
    metrics,
    el('div', { class: 'eng-overview-grid' }, trendPanel, mixPanel),
    el('div', { class: 'eng-main-grid' },
      el('div', { class: 'eng-stack' }, stream, projectsPanel),
      selected ? renderInspector(snapshot, selected) : renderInspectorEmpty(snapshot),
    ),
    state.error ? renderNotice('Source error', state.error, 'error') : null,
    auditWriteFailed ? renderNotice(
      'Pulse audit write failed',
      `Events were imported, but the import audit record was not written. The chain verifies only older records. ${snapshot.auditError}`,
      'error',
    ) : null,
    snapshot.storageError ? renderNotice('Storage error', snapshot.storageError.message, 'error') : null,
  );
  return el('div', { class: 'eng-stack' }, hero, content);
}

function metric(label, value, sub, tone = '') {
  return el('div', { class: `eng-metric ${tone}` },
    el('span', { class: 'eng-metric-label', text: label }),
    el('strong', { class: 'eng-metric-value', text: String(value) }),
    el('span', { class: 'eng-metric-sub', text: sub }),
  );
}

function renderTrend(trend) {
  const max = Math.max(1, ...trend.map((day) => day.count));
  return el('div', { class: 'eng-chart' },
    ...trend.map((day) => el('div', { class: 'eng-bar-col', title: `${shortDate(day.at)} · ${day.count} event${day.count === 1 ? '' : 's'}` },
      el('span', { class: 'eng-bar-value', text: day.count ? String(day.count) : '' }),
      el('span', { class: 'eng-bar-track' },
        el('span', {
          class: `eng-bar ${day.count ? 'has-value' : ''}`,
          style: { height: `${day.count ? Math.max(8, Math.round((day.count / max) * 100)) : 2}%` },
        }),
      ),
      el('span', { class: 'eng-bar-label', text: shortDate(day.at).replace(',', '') }),
    )),
  );
}

function filterSelect(label, value, options, onChange) {
  const select = el('select', {
    class: 'eng-select',
    'aria-label': label,
    onchange: (event) => onChange(event.target.value),
  }, ...options.map(([id, text]) => el('option', { value: id, text })));
  select.value = value;
  return el('label', { class: 'eng-filter' }, el('span', { text: label }), select);
}

function eventRow(snapshot, event, selected) {
  const tone = ['warn', 'error', 'critical'].includes(event.severity) ? 'amber' : 'mint';
  return el('button', {
    type: 'button',
    class: `eng-event-row ${selected ? 'selected' : ''}`,
    onclick: () => { state.selectedEventId = event.id; render(); },
  },
  el('span', { class: `eng-severity ${tone}` }),
  el('span', { class: 'eng-event-time' }, el('strong', { text: shortTime(event.occurredAt) }), el('small', { text: shortDate(event.occurredAt) })),
  el('span', { class: 'eng-event-copy' },
    el('strong', { text: pulseTypeLabel(event.type) }),
    el('small', { text: event.payload?.detail || event.payload?.action || 'No detail supplied by source.' }),
  ),
  el('span', { class: 'eng-event-meta' },
    el('span', { text: projectName(snapshot, event.projectId) }),
    el('small', { text: `${event.severity.toUpperCase()} · ${event.id.slice(0, 18)}…` }),
  ),
  el('span', { class: 'eng-event-arrow', text: '›' }),
  );
}

function renderInspectorEmpty(snapshot) {
  return el('aside', { class: 'eng-panel eng-inspector empty-inspector' },
    el('div', { class: 'eng-panel-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'EVIDENCE INSPECTOR' }), el('h2', { text: 'Select an observation' })),
    ),
    el('div', { class: 'eng-inspector-placeholder' },
      el('span', { class: 'eng-placeholder-glyph', text: '⌖' }),
      el('p', { text: 'Open an event to see its source IDs, provenance, project reference and verification boundary.' }),
      el('div', { class: 'eng-boundary-line' }, el('span', { text: 'NO RUNTIME TELEMETRY CLAIMED' })),
      el('p', { class: 'eng-small-note', text: snapshot.forgeLoad?.ok ? 'Current source: local Forge audit storage.' : 'Waiting for a readable Forge source.' }),
    ),
  );
}

function renderInspector(snapshot, event) {
  const project = snapshot.projects.find((item) => item.id === event.projectId);
  return el('aside', { class: 'eng-panel eng-inspector' },
    el('div', { class: 'eng-panel-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'EVIDENCE INSPECTOR' }), el('h2', { text: pulseTypeLabel(event.type) })),
      button('×', { size: 'icon', variant: 'ghost', title: 'Close inspector', onClick: () => { state.selectedEventId = null; render(); } }),
    ),
    el('div', { class: 'eng-inspector-body' },
      el('div', { class: 'eng-inspector-status' },
        badge(event.severity.toUpperCase(), event.severity === 'warn' ? 'amber' : 'mint'),
        badge(project ? 'PROJECT VERIFIED' : 'PROJECT UNKNOWN', project ? 'outline' : 'amber'),
      ),
      el('div', { class: 'eng-inspector-summary', text: event.payload?.detail || 'No detail was included in the source audit record.' }),
      el('dl', { class: 'eng-detail-grid' },
        detail('Occurred', dateTime(event.occurredAt)),
        detail('Recorded', dateTime(event.recordedAt)),
        detail('Project', project?.name || 'Unknown'),
        detail('Native project', project?.native.sourceProjectId || '—'),
        detail('Source', `${event.source.system} · ${event.source.version}`),
        detail('Adapter', event.provenance.adapter),
      ),
      el('div', { class: 'eng-section-label', text: 'EVIDENCE REFERENCES' }),
      el('div', { class: 'eng-ref-list' },
        refRow('Event ID', event.id),
        refRow('Source event ID', event.provenance.sourceEventId || 'Not supplied'),
        refRow('Transport', event.provenance.transport),
        refRow('Correlation', event.correlationId || '—'),
        refRow('Project ID', event.projectId),
      ),
      el('div', { class: 'eng-section-label', text: 'PAYLOAD' }),
      el('pre', { class: 'eng-code', text: JSON.stringify(event.payload, null, 2) }),
      el('div', { class: 'eng-boundary-box' },
        el('strong', { text: 'What this proves' }),
        el('p', { text: 'This is a persisted record of a source audit action, mapped without changing Forge. It does not establish process, network or credential visibility beyond the source.' }),
      ),
      el('div', { class: 'eng-inspector-actions' },
        el('a', { class: 'eng-text-link', href: './forge.html#projects', target: '_blank', rel: 'noopener', text: 'Open source surface ↗' }),
        button('Close', { size: 'sm', variant: 'ghost', onClick: () => { state.selectedEventId = null; render(); } }),
      ),
    ),
  );
}

function detail(label, value) {
  return el('div', { class: 'eng-detail' }, el('dt', { text: label }), el('dd', { text: value }));
}

function refRow(label, value) {
  return el('div', { class: 'eng-ref-row' },
    el('span', { text: label }),
    el('code', { text: String(value), title: String(value) }),
  );
}

/* ------------------------------------------------------------------------- */
/* Control plane                                                             */
/* ------------------------------------------------------------------------- */

function renderControl(snapshot) {
  const health = state.health;
  const audit = state.audit;
  const adapters = health?.adapters || [];
  const connected = adapters.filter((adapter) => adapter.connected);
  const diagnostics = snapshot.diagnostics || {};
  const hero = el('section', { class: 'eng-hero control-hero' },
    el('div', { class: 'eng-hero-copy' },
      el('div', { class: 'eng-eyebrow' }, 'TGG ENGINEERING // SHARED CONTRACT FLOOR'),
      el('h1', {}, 'Control plane', el('span', { text: 'Know what is connected.' })),
      el('p', { text: 'The local registry, adapter and audit boundary behind Pulse. Connected means a real read succeeded; unavailable means no reader is configured.' }),
      el('div', { class: 'eng-hero-meta' },
        chip(`${connected.length} CONNECTED`, connected.length ? 'mint' : 'outline'),
        chip(`${adapters.length - connected.length} UNAVAILABLE`, 'outline'),
        chip('LOCAL OWNER / NO AUTH', 'amber'),
      ),
    ),
    el('div', { class: 'eng-control-glyph', 'aria-hidden': 'true' },
      el('span', { text: '⌘' }),
      el('small', { text: 'CONTRACT / ADAPTER / AUDIT' }),
    ),
  );

  const adapterPanel = el('section', { class: 'eng-panel eng-adapter-panel' },
    el('div', { class: 'eng-panel-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'READ-ONLY ADAPTERS' }), el('h2', { text: 'Source health' })),
      button('Recheck', { size: 'sm', variant: 'ghost', onClick: async () => { await readStatus(); render(); } }),
    ),
    adapters.length ? el('div', { class: 'eng-adapter-grid' },
      ...adapters.map((adapter) => el('div', { class: `eng-adapter-card ${adapter.connected ? 'connected' : ''}` },
        el('div', { class: 'eng-adapter-top' },
          el('span', { class: `eng-adapter-state ${adapter.connected ? 'on' : ''}` }),
          el('strong', { text: adapter.id }),
          badge(adapter.connected ? 'CONNECTED' : 'UNAVAILABLE', adapter.connected ? 'mint' : 'outline'),
        ),
        el('p', { text: adapter.detail || 'No capability read returned.' }),
        el('div', { class: 'eng-capability-row' },
          ...Object.entries(adapter.capabilities || {})
            .filter(([, enabled]) => enabled)
            .map(([key]) => chip(key, 'outline')),
        ),
        el('small', { class: 'eng-checked', text: adapter.checkedAt ? `CHECKED ${dateTime(adapter.checkedAt)}` : 'NOT CHECKED' }),
      )),
    ) : el('div', { class: 'eng-empty compact' }, el('strong', { text: 'No adapters checked' }), 'The control plane could not run adapter health checks.'),
  );

  const registryPanel = el('section', { class: 'eng-panel' },
    el('div', { class: 'eng-panel-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'SHARED IDENTITY' }), el('h2', { text: 'Project registry' })),
      badge(`${snapshot.projects.length} PROJECTS`, 'outline'),
    ),
    snapshot.projects.length ? el('div', { class: 'eng-registry-table' },
      el('div', { class: 'eng-registry-row head' },
        el('span', { text: 'ENGINEERING PROJECT' }), el('span', { text: 'NATIVE SOURCE' }), el('span', { text: 'REVISION' }), el('span', { text: 'STATE' }),
      ),
      ...snapshot.projects.map((project) => el('div', { class: 'eng-registry-row' },
        el('span', {}, el('strong', { text: project.name }), el('code', { text: project.id })),
        el('span', {}, el('code', { text: `${project.native.sourceSystem}/${project.native.sourceProjectId}` })),
        el('span', { class: 'eng-mono', text: project.native.sourceRevision || '—' }),
        el('span', {}, badge(project.lifecycle.state.toUpperCase(), project.lifecycle.state === 'active' ? 'mint' : 'outline')),
      )),
    ) : el('div', { class: 'eng-empty compact' }, el('strong', { text: 'Registry is empty' }), 'Import a real Forge project to populate the shared identities.'),
  );

  const auditWriteFailed = Boolean(snapshot.auditError);
  const auditPanel = el('section', { class: 'eng-panel' },
    el('div', { class: 'eng-panel-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'APPEND-ONLY LOCAL AUDIT' }), el('h2', { text: 'Audit chain' })),
      auditWriteFailed
        ? badge('WRITE FAILED', 'amber')
        : audit?.ok ? badge('VERIFIED', 'mint') : badge(audit?.records ? 'CHECK FAILED' : 'EMPTY', audit?.records ? 'amber' : 'outline'),
    ),
    el('div', { class: 'eng-audit-summary' },
      el('div', {}, el('span', { text: 'RECORDS' }), el('strong', { text: String(audit?.records || 0) })),
      el('div', {}, el('span', { text: 'HEAD HASH' }), el('code', { text: hashPreview(audit?.headHash) })),
      el('div', {}, el('span', { text: 'CHAIN' }), el('strong', { text: audit?.ok ? 'Intact' : audit?.records ? 'Issue found' : 'Not started' })),
    ),
    auditWriteFailed ? el('div', { class: 'eng-warn-list' },
      el('p', { text: 'The verified chain does not include the latest Pulse import. The import audit record could not be written.' }),
      el('p', { text: snapshot.auditError }),
    ) : null,
    audit?.errors?.length ? el('div', { class: 'eng-warn-list' }, ...audit.errors.slice(0, 4).map((error) => el('p', { text: error }))) : null,
    el('div', { class: 'eng-audit-actions' },
      button('Export audit', { size: 'sm', variant: 'ghost', onClick: () => download('tgg-engineering-audit.json', workspace.exportAudit()) }),
      button('Export manifest', { size: 'sm', variant: 'ghost', onClick: async () => download('tgg-engineering-snapshot.json', await workspace.exportSnapshot()) }),
    ),
    el('p', { class: 'eng-small-note', text: 'Hash chaining proves local integrity only. It is not authenticated identity, remote immutability or tamper-proof storage.' }),
  );

  const pipelinePanel = el('section', { class: 'eng-panel' },
    el('div', { class: 'eng-panel-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'PULSE INGESTION' }), el('h2', { text: 'Last read' })),
      badge(snapshot.importResult.status?.replaceAll('_', ' ').toUpperCase() || 'NOT STARTED', 'outline'),
    ),
    el('div', { class: 'eng-read-grid' },
      readStat('Source projects', diagnostics.sourceProjects ?? '—'),
      readStat('Mapped', diagnostics.mappedProjects ?? snapshot.projects.length),
      readStat('Audit rows', diagnostics.auditEntries ?? '—'),
      readStat('Project-scoped', diagnostics.projectScopedAudit ?? '—'),
      readStat('Skipped global', diagnostics.skippedGlobal ?? '—'),
      readStat('Invalid', diagnostics.skippedInvalid ?? '—'),
    ),
    el('p', { class: 'eng-small-note', text: 'Global account, billing and admin audit rows are not attached to a project. They are counted as skipped rather than guessed into one.' }),
  );

  const permissionsPanel = el('section', { class: 'eng-panel' },
    el('div', { class: 'eng-panel-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'PERMISSIONS / POLICY' }), el('h2', { text: 'Local authority' })),
      badge('DEFAULT DENY', 'amber'),
    ),
    el('dl', { class: 'eng-policy-list' },
      policy('Actor', snapshot.owner.actor.name),
      policy('Role', snapshot.role),
      policy('Authenticated', 'No — local bootstrap'),
      policy('Actions', '15 explicit project/event/audit/product actions'),
      policy('Unknown action', 'Denied'),
      policy('Write capability', 'Pulse records only; Forge is read-only'),
    ),
    el('p', { class: 'eng-small-note', text: 'This is not a hosted identity. A production control plane must replace the local bootstrap with verified host identity and independent authorization.' }),
  );

  const boundaryPanel = el('section', { class: 'eng-panel eng-boundary-panel' },
    el('div', { class: 'eng-panel-head' },
      el('div', {}, el('div', { class: 'eng-panel-kicker', text: 'EXPLICIT LIMITS' }), el('h2', { text: 'What is not connected' })),
    ),
    el('div', { class: 'eng-boundary-grid' },
      boundary('Runtime telemetry', 'No process, network or credential collector is installed.'),
      boundary('Sentinel', 'No operational logs, metrics or traces adapter is configured.'),
      boundary('Quality Forge', 'No security test or quality-gate adapter is configured.'),
      boundary('Repository / CI', 'No live GitHub or CI connection has retrieved data.'),
      boundary('Response actions', 'No agent pause, session revoke or destination block is implemented.'),
      boundary('Hosted identity', 'The local owner is explicitly unauthenticated.'),
    ),
  );

  return el('div', { class: 'eng-stack' },
    hero,
    state.error ? renderNotice('Control plane error', state.error, 'error') : null,
    el('div', { class: 'eng-control-grid' }, adapterPanel, auditPanel),
    el('div', { class: 'eng-control-grid' }, registryPanel, pipelinePanel),
    el('div', { class: 'eng-control-grid' }, permissionsPanel, boundaryPanel),
  );
}

function readStat(label, value) {
  return el('div', { class: 'eng-read-stat' }, el('span', { text: label }), el('strong', { text: String(value) }));
}

function policy(label, value) {
  return el('div', {}, el('dt', { text: label }), el('dd', { text: value }));
}

function boundary(title, detail) {
  return el('div', { class: 'eng-boundary-item' },
    el('span', { class: 'eng-boundary-dot' }),
    el('div', {}, el('strong', { text: title }), el('p', { text: detail })),
  );
}

function renderNotice(title, message, tone = '') {
  return el('div', { class: `eng-notice ${tone}` },
    el('strong', { text: title }),
    el('span', { text: message }),
  );
}

function renderFooter() {
  return el('footer', { class: 'eng-footer' },
    el('span', { text: 'TGG ENGINEERING · PHASE B FOUNDATION' }),
    el('span', { text: 'Local-only · No deployment · No sample incidents' }),
    el('span', { text: `Read ${shortTime(new Date().toISOString())}` }),
  );
}

load();
