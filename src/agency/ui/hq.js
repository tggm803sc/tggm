/**
 * TGG AI Production Agency — Headquarters.
 *
 * Reads live agency state and the static registry. Every number on this screen
 * comes from a task, review, artifact or usage record; there are no invented
 * agents and no invented completed work.
 */
import './agency.css';
import { AGENT_LEVELS, PIPELINES, ROSTER, rosterStats, validateRoster } from '../roster.js';
import { DEPARTMENTS, EXECUTIVES } from '../departments.js';
import { FACTORY_CATALOGUE, factoryDepartments } from '../factories.js';
import { AGENT_BY_ID } from '../roster.js';
import { agencySnapshot, blockedTasks, projectSnapshot } from '../workflow.js';

const TABS = [
  { id: 'command', label: 'Command' },
  { id: 'org', label: 'Organization' },
  { id: 'departments', label: 'Departments' },
  { id: 'roster', label: 'Agent roster' },
  { id: 'projects', label: 'Projects' },
  { id: 'board', label: 'Task board' },
  { id: 'pipeline', label: 'Pipelines' },
  { id: 'assets', label: 'Asset library' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'tests', label: 'Test results' },
  { id: 'budget', label: 'Budget & usage' },
  { id: 'blocked', label: 'Blocked' },
  { id: 'audit', label: 'Audit log' },
];

const ACTIVE_STATUS = ['assigned', 'working', 'reviewing', 'waiting'];

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  });
  children.flat().forEach((child) => {
    if (child == null || child === false) return;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  });
  return node;
}

const money = (value) => `$${Number(value || 0).toFixed(2)}`;
const pct = (value) => `${Math.round(Number(value) || 0)}%`;
const short = (value, length = 120) => (String(value || '').length > length ? `${String(value).slice(0, length - 1)}…` : String(value || ''));

function chip(text, tone = '') {
  return h('span', { class: `a-chip ${tone}`, text });
}

function stat(label, value, note = '') {
  return h('div', { class: 'a-stat' }, h('em', { text: label }), h('strong', { text: String(value) }), note ? h('span', { text: note }) : null);
}

function bar(value) {
  return h('div', { class: 'a-bar', role: 'progressbar', 'aria-valuenow': String(value || 0), 'aria-valuemin': '0', 'aria-valuemax': '100' },
    h('span', { style: `width:${Math.max(0, Math.min(100, value || 0))}%` }));
}

function section(title, sub = '', ...children) {
  return h('section', { class: 'a-section' }, h('div', { class: 'a-section-head' }, h('h2', { text: title }), sub ? h('p', { text: sub }) : null), ...children);
}

function empty(text) {
  return h('p', { class: 'a-empty', text });
}

function agentStatus(state, id) {
  return state.agentStates[id]?.status || 'available';
}

function agentTasks(state, id) {
  return state.tasks.filter((task) => task.agentId === id);
}

function projectTasks(state, projectId) {
  return projectId ? state.tasks.filter((task) => task.projectId === projectId) : state.tasks;
}

export function mountAgency(root, { state, view = {}, busy = false, aiConfig = {}, message = '', onBack, onAction }) {
  const snapshot = agencySnapshot(state);
  const stats = rosterStats();
  const mode = state.execution?.mode === 'provider' ? 'provider' : 'local';
  const providerState = state.providers.find((entry) => entry.id === state.execution?.provider) || null;
  const activeLabel = mode === 'provider' ? `${providerState?.label || 'provider'} · ${providerState?.model || 'model'}` : 'local engine';
  const tab = TABS.some((entry) => entry.id === view.tab) ? view.tab : 'command';
  const selectedProjectId = view.projectId || state.projects[state.projects.length - 1]?.id || null;
  const selectedProject = state.projects.find((entry) => entry.id === selectedProjectId) || null;
  const projectView = selectedProject ? projectSnapshot(state, selectedProject.id) : null;

  const screen = h('div', { class: 'a-screen' });

  const go = (nextTab, extra = {}) => onAction('navigate', { tab: nextTab, projectId: selectedProjectId, ...extra });

  const header = h(
    'header',
    { class: 'a-header' },
    h('button', { class: 'a-btn ghost', type: 'button', text: '← Back to TGG World', onclick: onBack }),
    h(
      'div',
      { class: 'a-brand' },
      h('span', { class: 'a-mark', text: 'TGG' }),
      h('div', {}, h('strong', { text: 'AI PRODUCTION AGENCY' }), h('span', { text: `HQ · ${stats.total.toLocaleString('en-US')} agent configurations · ${stats.departments} departments` })),
    ),
    h('div', { class: 'a-header-stats' }, chip(`${snapshot.projectCount} projects`, 'mint'), chip(`${snapshot.delivered} delivered`, 'amber'), chip(`${snapshot.usage.modelCalls} model calls`, 'muted'), chip(activeLabel, mode === 'provider' ? 'amber' : 'muted'), busy ? chip('run active', 'red') : null),
  );

  const tabBar = h(
    'nav',
    { class: 'a-tabs', role: 'tablist', 'aria-label': 'Agency sections' },
    TABS.map((entry) =>
      h('button', {
        class: `a-tab ${entry.id === tab ? 'active' : ''}`,
        type: 'button',
        role: 'tab',
        'aria-selected': entry.id === tab ? 'true' : 'false',
        text: entry.label,
        onclick: () => go(entry.id),
      }),
    ),
  );

  const body = h('main', { class: 'a-body' });
  if (message) body.appendChild(h('div', { class: 'a-message', role: 'status', text: message }));

  if (tab === 'command') body.appendChild(renderCommand());
  else if (tab === 'org') body.appendChild(renderOrg());
  else if (tab === 'departments') body.appendChild(renderDepartments());
  else if (tab === 'roster') body.appendChild(renderRoster());
  else if (tab === 'projects') body.appendChild(renderProjects());
  else if (tab === 'board') body.appendChild(renderBoard());
  else if (tab === 'pipeline') body.appendChild(renderPipelines());
  else if (tab === 'assets') body.appendChild(renderAssets());
  else if (tab === 'reviews') body.appendChild(renderReviews());
  else if (tab === 'tests') body.appendChild(renderTests());
  else if (tab === 'budget') body.appendChild(renderBudget());
  else if (tab === 'blocked') body.appendChild(renderBlocked());
  else if (tab === 'audit') body.appendChild(renderAudit());

  screen.append(header, tabBar, body);
  root.appendChild(screen);

  // ------------------------------------------------------------- command ---
  function renderCommand() {
    const wrap = h('div', { class: 'a-grid' });
    const kindSelect = h(
      'select',
      { class: 'a-input', 'data-kind': true },
      [
        ...FACTORY_CATALOGUE.map((factory) => h('option', { value: factory.kind, text: factory.label })),
        h('option', { value: 'document', text: 'Document pipeline (legacy)' }),
      ],
    );
    wrap.appendChild(
      h(
        'div',
        { class: 'a-stats' },
        stat('Agent configurations', stats.total.toLocaleString('en-US'), `${stats.executives} exec · ${stats.directors} directors · ${stats.leads} leads · ${stats.specialists} specialists`),
        stat('Projects', snapshot.projectCount, `${snapshot.delivered} delivered`),
        stat('Tasks complete', `${snapshot.completed}/${snapshot.taskCount}`, `${snapshot.blocked.length} blocked`),
        stat('Active agents', snapshot.activeAgents, 'assigned, working or reviewing'),
        stat('Local engine runs', snapshot.usage.localRuns, 'real artifacts produced'),
        stat('Model calls', snapshot.usage.modelCalls, `${money(snapshot.usage.costUsd)} spent`),
      ),
    );

    wrap.appendChild(
      section(
        'Executive command',
        'Intake, staffing and delivery are real state changes. Pick a factory, and the plan assembles that factory\'s departments before assigning registered specialists.',
        h(
          'div',
          { class: 'a-exec-row' },
          EXECUTIVES.map((exec) =>
            h('div', { class: 'a-exec' }, h('span', { class: 'a-exec-icon', text: exec.icon }), h('strong', { text: exec.title }), h('p', { text: exec.mandate })),
          ),
        ),
        h(
          'div',
          { class: 'a-form' },
          h('h3', { text: 'New project intake' }),
          h('label', {}, 'Project name', h('input', { class: 'a-input', type: 'text', placeholder: 'e.g. Meridian artist onboarding kit', 'data-name': true })),
          h('label', {}, 'Project factory', kindSelect),
          h('label', {}, 'Brief', h('textarea', { class: 'a-input', rows: '3', placeholder: 'What must be delivered, for whom, and within what limits?', 'data-brief': true })),
          h(
            'div',
            { class: 'a-form-actions' },
            h('button', {
              class: 'a-btn primary',
              type: 'button',
              text: 'Create project',
              onclick: () => {
                const name = screen.querySelector('[data-name]').value;
                const brief = screen.querySelector('[data-brief]').value;
                const kind = screen.querySelector('[data-kind]').value;
                onAction('createProject', { name, brief, kind });
              },
            }),
            h('button', {
              class: 'a-btn',
              type: 'button',
              text: 'Run example project',
              onclick: () => onAction('runExample', {}),
            }),
            h('button', {
              class: 'a-btn',
              type: 'button',
              text: 'Run code example',
              onclick: () => onAction('runExample', { kind: 'code' }),
            }),
            busy ? h('button', { class: 'a-btn danger', type: 'button', text: 'Cancel active run', onclick: () => onAction('cancelRun', {}) }) : null,
            h('button', { class: 'a-btn ghost', type: 'button', text: 'Reset agency', onclick: () => onAction('reset', {}) }),
          ),
        ),
      ),
    );

    wrap.appendChild(
      section(
        'Project factories',
        'Ten reusable production templates. Each one selects its own department team, stage dependencies, file paths and delivery format.',
        h(
          'div',
          { class: 'a-project-grid' },
          FACTORY_CATALOGUE.map((factory) =>
            h(
              'article',
              { class: 'a-project-card' },
              h('div', { class: 'a-project-head' }, h('h3', { text: factory.label }), chip(factory.code ? 'runnable code' : 'production package', factory.code ? 'mint' : 'amber')),
              h('p', { class: 'a-muted', text: factory.summary }),
              h('div', { class: 'a-project-meta' }, h('span', { text: `${Object.keys(factory.stages).length} stages` }), h('span', { text: `${factoryDepartments(factory).length} departments` }), h('span', { text: factory.deliverable.split(' with ')[0] })),
              h('div', { class: 'a-card-actions' }, h('button', { class: 'a-btn small', type: 'button', text: 'Use factory', onclick: () => { kindSelect.value = factory.kind; kindSelect.focus(); } })),
            ),
          ),
        ),
      ),
    );

    wrap.appendChild(
      section(
        'Execution mode and providers',
        'Local mode computes artifacts deterministically with zero model calls. Provider mode sends each task to the configured model and requires a second model call to review it. A configured key stays in this browser and is never copied into agency state.',
        h(
          'div',
          { class: 'a-mode-row' },
          h('button', { class: `a-btn small ${mode === 'local' ? 'primary' : ''}`, type: 'button', text: 'Local deterministic', disabled: busy, onclick: () => onAction('setMode', { mode: 'local' }) }),
          h('button', { class: `a-btn small ${mode === 'provider' ? 'primary' : ''}`, type: 'button', text: 'Configured provider', disabled: busy, onclick: () => onAction('setMode', { mode: 'provider' }) }),
          chip(mode === 'provider' ? 'provider mode' : 'local mode', mode === 'provider' ? 'amber' : 'mint'),
          busy ? h('button', { class: 'a-btn small danger', type: 'button', text: 'Cancel run', onclick: () => onAction('cancelRun', {}) }) : null,
        ),
        h(
          'div',
          { class: 'a-providers' },
          state.providers.map((provider) =>
            h('div', { class: 'a-provider' }, h('strong', { text: provider.label }), chip(provider.available ? 'available' : 'not configured', provider.available ? 'mint' : 'muted'), h('p', { text: provider.note }), provider.model ? h('span', { class: 'a-fineprint', text: `model ${provider.model}` }) : null),
          ),
        ),
        renderProviderForm(),
      ),
    );

    wrap.appendChild(section('Recent activity', '', snapshot.history.length ? h('ul', { class: 'a-feed' }, snapshot.history.slice(0, 12).map((entry) => h('li', {}, h('span', { class: 'a-feed-time', text: new Date(entry.at).toLocaleTimeString() }), h('span', { text: entry.message })))) : empty('No agency activity yet. Create a project or run the example.')));
    return wrap;
  }

  function renderProviderForm() {
    const form = h(
      'div',
      { class: 'a-form a-provider-form' },
      h('h3', { text: 'Provider settings' }),
      h('p', { class: 'a-fineprint', text: aiConfig.hasKey ? 'A key is stored in this browser. Leave the key field blank to keep it.' : 'No key is stored yet. Nothing is sent anywhere until you save one and switch to provider mode.' }),
      h('label', {}, 'Provider', h('select', { class: 'a-input', 'data-provider': true }, [
        h('option', { value: 'google', text: 'Google AI Studio', selected: aiConfig.provider === 'google' ? true : null }),
        h('option', { value: 'tgg', text: 'TGG AI · OpenAI-compatible', selected: aiConfig.provider === 'tgg' ? true : null }),
      ])),
      h('label', {}, 'Model', h('input', { class: 'a-input', type: 'text', 'data-model': true, value: aiConfig.model || '' })),
      h('label', {}, 'OpenAI-compatible base URL (TGG AI)', h('input', { class: 'a-input', type: 'url', 'data-base': true, value: aiConfig.baseUrl || '', placeholder: 'https://api.example.com/v1' })),
      h('label', {}, 'Server proxy URL (optional)', h('input', { class: 'a-input', type: 'url', 'data-proxy': true, value: aiConfig.proxyUrl || '', placeholder: 'https://your-proxy.example.com/v1' })),
      h('label', {}, 'API key', h('input', { class: 'a-input', type: 'password', 'data-key': true, autocomplete: 'off', placeholder: aiConfig.hasKey ? 'Stored — leave blank to keep' : 'Paste the key' })),
      h(
        'div',
        { class: 'a-form-actions' },
        h('button', {
          class: 'a-btn primary',
          type: 'button',
          text: 'Save provider settings',
          disabled: busy,
          onclick: () => onAction('saveProvider', {
            provider: form.querySelector('[data-provider]').value,
            model: form.querySelector('[data-model]').value,
            baseUrl: form.querySelector('[data-base]').value,
            proxyUrl: form.querySelector('[data-proxy]').value,
            apiKey: form.querySelector('[data-key]').value,
          }),
        }),
        h('button', {
          class: 'a-btn ghost',
          type: 'button',
          text: 'Clear stored key',
          disabled: busy,
          onclick: () => onAction('saveProvider', { provider: form.querySelector('[data-provider]').value, clearKey: true }),
        }),
      ),
    );
    return form;
  }

  // ----------------------------------------------------------------- org ---
  function renderOrg() {
    const wrap = h('div', {});
    wrap.appendChild(
      section(
        'Executive command',
        'Seven executives own the agency mandate. Directors report into them; leads run three tracks per department.',
        h(
          'div',
          { class: 'a-org-top' },
          EXECUTIVES.map((exec) => {
            const directors = DEPARTMENTS.filter((dept) => dept.manager === exec.id);
            return h(
              'div',
              { class: 'a-org-exec' },
              h('strong', { text: exec.title }),
              h('span', { class: 'a-org-count', text: `${directors.length} director${directors.length === 1 ? '' : 's'} reporting` }),
              h('p', { text: short(exec.mandate, 110) }),
            );
          }),
        ),
      ),
    );

    const deptList = DEPARTMENTS.map((dept) => {
      const leads = ROSTER.filter((agent) => agent.level === 3 && agent.departmentId === dept.id);
      const specialists = ROSTER.filter((agent) => agent.level === 4 && agent.departmentId === dept.id);
      const manager = EXECUTIVES.find((exec) => exec.id === dept.manager);
      return h(
        'details',
        { class: 'a-org-dept' },
        h(
          'summary',
          {},
          h('span', { class: 'a-org-dept-title' }, h('strong', { text: dept.title }), h('span', { text: `${manager?.title || dept.manager} → ${dept.directorTitle}` })),
          h('span', { class: 'a-org-nums', text: `${leads.length} leads · ${specialists.length} specialists` }),
        ),
        h('p', { text: dept.mandate }),
        h('div', { class: 'a-org-teams' }, leads.map((lead) => h('div', { class: 'a-org-team' }, h('strong', { text: lead.title }), h('span', { text: lead.responsibility }), h('em', { text: `${specialists.filter((agent) => agent.managerId === lead.id).length} specialists` })))),
      );
    });
    wrap.appendChild(section('Department hierarchy', `${DEPARTMENTS.length} departments · ${stats.leads} team leads · ${stats.specialists} specialist configurations`, h('div', { class: 'a-org-list' }, deptList)));
    return wrap;
  }

  // ---------------------------------------------------------- departments ---
  function renderDepartments() {
    const grid = h(
      'div',
      { class: 'a-dept-grid' },
      DEPARTMENTS.map((dept) => {
        const specialists = ROSTER.filter((agent) => agent.level === 4 && agent.departmentId === dept.id).length;
        return h(
          'article',
          { class: 'a-dept-card' },
          h('div', { class: 'a-dept-head' }, h('span', { class: 'a-dept-icon', text: dept.icon }), h('div', {}, h('h3', { text: dept.title }), h('span', { text: `${specialists} specialists` }))),
          h('p', { text: dept.mandate }),
          h('div', { class: 'a-chips' }, dept.capabilities.map((capability) => chip(capability))),
          h('div', { class: 'a-dept-meta' }, h('span', { text: `Director: ${dept.directorTitle}` }), h('span', { text: `Outputs: ${dept.outputs.join(', ')}` })),
        );
      }),
    );
    return section('Departments', 'Every department has a mandate, capabilities, inputs, outputs and review criteria.', grid);
  }

  // --------------------------------------------------------------- roster ---
  function renderRoster() {
    const wrap = h('div', {});
    const health = validateRoster();
    wrap.appendChild(
      section(
        'Registry health',
        health.ok ? 'Every registered configuration has an owner, instructions, inputs, outputs, completion criteria and an execution limit.' : 'The registry has incomplete configurations.',
        h('div', { class: 'a-chips' }, chip(health.ok ? 'registry valid' : `${health.errors.length} issues`, health.ok ? 'mint' : 'red'), chip(`${stats.total} configurations`), chip(`${stats.departments} departments`), chip(`${stats.leads} leads`), chip(`${stats.specialists} specialists`)),
      ),
    );

    const search = h('input', { class: 'a-input', type: 'search', placeholder: 'Search by name, skill, department or id', 'aria-label': 'Search agents' });
    const level = h('select', { class: 'a-input' }, h('option', { value: '', text: 'All levels' }), AGENT_LEVELS.map((entry) => h('option', { value: String(entry.level), text: entry.label })));
    const dept = h('select', { class: 'a-input' }, h('option', { value: '', text: 'All departments' }), DEPARTMENTS.map((entry) => h('option', { value: entry.id, text: entry.title })));
    const list = h('div', { class: 'a-roster-list' });
    const detail = h('aside', { class: 'a-agent-panel' }, empty('Select an agent configuration to inspect its responsibility, instructions, inputs, outputs and completion criteria.'));

    const renderList = () => {
      const term = search.value.trim().toLowerCase();
      const filtered = ROSTER.filter((agent) => {
        if (level.value && String(agent.level) !== level.value) return false;
        if (dept.value && agent.departmentId !== dept.value) return false;
        if (!term) return true;
        return `${agent.name} ${agent.id} ${agent.departmentTitle} ${agent.capabilities.join(' ')}`.toLowerCase().includes(term);
      });
      list.innerHTML = '';
      list.appendChild(h('div', { class: 'a-roster-count', text: `${filtered.length.toLocaleString('en-US')} match${filtered.length === 1 ? '' : 'es'} · showing first 60` }));
      filtered.slice(0, 60).forEach((agent) => {
        const status = agentStatus(state, agent.id);
        list.appendChild(
          h(
            'button',
            { class: `a-agent-row ${status !== 'available' ? 'busy' : ''}`, type: 'button', onclick: () => showAgent(agent.id, detail) },
            h('span', { class: 'a-agent-name' }, h('strong', { text: agent.name }), h('span', { text: `${agent.departmentTitle} · ${agent.id}` })),
            chip(status, status === 'available' ? 'mint' : status === 'blocked' || status === 'failed' ? 'red' : 'amber'),
          ),
        );
      });
    };

    search.addEventListener('input', renderList);
    level.addEventListener('change', renderList);
    dept.addEventListener('change', renderList);
    renderList();

    wrap.appendChild(section('Agent roster', 'Search 1,107 role configurations. Status comes from real assignments, not decoration.', h('div', { class: 'a-filters' }, search, level, dept), h('div', { class: 'a-roster' }, list, detail)));
    return wrap;
  }

  function showAgent(agentId, panel) {
    const agent = AGENT_BY_ID[agentId];
    if (!agent) return;
    const runtime = state.agentStates[agentId] || { status: 'available', usage: { tasksCompleted: 0, reviewPasses: 0, modelCalls: 0, costUsd: 0 }, qualityScore: null };
    const tasks = agentTasks(state, agentId);
    panel.innerHTML = '';
    panel.append(
      h('div', { class: 'a-agent-head' }, h('h3', { text: agent.name }), chip(runtime.status, runtime.status === 'available' ? 'mint' : 'amber'), h('span', { class: 'a-agent-id', text: agent.id })),
      h('p', { class: 'a-agent-dept', text: `${agent.departmentTitle} · level ${agent.level} · reports to ${agent.reportsTo}` }),
      h('h4', { text: 'Responsibility' }),
      h('p', { text: agent.responsibility }),
      h('h4', { text: 'Instructions' }),
      h('p', { class: 'a-instructions', text: agent.instructions }),
      h('h4', { text: 'Capabilities' }),
      h('div', { class: 'a-chips' }, agent.capabilities.map((capability) => chip(capability))),
      h('h4', { text: 'Inputs and outputs' }),
      h('ul', { class: 'a-list' }, h('li', { text: `Inputs: ${agent.inputs.join(', ')}` }), h('li', { text: `Outputs: ${agent.outputs.join(', ')}` }), h('li', { text: `Format: ${agent.outputFormat}` })),
      h('h4', { text: 'Completion criteria' }),
      h('ul', { class: 'a-list' }, agent.completionCriteria.map((criterion) => h('li', { text: criterion }))),
      h('h4', { text: 'Execution limits' }),
      h('p', { text: `${agent.executionLimits.maxConcurrentTasks} concurrent task(s) · ${agent.executionLimits.maxMinutesPerTask} min per task · provider ${agent.provider} · model ${agent.model}` }),
      h('h4', { text: 'Work history' }),
      tasks.length
        ? h(
            'ul',
            { class: 'a-list' },
            tasks.slice(-10).reverse().map((task) => h('li', {}, h('span', { text: `${task.title} · ${task.status}` }), task.quality != null ? chip(`${task.quality}%`, task.quality >= 70 ? 'mint' : 'red') : null)),
          )
        : empty('No tasks assigned yet.'),
      h('p', { class: 'a-fineprint', text: `Usage: ${runtime.usage.tasksCompleted} completed · ${runtime.usage.reviewPasses} reviews · ${runtime.usage.modelCalls} model calls · ${money(runtime.usage.costUsd)}` }),
    );
  }

  // ------------------------------------------------------------- projects ---
  function renderProjects() {
    const wrap = h('div', {});
    if (!state.projects.length) {
      wrap.appendChild(section('Projects', '', empty('No projects yet. Create one on the Command tab or run the example project.')));
      return wrap;
    }
    const cards = h(
      'div',
      { class: 'a-project-grid' },
      state.projects.map((project) => {
        const viewSnapshot = projectSnapshot(state, project.id);
        return h(
          'article',
          { class: `a-project-card ${project.id === selectedProjectId ? 'selected' : ''}` },
          h('div', { class: 'a-project-head' }, h('h3', { text: project.name }), chip(project.status, project.status === 'delivered' ? 'mint' : project.status === 'blocked' ? 'red' : 'amber')),
          h('p', { class: 'a-muted', text: `${project.plan?.factory?.label || 'Document pipeline'} · ${project.client} · ${project.id}` }),
          bar(viewSnapshot.percent),
          h('div', { class: 'a-project-meta' }, h('span', { text: `${viewSnapshot.completed}/${viewSnapshot.total} tasks` }), h('span', { text: viewSnapshot.averageQuality != null ? `${viewSnapshot.averageQuality}% avg quality` : 'no results' }), h('span', { text: `${viewSnapshot.evidence} reviews` })),
          h(
            'div',
            { class: 'a-card-actions' },
            h('button', { class: 'a-btn small', type: 'button', text: 'Select', onclick: () => go('projects', { projectId: project.id }) }),
            h('button', { class: 'a-btn small primary', type: 'button', text: 'Run to delivery', disabled: busy, onclick: () => onAction('runProject', { projectId: project.id }) }),
            busy ? h('button', { class: 'a-btn small danger', type: 'button', text: 'Cancel', onclick: () => onAction('cancelRun', {}) }) : null,
          ),
        );
      }),
    );
    wrap.appendChild(section('Project dashboard', 'Each project has its own namespace; tasks and writes never cross projects.', cards));

    if (selectedProject) {
      const tasks = projectTasks(state, selectedProject.id);
      const analysis = selectedProject.plan?.analysis;
      wrap.appendChild(
        section(
          selectedProject.name,
          `${tasks.length} work packages · ${selectedProject.team?.factoryLabel || 'Document pipeline'} · namespace ${selectedProject.namespace} · status ${selectedProject.status}`,
          analysis ? h('div', { class: 'a-analysis' }, h('span', { text: `Brief: ${analysis.sentenceCount} sentences / ${analysis.wordCount} words` }), h('span', { text: `${analysis.goals.length} goals · ${analysis.constraints.length} constraints · ${analysis.deliverables.length} deliverables` })) : null,
          h('div', { class: 'a-table-wrap' }, h('table', { class: 'a-table' }, h('thead', {}, h('tr', {}, ['Task', 'Department', 'Owner', 'Status', 'Quality', 'Actions'].map((label) => h('th', { text: label })))), h('tbody', {}, tasks.map((task) => h('tr', {}, h('td', {}, h('strong', { text: task.title }), h('span', { class: 'a-cell-sub', text: task.writes.join(', ') })), h('td', { text: task.departmentId }), h('td', { text: AGENT_BY_ID[task.agentId]?.name || 'unassigned' }), h('td', {}, chip(task.status, task.status === 'completed' ? 'mint' : task.status === 'blocked' ? 'red' : 'amber')), h('td', { text: task.quality != null ? `${task.quality}%` : '—' }), h('td', {}, taskActions(task))))))),
          selectedProject.integration ? h('div', { class: 'a-evidence' }, h('h4', { text: 'Integration manifest' }), h('ul', { class: 'a-list' }, selectedProject.integration.artifacts.map((artifact) => h('li', { text: `${artifact.path} · revision ${artifact.revision} · ${artifact.quality}%` })))) : null,
          selectedProject.delivery ? h('div', { class: 'a-evidence mint' }, h('h4', { text: `Delivery record · v${selectedProject.delivery.version}` }), h('p', { text: `Delivered with ${selectedProject.delivery.evidence.length} review record(s). Rollback: ${selectedProject.delivery.rollback}` })) : null,
          h('div', { class: 'a-analysis' }, h('span', { text: `${projectView.tokens} recorded token(s)` }), h('span', { text: `${projectView.testResults.length} executed test suite(s)` }), h('span', { text: `${selectedProject.kind} · ${selectedProject.plan?.code ? 'runnable scaffold' : 'document pipeline'}` })),
          h('div', { class: 'a-card-actions' }, busy ? h('button', { class: 'a-btn danger', type: 'button', text: 'Cancel active run', onclick: () => onAction('cancelRun', {}) }) : null, h('button', { class: 'a-btn', type: 'button', text: 'Dispatch ready tasks', disabled: busy, onclick: () => onAction('dispatch', { projectId: selectedProject.id }) }), h('button', { class: 'a-btn', type: 'button', text: 'Checkpoint', onclick: () => onAction('checkpoint', { projectId: selectedProject.id }) })),
        ),
      );
    }
    return wrap;
  }

  function taskActions(task) {
    if (task.status === 'blocked' || task.status === 'failed') {
      return h('span', { class: 'a-inline' }, h('button', { class: 'a-btn small primary', type: 'button', text: 'Reassign', onclick: () => onAction('reassign', { taskId: task.id }) }), h('button', { class: 'a-btn small', type: 'button', text: 'Run', onclick: () => onAction('executeTask', { taskId: task.id }) }));
    }
    if (task.status === 'assigned') return h('button', { class: 'a-btn small', type: 'button', text: 'Run', onclick: () => onAction('executeTask', { taskId: task.id }) });
    if (task.status === 'working') return h('button', { class: 'a-btn small', type: 'button', text: 'Execute', onclick: () => onAction('executeTask', { taskId: task.id }) });
    if (task.status === 'reviewing') {
      return h(
        'span',
        { class: 'a-inline' },
        h('button', { class: 'a-btn small primary', type: 'button', text: 'Approve', onclick: () => onAction('reviewTask', { taskId: task.id, approve: true }) }),
        h('button', { class: 'a-btn small', type: 'button', text: 'Return', onclick: () => onAction('reviewTask', { taskId: task.id, approve: false, notes: 'Returned from the task board.' }) }),
      );
    }
    return h('span', { class: 'a-muted', text: task.reviews.length ? `${task.reviews.length} review(s)` : '—' });
  }

  // ---------------------------------------------------------------- board ---
  function renderBoard() {
    const tasks = projectTasks(state, selectedProjectId);
    if (!tasks.length) return section('Task board', '', empty('Select a project with work packages first.'));
    const columns = ['assigned', 'working', 'reviewing', 'completed', 'blocked'];
    const board = h(
      'div',
      { class: 'a-board' },
      columns.map((status) => {
        const items = tasks.filter((task) => (status === 'blocked' ? task.status === 'blocked' || task.status === 'failed' : task.status === status));
        return h(
          'div',
          { class: 'a-column' },
          h('div', { class: 'a-column-head' }, h('strong', { text: status }), chip(String(items.length))),
          items.length
            ? items.map((task) =>
                h(
                  'article',
                  { class: 'a-task' },
                  h('strong', { text: task.title }),
                  h('span', { class: 'a-muted', text: `${task.departmentId} · ${AGENT_BY_ID[task.agentId]?.name || 'unassigned'}` }),
                  h('span', { class: 'a-task-writes', text: task.writes.join(', ') }),
                  task.quality != null ? chip(`${task.quality}%`, task.quality >= 70 ? 'mint' : 'red') : null,
                  h('div', { class: 'a-task-actions' }, taskActions(task)),
                ),
              )
            : empty('Nothing here.'),
        );
      }),
    );
    return section('Task board', selectedProject ? `${selectedProject.name} · ${tasks.length} work packages` : '', h('div', { class: 'a-project-picker' }, state.projects.map((project) => h('button', { class: `a-btn small ${project.id === selectedProjectId ? 'primary' : ''}`, type: 'button', text: project.name, onclick: () => go('board', { projectId: project.id }) }))), board);
  }

  // ------------------------------------------------------------- pipelines ---
  function renderPipelines() {
    return section(
      'Automated production pipelines',
      'Reusable systems that run inside the workflow. Each step is a task contract, not a decorative label.',
      h(
        'div',
        { class: 'a-pipeline-grid' },
        PIPELINES.map((pipeline) =>
          h(
            'article',
            { class: 'a-pipeline' },
            h('h3', { text: pipeline.title }),
            h('ol', { class: 'a-steps' }, pipeline.steps.map((step) => h('li', { text: step }))),
            h('div', { class: 'a-chips' }, pipeline.departments.map((id) => chip(DEPARTMENTS.find((dept) => dept.id === id)?.title || id))),
            h('p', { class: 'a-muted', text: `Output: ${pipeline.output}` }),
          ),
        ),
      ),
    );
  }

  // ---------------------------------------------------------------- assets ---
  function renderAssets() {
    const artifacts = state.tasks.flatMap((task) => task.artifacts.map((artifact) => ({ ...artifact, task }))).reverse();
    if (!artifacts.length) return section('Shared asset library', '', empty('No artifacts produced yet. Execute a task or run a project.'));
    const preview = h('pre', { class: 'a-preview', text: 'Select an artifact to read it.' });
    return section(
      'Shared asset library',
      `${artifacts.length} artifact revision(s), each with the engine that produced it, its checks and — for code projects — the files it wrote.`,
      h(
        'div',
        { class: 'a-assets' },
        h(
          'div',
          { class: 'a-asset-list' },
          artifacts.slice(0, 60).map((artifact) =>
            h(
              'button',
              { class: 'a-asset-row', type: 'button', onclick: () => { preview.textContent = artifact.content; } },
              h('strong', { text: artifact.title }),
              h('span', { text: `${artifact.path} · rev ${artifact.revision} · ${artifact.engine}${artifact.files?.length ? ` · ${artifact.files.length} files` : ''}` }),
              artifact.tests ? chip(`tests ${artifact.tests.passed}/${artifact.tests.total}`, artifact.tests.ok ? 'mint' : 'red') : null,
              chip(`${artifact.quality}%`, artifact.quality >= 70 ? 'mint' : 'red'),
            ),
          ),
        ),
        preview,
      ),
    );
  }

  // --------------------------------------------------------------- reviews ---
  function renderReviews() {
    const pending = state.tasks.filter((task) => task.status === 'reviewing');
    const reviews = state.tasks.flatMap((task) => task.reviews.map((review) => ({ ...review, task }))).reverse();
    return h(
      'div',
      {},
      section('Awaiting review', `${pending.length} deliverable(s) need a different agent's decision.`, pending.length ? h('ul', { class: 'a-list' }, pending.map((task) => h('li', {}, h('strong', { text: task.title }), h('span', { class: 'a-muted', text: ` · ${task.quality}% · author ${AGENT_BY_ID[task.agentId]?.name || task.agentId}` }), h('div', { class: 'a-task-actions' }, taskActions(task))))) : empty('Nothing awaiting review.')),
      section(
        'Review record',
        `${reviews.length} decision(s) recorded.`,
        reviews.length
          ? h('ul', { class: 'a-feed' }, reviews.slice(0, 40).map((review) => h('li', {}, chip(review.approve ? 'approved' : 'returned', review.approve ? 'mint' : 'red'), h('span', { text: `${review.task.title} — ${AGENT_BY_ID[review.reviewerId]?.name || review.reviewerId}: ${review.notes}` }))))
          : empty('No reviews recorded yet.'),
      ),
    );
  }

  // ----------------------------------------------------------------- tests ---
  function renderTests() {
    const artifacts = state.tasks.flatMap((task) => task.artifacts.map((artifact) => ({ ...artifact, task })));
    const checks = artifacts.flatMap((artifact) => artifact.checks.map((check) => ({ ...check, artifact })));
    const passed = checks.filter((check) => check.pass).length;
    const suites = state.tasks.flatMap((task) => (task.testResults || []).map((result) => ({ ...result, task })));
    return h(
      'div',
      {},
      section(
        'Executed test suites',
        `${suites.length} generated suite(s) actually executed. Code projects run their own tests in an isolated JavaScript scope before review; this is not a browser or device launch.`,
        suites.length
          ? h('div', { class: 'a-table-wrap' }, h('table', { class: 'a-table' }, h('thead', {}, h('tr', {}, ['Task', 'Runner', 'Result', 'Elapsed', 'Failing case'].map((label) => h('th', { text: label })))), h('tbody', {}, suites.map((suite) => h('tr', {}, h('td', { text: suite.task.title }), h('td', { text: suite.runner }), h('td', {}, chip(`${suite.passed}/${suite.total}`, suite.ok ? 'mint' : 'red')), h('td', { text: `${suite.durationMs} ms` }), h('td', { text: suite.results.find((result) => !result.pass)?.name || '—' }))))))
          : empty('No generated suite has run yet. Create a web, app, game or backend project and run it.'),
      ),
      section(
        'Artifact checks',
        `${passed}/${checks.length} checks passed across every artifact. Model calls additionally stamp token usage and cost evidence on the artifact.`,
        checks.length
          ? h('div', { class: 'a-table-wrap' }, h('table', { class: 'a-table' }, h('thead', {}, h('tr', {}, ['Task', 'Check', 'Result', 'Detail'].map((label) => h('th', { text: label })))), h('tbody', {}, checks.slice(0, 160).map((check) => h('tr', {}, h('td', { text: check.artifact.task.title }), h('td', { text: check.label }), h('td', {}, chip(check.pass ? 'pass' : 'fail', check.pass ? 'mint' : 'red')), h('td', { text: short(check.detail, 70) }))))))
          : empty('No checks yet.'),
      ),
    );
  }

  // ---------------------------------------------------------------- budget ---
  function renderBudget() {
    const execution = state.execution || {};
    const pricing = execution.pricing || {};
    const form = h(
      'div',
      { class: 'a-form a-budget-form' },
      h('h3', { text: 'Provider execution limits' }),
      h('label', {}, 'Timeout per attempt (ms)', h('input', { class: 'a-input', type: 'number', min: '5000', max: '300000', 'data-timeout': true, value: execution.timeoutMs || 60000 })),
      h('label', {}, 'Retries after a transient failure', h('input', { class: 'a-input', type: 'number', min: '0', max: '5', 'data-retries': true, value: execution.retryAttempts ?? 2 })),
      h('label', {}, 'Model calls per run', h('input', { class: 'a-input', type: 'number', min: '1', max: '200', 'data-calls': true, value: snapshot.usage.budget.maxCallsPerRun })),
      h('label', {}, 'Global model override (blank uses the provider model)', h('input', { class: 'a-input', type: 'text', 'data-model': true, value: execution.models?.['*'] || '' })),
      h('label', {}, 'Input price per 1M tokens (USD)', h('input', { class: 'a-input', type: 'number', min: '0', step: '0.001', 'data-input-price': true, value: pricing.inputPerMTok ?? '' })),
      h('label', {}, 'Output price per 1M tokens (USD)', h('input', { class: 'a-input', type: 'number', min: '0', step: '0.001', 'data-output-price': true, value: pricing.outputPerMTok ?? '' })),
      h(
        'div',
        { class: 'a-form-actions' },
        h('button', {
          class: 'a-btn primary',
          type: 'button',
          text: 'Save execution settings',
          onclick: () => onAction('saveExecution', {
            timeoutMs: form.querySelector('[data-timeout]').value,
            retryAttempts: form.querySelector('[data-retries]').value,
            maxCallsPerRun: form.querySelector('[data-calls]').value,
            model: form.querySelector('[data-model]').value,
            inputPerMTok: form.querySelector('[data-input-price]').value,
            outputPerMTok: form.querySelector('[data-output-price]').value,
          }),
        }),
      ),
      h('p', { class: 'a-fineprint', text: pricing.inputPerMTok == null || pricing.outputPerMTok == null ? 'Cost is shown as unknown until both token prices are set or the provider returns a cost.' : 'Cost is estimated from the returned token counts and these prices.' }),
    );

    return h(
      'div',
      {},
      section(
        'Budget and AI usage',
        'Every number below comes from a recorded call. Token counts are what the provider returned; cost is provider-reported or estimated from configured prices.',
        h('div', { class: 'a-stats' }, stat('Local engine runs', snapshot.usage.localRuns), stat('Model calls', snapshot.usage.modelCalls), stat('Prompt tokens', snapshot.usage.promptTokens), stat('Completion tokens', snapshot.usage.completionTokens), stat('Recorded cost', money(snapshot.usage.costUsd)), stat('Calls with unknown cost', snapshot.usage.costUnknownCalls), stat('Provider failures', snapshot.usage.failures), stat('Call budget', snapshot.usage.budget.maxCallsPerRun), stat('Concurrency limit', snapshot.usage.budget.maxConcurrent)),
        h('h4', { text: 'This run' }),
        h('p', { text: `${snapshot.usage.run?.modelCalls || 0} model call(s) · ${(snapshot.usage.run?.promptTokens || 0) + (snapshot.usage.run?.completionTokens || 0)} token(s) · ${money(snapshot.usage.run?.costUsd || 0)}` }),
        h('h4', { text: 'By provider' }),
        h('ul', { class: 'a-list' }, Object.entries(snapshot.usage.byProvider).map(([provider, calls]) => h('li', { text: `${provider}: ${calls} call(s)` }))),
        h('h4', { text: 'By model' }),
        h('ul', { class: 'a-list' }, Object.entries(snapshot.usage.byModel || {}).map(([model, calls]) => h('li', { text: `${model}: ${calls} call(s)` }))),
        h('p', { class: 'a-fineprint', text: 'The local engine records zero model calls and zero cost; its artifacts say so. No key is written into this agency state or any audit event.' }),
      ),
      section('Execution settings', 'Limits apply per run. A cancellation aborts the in-flight request and returns the task to its owner without a stored artifact.', form),
    );
  }

  // --------------------------------------------------------------- blocked ---
  function renderBlocked() {
    const blocked = blockedTasks(state, selectedProjectId);
    const all = blockedTasks(state);
    const list = selectedProjectId ? blocked : all;
    return section(
      'Blocked-task monitor',
      `${list.length} blocked or failed task(s)${selectedProjectId ? ` in ${selectedProject?.name || selectedProjectId}` : ' across the agency'}.`,
      list.length
        ? h('ul', { class: 'a-list' }, list.map((task) => h('li', {}, h('strong', { text: task.title }), chip(task.status, 'red'), h('span', { class: 'a-muted', text: ` ${task.reason}` }), h('div', { class: 'a-muted', text: `depends on: ${task.dependsOn.join(', ') || 'nothing'}` }))))
        : empty('No blocked tasks.'),
    );
  }

  // ----------------------------------------------------------------- audit ---
  function renderAudit() {
    return section(
      'Work history and audit log',
      `${state.history.length} recorded event(s). Every state change appends here.`,
      state.history.length
        ? h('ul', { class: 'a-feed' }, [...state.history].reverse().slice(0, 120).map((entry) => h('li', {}, h('span', { class: 'a-feed-time', text: new Date(entry.at).toLocaleString() }), chip(entry.type || 'event'), h('span', { text: entry.message }))))
        : empty('No events yet.'),
      state.checkpoints.length ? h('div', {}, h('h4', { text: 'Checkpoints' }), h('ul', { class: 'a-list' }, state.checkpoints.slice(-10).reverse().map((entry) => h('li', { text: `${entry.label || entry.projectId} · ${entry.completed}/${entry.total} tasks · ${new Date(entry.at).toLocaleString()}` })))) : null,
    );
  }
}
