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
import { CLIENT_STAGES, clientProgress } from '../clients.js';

const TABS = [
  { id: 'command', label: 'Command' },
  { id: 'org', label: 'Organization' },
  { id: 'departments', label: 'Departments' },
  { id: 'roster', label: 'Agent roster' },
  { id: 'projects', label: 'Projects' },
  { id: 'flow', label: 'Teams & handoffs' },
  { id: 'clients', label: 'Clients' },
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

export function mountAgency(root, { state, view = {}, busy = false, aiConfig = {}, message = '', clients = null, onBack, onAction, onClientAction = () => {} }) {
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
  else if (tab === 'flow') body.appendChild(renderFlow());
  else if (tab === 'clients') body.appendChild(renderClients());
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
        stat('Handoffs', snapshot.handoffs, `${snapshot.handoffsAccepted} accepted`),
        stat('Artifacts by engine', `${snapshot.executionMix.localArtifacts} local / ${snapshot.executionMix.providerArtifacts} model`, 'tracked separately'),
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
          selectedProject.team ? h('div', { class: 'a-analysis' },
            h('span', { text: `Manager: ${selectedProject.team.managerName || 'unassigned'}` }),
            h('span', { text: `${selectedProject.team.teams?.length || 0} teams · ${selectedProject.team.agents?.length || 0} assigned roles` }),
            h('span', { text: `${projectView.handoffs.filter((handoff) => handoff.status === 'accepted').length}/${projectView.handoffs.length} handoffs accepted` }),
            h('span', { text: `${projectView.execution.localArtifacts} local · ${projectView.execution.providerArtifacts} model artifact(s)` }),
          ) : null,
          h('div', { class: 'a-table-wrap' }, h('table', { class: 'a-table' }, h('thead', {}, h('tr', {}, ['Task', 'Department', 'Owner', 'Depends on', 'Status', 'Quality', 'Actions'].map((label) => h('th', { text: label })))), h('tbody', {}, tasks.map((task) => h('tr', {}, h('td', {}, h('strong', { text: task.title }), h('span', { class: 'a-cell-sub', text: task.writes.join(', ') })), h('td', { text: task.departmentId }), h('td', {}, h('span', { text: AGENT_BY_ID[task.agentId]?.name || 'unassigned' }), h('span', { class: 'a-cell-sub', text: `review: ${AGENT_BY_ID[task.reviewerId]?.name || 'unassigned'}` })), h('td', { text: task.dependsOn.join(', ') || '—' }), h('td', {}, chip(task.status, task.status === 'completed' ? 'mint' : task.status === 'blocked' || task.status === 'failed' ? 'red' : 'amber')), h('td', { text: task.quality != null ? `${task.quality}%` : '—' }), h('td', {}, taskActions(task))))))),
          selectedProject.integration ? h('div', { class: 'a-evidence' }, h('h4', { text: 'Integration manifest' }), h('ul', { class: 'a-list' }, selectedProject.integration.artifacts.map((artifact) => h('li', { text: `${artifact.path} · revision ${artifact.revision} · ${artifact.quality}%` })))) : null,
          selectedProject.delivery ? h('div', { class: 'a-evidence mint' }, h('h4', { text: `Delivery record · v${selectedProject.delivery.version}` }), h('p', { text: `Delivered with ${selectedProject.delivery.evidence.length} review record(s). Rollback: ${selectedProject.delivery.rollback}` })) : null,
          h('div', { class: 'a-analysis' }, h('span', { text: `${projectView.tokens} recorded token(s)` }), h('span', { text: `${projectView.testResults.length} executed test suite(s)` }), h('span', { text: `${selectedProject.kind} · ${selectedProject.plan?.code ? 'runnable scaffold' : 'document pipeline'}` })),
          h('div', { class: 'a-card-actions' }, busy ? h('button', { class: 'a-btn danger', type: 'button', text: 'Cancel active run', onclick: () => onAction('cancelRun', {}) }) : null, h('button', { class: 'a-btn', type: 'button', text: 'Teams & handoffs', onclick: () => go('flow', { projectId: selectedProject.id }) }), h('button', { class: 'a-btn', type: 'button', text: 'Dispatch ready tasks', disabled: busy, onclick: () => onAction('dispatch', { projectId: selectedProject.id }) }), h('button', { class: 'a-btn', type: 'button', text: 'Checkpoint', onclick: () => onAction('checkpoint', { projectId: selectedProject.id }) }), selectedProject.status === 'cancelled' ? h('button', { class: 'a-btn primary', type: 'button', text: 'Resume project', onclick: () => onAction('resumeProject', { projectId: selectedProject.id }) }) : null, selectedProject.status !== 'delivered' && selectedProject.status !== 'cancelled' ? h('button', { class: 'a-btn ghost', type: 'button', text: 'Cancel project', onclick: () => onAction('cancelProject', { projectId: selectedProject.id }) }) : null),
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
        h('button', { class: 'a-btn small primary', type: 'button', text: 'Approve', onclick: () => onAction('reviewTask', { taskId: task.id, decision: 'approve' }) }),
        h('button', { class: 'a-btn small', type: 'button', text: 'Revision', onclick: () => onAction('reviewTask', { taskId: task.id, decision: 'request-revision', notes: 'A revision is required before this can be handed on.' }) }),
        h('button', { class: 'a-btn small danger', type: 'button', text: 'Reject', onclick: () => onAction('reviewTask', { taskId: task.id, decision: 'reject', notes: 'Rejected: the artifact does not meet the task contract.' }) }),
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

  // --------------------------------------------------------- teams/handoffs ---
  function renderFlow() {
    if (!selectedProject) return section('Teams and handoffs', '', empty('Create or select a project first.'));
    const viewSnapshot = projectView;
    const team = selectedProject.team;
    const wrap = h('div', {});
    wrap.appendChild(
      h('div', { class: 'a-project-picker' }, state.projects.map((project) => h('button', { class: `a-btn small ${project.id === selectedProjectId ? 'primary' : ''}`, type: 'button', text: project.name, onclick: () => go('flow', { projectId: project.id }) }))),
    );
    wrap.appendChild(
      section(
        `${selectedProject.name} · production team`,
        team ? `Manager ${team.managerName || 'unassigned'} · ${team.teams.length} department team(s) · ${team.agents.length} assigned roles · ${selectedProject.status}` : 'No team plan recorded for this project.',
        h('div', { class: 'a-chips' },
          chip(`${viewSnapshot.handoffs.filter((handoff) => handoff.status === 'accepted').length}/${viewSnapshot.handoffs.length} handoffs accepted`, 'mint'),
          chip(`${viewSnapshot.execution.localArtifacts} local artifact(s)`, 'muted'),
          chip(`${viewSnapshot.execution.providerArtifacts} model artifact(s) · ${viewSnapshot.execution.providerCalls} call(s)`, viewSnapshot.execution.providerCalls ? 'amber' : 'muted'),
          chip(`${viewSnapshot.execution.failures} failed task(s)`, viewSnapshot.execution.failures ? 'red' : 'muted'),
          chip(`${viewSnapshot.execution.retries} retr${viewSnapshot.execution.retries === 1 ? 'y' : 'ies'}`),
        ),
        team ? h('p', { class: 'a-fineprint', text: team.isolation }) : null,
        h('div', { class: 'a-project-grid' }, (team?.teams || []).map((entry) => h(
          'article',
          { class: 'a-project-card' },
          h('div', { class: 'a-project-head' }, h('h3', { text: entry.departmentTitle }), chip(`${entry.members.length} member(s)`)),
          h('p', { class: 'a-muted', text: `Manager: ${entry.managerName || 'unassigned'}` }),
          h('div', { class: 'a-chips' }, entry.members.map((member) => chip(member.name))),
          h('p', { class: 'a-fineprint', text: `Owns: ${entry.taskKinds.join(', ')}` }),
        ))),
      ),
    );

    const dependencyRows = viewSnapshot.dependencies.map((entry) => {
      const task = viewSnapshot.tasks.find((candidate) => candidate.id === entry.taskId);
      const inbound = viewSnapshot.handoffs.filter((handoff) => handoff.toTaskId === entry.taskId);
      return h('tr', {},
        h('td', {}, h('strong', { text: task.title }), h('span', { class: 'a-cell-sub', text: entry.kind })),
        h('td', { text: entry.dependsOn.join(', ') || 'none' }),
        h('td', {}, chip(task.status, task.status === 'completed' ? 'mint' : task.status === 'blocked' || task.status === 'failed' || task.status === 'cancelled' ? 'red' : 'amber')),
        h('td', {}, inbound.length ? inbound.map((handoff) => chip(`${handoff.artifact.path.split('/').pop()} ${handoff.status}`, handoff.status === 'accepted' ? 'mint' : handoff.status === 'rejected' ? 'red' : 'amber')) : h('span', { class: 'a-muted', text: 'none yet' })),
        h('td', { text: `${task.reviews.length} review(s)` }),
      );
    });
    wrap.appendChild(section('Dependencies and inbound handoffs', 'Each dependent task waits for its prerequisites, then receives the real artifact reference before it can start.', h('div', { class: 'a-table-wrap' }, h('table', { class: 'a-table' }, h('thead', {}, h('tr', {}, ['Task', 'Depends on', 'Status', 'Inbound handoffs', 'Reviews'].map((label) => h('th', { text: label })))), h('tbody', {}, dependencyRows)))));

    const handoffRows = viewSnapshot.handoffs.map((handoff) => h(
      'tr',
      {},
      h('td', {}, h('strong', { text: handoff.fromKind }), h('span', { class: 'a-cell-sub', text: AGENT_BY_ID[handoff.fromAgentId]?.name || handoff.fromAgentId })),
      h('td', {}, h('strong', { text: handoff.toKind }), h('span', { class: 'a-cell-sub', text: AGENT_BY_ID[handoff.toAgentId]?.name || handoff.toAgentId || 'unassigned' })),
      h('td', {}, h('span', { text: `${handoff.artifact.path} · rev ${handoff.artifact.revision}` }), h('span', { class: 'a-cell-sub', text: `${handoff.artifact.quality}% · ${handoff.artifact.files} file(s)` })),
      h('td', { text: handoff.review ? (AGENT_BY_ID[handoff.review.reviewerId]?.name || handoff.review.reviewerId) : '—' }),
      h('td', {}, chip(handoff.status, handoff.status === 'accepted' ? 'mint' : handoff.status === 'rejected' ? 'red' : 'amber')),
      h('td', { text: AGENT_BY_ID[handoff.acceptedBy]?.name || handoff.acceptedBy || '—' }),
    ));
    const handoffTable = h('div', { class: 'a-table-wrap' }, h('table', { class: 'a-table' }, h('thead', {}, h('tr', {}, ['From', 'To', 'Artifact', 'Reviewer', 'Status', 'Accepted by'].map((label) => h('th', { text: label })))), h('tbody', {}, handoffRows)));
    wrap.appendChild(section(
      'Handoff ledger',
      `${viewSnapshot.handoffs.length} recorded handoff(s). Every one names the producing agent, the receiving agent, the artifact revision and the independent review that passed it.`,
      viewSnapshot.handoffs.length ? handoffTable : empty('No handoff has been delivered yet. Complete and review a task.'),
    ));

    const reviewRows = viewSnapshot.reviews.slice().reverse().map((review) => h(
      'tr',
      {},
      h('td', { text: review.taskTitle }),
      h('td', {}, h('span', { text: AGENT_BY_ID[review.reviewerId]?.name || review.reviewerId }), h('span', { class: 'a-cell-sub', text: review.execution?.provider ? `${review.execution.provider} · ${review.execution.model}` : 'local review rule' })),
      h('td', {}, chip(review.decision || (review.approve ? 'approve' : 'request-revision'), review.approve ? 'mint' : review.decision === 'reject' ? 'red' : 'amber')),
      h('td', { text: review.artifact ? `${review.artifact.path} · rev ${review.artifact.revision}` : '—' }),
      h('td', { text: short(review.feedback || review.notes, 90) }),
    ));
    const reviewTable = h('div', { class: 'a-table-wrap' }, h('table', { class: 'a-table' }, h('thead', {}, h('tr', {}, ['Task', 'Reviewer', 'Decision', 'Artifact', 'Feedback'].map((label) => h('th', { text: label })))), h('tbody', {}, reviewRows)));
    wrap.appendChild(section(
      'Independent review history',
      `${viewSnapshot.reviews.length} decision(s). Rejections and revision requests return work to its author with the feedback kept here.`,
      viewSnapshot.reviews.length ? reviewTable : empty('No review has been recorded yet.'),
    ));

    const artifactRows = viewSnapshot.artifacts.map((artifact) => h(
      'tr',
      {},
      h('td', {}, h('strong', { text: artifact.title }), h('span', { class: 'a-cell-sub', text: `rev ${artifact.revision}` })),
      h('td', { text: artifact.path }),
      h('td', {}, chip(artifact.engine, artifact.modelCalls > 0 ? 'amber' : 'muted')),
      h('td', { text: artifact.execution ? `${artifact.execution.providerLabel || artifact.execution.provider || '—'} · ${artifact.execution.model || '—'}` : 'not applicable (local)' }),
      h('td', { text: artifact.execution ? `${artifact.execution.attempts || 1} · ${artifact.execution.latencyMs ?? '—'} ms` : '1 · local' }),
      h('td', { text: artifact.execution?.usage ? `${artifact.execution.usage.promptTokens ?? '?'} + ${artifact.execution.usage.completionTokens ?? '?'}` : '0' }),
      h('td', { text: typeof artifact.costUsd === 'number' ? money(artifact.costUsd) : 'unknown' }),
    ));
    const artifactTable = h('div', { class: 'a-table-wrap' }, h('table', { class: 'a-table' }, h('thead', {}, h('tr', {}, ['Task', 'Artifact', 'Engine', 'Provider / model', 'Attempts', 'Tokens', 'Cost'].map((label) => h('th', { text: label })))), h('tbody', {}, artifactRows)));
    wrap.appendChild(section(
      'Artifact versions and execution evidence',
      'One row per artifact revision. Engine, provider, model, attempts, latency, tokens and cost come from the execution record; a local artifact never claims a model call.',
      viewSnapshot.artifacts.length ? artifactTable : empty('No artifact has been produced yet.'),
    ));

    const blocked = viewSnapshot.blockers;
    wrap.appendChild(section(
      'Blocked work',
      `${blocked.length} task(s) are blocked, failed, unowned or holding a rejected handoff.`,
      blocked.length ? h('ul', { class: 'a-list' }, blocked.map((task) => h('li', {}, h('strong', { text: task.title }), chip(task.status, 'red'), h('span', { class: 'a-muted', text: ` ${task.reason}` }), h('div', { class: 'a-muted', text: `waiting on: ${task.waitingOn.join(', ') || 'nothing'}` })))) : empty('No blocked work in this project.'),
    ));

    if (selectedProject.status === 'cancelled') {
      wrap.appendChild(h('div', { class: 'a-card-actions' }, h('button', { class: 'a-btn primary', type: 'button', text: 'Resume this project', onclick: () => onAction('resumeProject', { projectId: selectedProject.id }) })));
    }
    return wrap;
  }

  // ------------------------------------------------------------- clients ---
  function renderClients() {
    if (!clients) return section('Client operations', 'Client records load with the agency but never write into it.', empty('Client records are not available in this session.'));
    const registry = clients;
    const selectedClientId = view.clientId || registry.clients[registry.clients.length - 1]?.id || null;
    const client = registry.clients.find((entry) => entry.id === selectedClientId) || null;
    const progress = client ? clientProgress(client) : null;
    const totals = registry.clients.reduce((accumulator, entry) => {
      const value = clientProgress(entry);
      accumulator.clients += 1;
      accumulator.outstanding += value.outstanding;
      accumulator.paid += value.paid;
      accumulator.tickets += value.ticketsOpen;
      accumulator.pendingChanges += value.pendingChanges;
      return accumulator;
    }, { clients: 0, outstanding: 0, paid: 0, tickets: 0, pendingChanges: 0 });

    const wrap = h('div', {});
    wrap.appendChild(section(
      'Client operations',
      'Intake, scope, quotes, approvals, milestones, invoices and support. Financial and external actions need an explicit authorization naming an actor. No email, message or charge is ever performed by this agency.',
      h('div', { class: 'a-stats' },
        stat('Clients', totals.clients),
        stat('Outstanding invoices', money(totals.outstanding), 'sent, not marked paid'),
        stat('Recorded as paid', money(totals.paid), 'records only, no capture'),
        stat('Open tickets', totals.tickets),
        stat('Pending changes', totals.pendingChanges),
      ),
      h('div', { class: 'a-form' },
        h('h3', { text: 'New client intake' }),
        h('label', {}, 'Client name', h('input', { class: 'a-input', type: 'text', 'data-client-name': true, placeholder: 'e.g. Crown Records' })),
        h('label', {}, 'Company', h('input', { class: 'a-input', type: 'text', 'data-client-company': true })),
        h('label', {}, 'Contact email (recorded, never used to send)', h('input', { class: 'a-input', type: 'email', 'data-client-email': true })),
        h('label', {}, 'Source', h('input', { class: 'a-input', type: 'text', 'data-client-source': true, placeholder: 'referral, inbound, event' })),
        h('label', {}, 'Linked agency project', h('select', { class: 'a-input', 'data-client-project': true }, h('option', { value: '', text: 'No linked project yet' }), state.projects.map((project) => h('option', { value: project.id, text: `${project.name} (${project.status})` })))),
        h('div', { class: 'a-form-actions' }, h('button', {
          class: 'a-btn primary',
          type: 'button',
          text: 'Create client',
          onclick: () => onClientAction('createClient', {
            name: screen.querySelector('[data-client-name]').value,
            company: screen.querySelector('[data-client-company]').value,
            email: screen.querySelector('[data-client-email]').value,
            source: screen.querySelector('[data-client-source]').value,
            projectId: screen.querySelector('[data-client-project]').value || null,
          }),
        })),
      ),
      registry.clients.length ? h('div', { class: 'a-project-picker' }, registry.clients.map((entry) => h('button', { class: `a-btn small ${entry.id === selectedClientId ? 'primary' : ''}`, type: 'button', text: `${entry.name} · ${entry.stage}`, onclick: () => onClientAction('selectClient', { clientId: entry.id }) }))) : null,
    ));

    if (!client) {
      wrap.appendChild(section('Client records', '', empty('No client yet. Create one above.')));
      return wrap;
    }

    const authActor = h('input', { class: 'a-input', type: 'text', 'data-auth-actor': true, value: 'Producer', placeholder: 'Actor name' });
    const authCheck = h('input', { type: 'checkbox', 'data-auth-check': true });
    const act = (type, extra = {}) => onClientAction(type, { clientId: client.id, actor: authActor.value, authorized: authCheck.checked, ...extra });

    wrap.appendChild(section(
      `${client.name}${client.company ? ` · ${client.company}` : ''}`,
      `${client.stage} · ${client.projectId ? `linked to ${client.projectId}` : 'no linked project'} · created ${new Date(client.createdAt).toLocaleDateString()}`,
      h('div', { class: 'a-chips' }, CLIENT_STAGES.map((stage) => chip(stage, stage === client.stage ? 'mint' : 'muted')), chip(`${progress.milestones ? progress.percent : 0}% milestones`), chip(`${progress.outstanding ? money(progress.outstanding) : '$0.00'} outstanding`), chip(`${progress.ticketsOpen} open ticket(s)`)),
      h('div', { class: 'a-form a-provider-form' },
        h('h3', { text: 'Authorization for financial and external actions' }),
        h('p', { class: 'a-fineprint', text: 'Required for quote approval, invoice sending and marking paid, change approval, delivery handoff and contacting the client. It records consent only; nothing is transmitted or charged.' }),
        h('label', {}, 'Authorizing actor', authActor),
        h('label', { class: 'a-inline' }, authCheck, ' I explicitly authorize the action I press next'),
        h('p', { class: 'a-fineprint', text: `${client.authorizations.length} authorization record(s); all with external effect: none.` }),
      ),
    ));

    wrap.appendChild(section(
      'Intake and onboarding',
      'The checklist is real state. Onboarding cannot complete without at least one item.',
      h('div', { class: 'a-form' },
        h('label', {}, 'Intake notes', h('textarea', { class: 'a-input', rows: '2', 'data-intake-notes': true }, client.intake.notes)),
        h('label', {}, 'Onboarding checklist (one per line)', h('textarea', { class: 'a-input', rows: '3', 'data-intake-checklist': true }, client.intake.checklist.join('\n'))),
        h('div', { class: 'a-form-actions' },
          h('button', { class: 'a-btn', type: 'button', text: 'Save intake', onclick: () => act('saveIntake', { notes: screen.querySelector('[data-intake-notes]').value, checklist: screen.querySelector('[data-intake-checklist]').value }) }),
          h('button', { class: 'a-btn', type: 'button', text: 'Complete onboarding', disabled: !!client.intake.completedAt, onclick: () => act('completeOnboarding') }),
        ),
        client.intake.completedAt ? h('p', { class: 'a-fineprint', text: `Onboarding completed ${new Date(client.intake.completedAt).toLocaleString()}.` }) : null,
      ),
    ));

    wrap.appendChild(section(
      'Requirements and scope',
      'Scope, non-goals and acceptance criteria are stored on the client record.',
      h('div', { class: 'a-form' },
        h('label', {}, 'Summary', h('textarea', { class: 'a-input', rows: '2', 'data-req-summary': true }, client.requirements.summary)),
        h('label', {}, 'Scope (one per line)', h('textarea', { class: 'a-input', rows: '3', 'data-req-scope': true }, client.requirements.scope.join('\n'))),
        h('label', {}, 'Non-goals (one per line)', h('textarea', { class: 'a-input', rows: '2', 'data-req-nongoals': true }, client.requirements.nonGoals.join('\n'))),
        h('label', {}, 'Acceptance checks (one per line)', h('textarea', { class: 'a-input', rows: '2', 'data-req-acceptance': true }, client.requirements.acceptance.join('\n'))),
        h('div', { class: 'a-form-actions' }, h('button', { class: 'a-btn primary', type: 'button', text: 'Save requirements', onclick: () => act('saveRequirements', { summary: screen.querySelector('[data-req-summary]').value, scope: screen.querySelector('[data-req-scope]').value, nonGoals: screen.querySelector('[data-req-nongoals]').value, acceptance: screen.querySelector('[data-req-acceptance]').value }) })),
      ),
    ));

    wrap.appendChild(section(
      'Estimates and quotes',
      'Estimates are priced from real line items. A quote is a record; approving it needs authorization and sends nothing.',
      h('div', { class: 'a-form' },
        h('label', {}, 'Line item', h('input', { class: 'a-input', type: 'text', 'data-est-label': true, placeholder: 'Design sprint' })),
        h('label', {}, 'Quantity', h('input', { class: 'a-input', type: 'number', min: '1', 'data-est-qty': true, value: '1' })),
        h('label', {}, 'Unit price', h('input', { class: 'a-input', type: 'number', min: '0', step: '0.01', 'data-est-price': true, placeholder: '750' })),
        h('label', {}, 'Contingency %', h('input', { class: 'a-input', type: 'number', min: '0', max: '100', 'data-est-contingency': true, value: '0' })),
        h('div', { class: 'a-form-actions' },
          h('button', { class: 'a-btn', type: 'button', text: 'Add estimate', onclick: () => act('addEstimate', { label: screen.querySelector('[data-est-label]').value, quantity: screen.querySelector('[data-est-qty]').value, unitPrice: screen.querySelector('[data-est-price]').value, contingencyPct: screen.querySelector('[data-est-contingency]').value }) }),
          h('button', { class: 'a-btn', type: 'button', text: 'Draft quote', onclick: () => act('createQuote', {}) }),
        ),
      ),
      client.estimates.length ? h('ul', { class: 'a-list' }, client.estimates.map((estimate) => h('li', { text: `${estimate.id} · ${estimate.currency} ${estimate.total.toFixed(2)} (subtotal ${estimate.subtotal.toFixed(2)} + ${estimate.contingency.toFixed(2)} contingency)` }))) : empty('No estimate yet.'),
      client.quotes.length ? h('ul', { class: 'a-list' }, client.quotes.map((quote) => h('li', {}, h('strong', { text: `${quote.id} · ${quote.currency} ${quote.amount.toFixed(2)}` }), chip(quote.status, quote.status === 'approved' ? 'mint' : 'amber'), quote.status === 'draft' ? h('button', { class: 'a-btn small primary', type: 'button', text: 'Approve quote (authorized)', onclick: () => act('approveQuote', { quoteId: quote.id }) }) : null))) : empty('No quote yet.'),
    ));

    wrap.appendChild(section(
      'Change requests',
      'Approving a change needs authorization because it changes scope or price. Declining needs none.',
      h('div', { class: 'a-form' },
        h('label', {}, 'Change title', h('input', { class: 'a-input', type: 'text', 'data-change-title': true })),
        h('div', { class: 'a-form-actions' }, h('button', { class: 'a-btn', type: 'button', text: 'Record change request', onclick: () => act('addChangeRequest', { title: screen.querySelector('[data-change-title]').value }) })),
      ),
      client.changeRequests.length ? h('ul', { class: 'a-list' }, client.changeRequests.map((request) => h('li', {}, h('strong', { text: request.title }), chip(request.status, request.status === 'approved' ? 'mint' : request.status === 'declined' ? 'red' : 'amber'), request.status === 'proposed' ? h('span', { class: 'a-inline' }, h('button', { class: 'a-btn small primary', type: 'button', text: 'Approve (authorized)', onclick: () => act('decideChange', { requestId: request.id, decision: 'approved' }) }), h('button', { class: 'a-btn small', type: 'button', text: 'Decline', onclick: () => act('decideChange', { requestId: request.id, decision: 'declined' }) })) : null))) : empty('No change requests.'),
    ));

    wrap.appendChild(section(
      'Milestones and progress',
      `${progress.complete}/${progress.milestones} milestone(s) complete.`,
      h('div', { class: 'a-form' },
        h('label', {}, 'Milestone title', h('input', { class: 'a-input', type: 'text', 'data-milestone-title': true })),
        h('div', { class: 'a-form-actions' }, h('button', { class: 'a-btn', type: 'button', text: 'Add milestone', onclick: () => act('addMilestone', { title: screen.querySelector('[data-milestone-title]').value }) })),
      ),
      client.milestones.length ? h('ul', { class: 'a-list' }, client.milestones.map((milestone) => h('li', {}, h('strong', { text: milestone.title }), chip(milestone.status, milestone.status === 'complete' ? 'mint' : milestone.status === 'blocked' ? 'red' : 'amber'), milestone.status !== 'complete' ? h('button', { class: 'a-btn small', type: 'button', text: 'Mark complete', onclick: () => act('updateMilestone', { milestoneId: milestone.id, status: 'complete' }) }) : null))) : empty('No milestones.'),
    ));

    wrap.appendChild(section(
      'Invoices and payment status',
      'Invoices are records. Sending and marking paid need authorization; no payment is ever captured and no message is transmitted.',
      h('div', { class: 'a-form' },
        h('label', {}, 'Amount', h('input', { class: 'a-input', type: 'number', min: '0', step: '0.01', 'data-invoice-amount': true })),
        h('label', {}, 'Due date', h('input', { class: 'a-input', type: 'date', 'data-invoice-due': true })),
        h('div', { class: 'a-form-actions' }, h('button', { class: 'a-btn', type: 'button', text: 'Record invoice', onclick: () => act('createInvoice', { amount: screen.querySelector('[data-invoice-amount]').value, dueDate: screen.querySelector('[data-invoice-due]').value }) })),
      ),
      client.invoices.length ? h('div', { class: 'a-table-wrap' }, h('table', { class: 'a-table' }, h('thead', {}, h('tr', {}, ['Number', 'Amount', 'Status', 'Due', 'Actions'].map((label) => h('th', { text: label })))), h('tbody', {}, client.invoices.map((invoice) => h('tr', {},
        h('td', { text: invoice.number }),
        h('td', { text: `${invoice.currency} ${invoice.amount.toFixed(2)}` }),
        h('td', {}, chip(invoice.status, invoice.status === 'paid' ? 'mint' : invoice.status === 'void' ? 'red' : 'amber')),
        h('td', { text: invoice.dueDate || '—' }),
        h('td', {}, h('span', { class: 'a-inline' },
          invoice.status === 'draft' ? h('button', { class: 'a-btn small primary', type: 'button', text: 'Send (authorized)', onclick: () => act('setInvoiceStatus', { invoiceId: invoice.id, status: 'sent' }) }) : null,
          invoice.status === 'sent' ? h('button', { class: 'a-btn small primary', type: 'button', text: 'Mark paid (authorized)', onclick: () => act('setInvoiceStatus', { invoiceId: invoice.id, status: 'paid' }) }) : null,
        )),
      ))))) : empty('No invoices.'),
    ));

    const delivered = state.projects.filter((project) => project.status === 'delivered');
    wrap.appendChild(section(
      'Delivery and handoff',
      'A delivery record can only quote a project the agency actually delivered. Recording it needs authorization; nothing is transmitted.',
      delivered.length ? h('div', { class: 'a-form' },
        h('label', {}, 'Delivered project', h('select', { class: 'a-input', 'data-delivery-project': true }, delivered.map((project) => h('option', { value: project.id, text: `${project.name} · v${project.delivery.version}` })))),
        h('div', { class: 'a-form-actions' }, h('button', { class: 'a-btn primary', type: 'button', text: 'Record delivery (authorized)', onclick: () => act('recordDelivery', { projectId: screen.querySelector('[data-delivery-project]').value }) })),
      ) : empty('No delivered agency project yet. Run a project to delivery first.'),
      client.deliveries.length ? h('ul', { class: 'a-list' }, client.deliveries.map((entry) => h('li', { text: `${entry.projectId} v${entry.version} · ${entry.artifacts} artifact(s) · ${entry.evidence} review(s) · recorded ${new Date(entry.recordedAt).toLocaleString()}` }))) : empty('No delivery recorded.'),
    ));

    wrap.appendChild(section(
      'Support tickets',
      `${progress.ticketsOpen} open ticket(s). Tickets are internal records; the client is never contacted automatically.`,
      h('div', { class: 'a-form' },
        h('label', {}, 'Ticket subject', h('input', { class: 'a-input', type: 'text', 'data-ticket-subject': true })),
        h('div', { class: 'a-form-actions' }, h('button', { class: 'a-btn', type: 'button', text: 'Open ticket', onclick: () => act('openTicket', { subject: screen.querySelector('[data-ticket-subject]').value }) })),
      ),
      client.tickets.length ? h('ul', { class: 'a-list' }, client.tickets.map((ticket) => h('li', {}, h('strong', { text: ticket.subject }), chip(ticket.status, ['resolved', 'closed'].includes(ticket.status) ? 'mint' : 'amber'), ['open', 'in-progress'].includes(ticket.status) ? h('button', { class: 'a-btn small', type: 'button', text: 'Resolve', onclick: () => act('updateTicket', { ticketId: ticket.id, status: 'resolved' }) }) : null))) : empty('No tickets.'),
    ));

    wrap.appendChild(section(
      'Authorization and client audit',
      `${client.authorizations.length} authorization record(s). Every financial and external action is listed here with its actor and an external effect of none.`,
      client.authorizations.length ? h('ul', { class: 'a-list' }, client.authorizations.map((entry) => h('li', { text: `${entry.action} · ${entry.actor} · ${new Date(entry.at).toLocaleString()} · effect: ${entry.externalEffect}` }))) : empty('No authorization has been granted.'),
      client.audit.length ? h('ul', { class: 'a-feed' }, client.audit.slice(-24).reverse().map((entry) => h('li', {}, h('span', { class: 'a-feed-time', text: new Date(entry.at).toLocaleTimeString() }), chip(entry.type), h('span', { text: entry.message })))) : empty('No client events yet.'),
    ));

    return wrap;
  }
}
