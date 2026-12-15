import { mountTggAssetLab } from './tgg-asset-lab.js';
import { mountChesterMap } from './tgg-chester-map.js';
import { mountSharedLotLab } from './shared-lot-lab.js';
import { mountBetaRoom } from './beta-room.js';
import {
  GAME_PHASES, GAME_DEPARTMENTS, RELEASE_GATES, calculateBudgetAllocation, buildGameFlowImportPlan,
  createRisk, createTask, createConcept, createLevelBlueprint, buildConceptPrompt, buildLevelPrompt,
  createInitialState, readGameProductionPack, summarizeGameProduction, validateProject, validateState,
} from './domain.js';
import { mountBuildDesk } from './build-desk.js';

mountBuildDesk();
mountSharedLotLab();
const betaRoom = mountBetaRoom();
mountTggAssetLab(betaRoom);
mountChesterMap();
if (window.chrome?.webview && document.querySelector('[data-native-reference]')) {
  document.querySelector('[data-browser-reference]').hidden = true;
  document.querySelector('[data-native-reference]').hidden = false;
} else {
  const toggle = document.querySelector('[data-restaurant-preview]');
  const player = document.getElementById('restaurant-preview');
  if (toggle && player) toggle.addEventListener('click', () => {
    const show = player.hidden;
    if (show) {
      const video = document.createElement('iframe');
      video.title = 'The Sims 4 restaurant gameplay reference';
      video.referrerPolicy = 'strict-origin-when-cross-origin';
      video.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
      video.allowFullscreen = true;
      video.src = 'https://www.youtube-nocookie.com/embed/Kt_JlRAzB0Q';
      player.replaceChildren(video);
    } else {
      player.replaceChildren();
    }
    player.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
    toggle.textContent = show ? 'Hide restaurant preview' : 'Show restaurant preview';
  });
}

const $ = (selector) => document.querySelector(selector);
const STORAGE_KEY = 'tgg-game-production-supervisor-v1';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}
function readState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    return validateState(parsed || createInitialState()).ok ? (parsed || createInitialState()) : createInitialState();
  } catch {
    return createInitialState();
  }
}
let state = readState();

function announce(message) {
  let node = $('#notice');
  if (!node) {
    node = document.createElement('p');
    node.id = 'notice';
    node.className = 'note';
    $('.topbar').after(node);
  }
  node.textContent = message;
}
function persist() {
  state.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    announce('Browser storage is unavailable. Export the production pack to keep a copy.');
  }
  render();
}
function options(items, selected, label) {
  return items.map((item) => '<option value="' + escapeHtml(item.value) + '"' +
    (item.value === selected ? ' selected' : '') + '>' + escapeHtml(label(item)) + '</option>').join('');
}
function render() {
  const summary = summarizeGameProduction(state);
  $('#m-total').textContent = summary.totalTasks + ' · ' + summary.doneTasks + ' done';
  $('#m-phases').textContent = summary.phasesPassed + ' / ' + summary.phaseCount;
  $('#m-concepts').textContent = summary.concepts;
  $('#m-ready').textContent = summary.releaseReadiness + '%';

  const budgetRows = calculateBudgetAllocation(state.project?.budgetUsd || 0, state.project?.scale || 'aaa');
  $('#budget-total').textContent = '$' + Number(state.project?.budgetUsd || 0).toLocaleString('en-US');
  $('#budget-rows').innerHTML = budgetRows.map((row) =>
    '<tr><td>' + escapeHtml(row.category) + '</td><td>' + row.percent + '%</td><td>$' +
    row.amountUsd.toLocaleString('en-US') + '</td></tr>').join('');

  $('#phase-list').innerHTML = GAME_PHASES.map((phase) => `
    <article class="phase-card">
      <small>PRODUCTION PHASE</small><h3>${escapeHtml(phase.name)}</h3>
      <p>${escapeHtml(phase.goal)}</p>
      <div class="deliverables"><small>DELIVERABLES</small><ul>${phase.deliverables.map((item) => '<li>' + escapeHtml(item) + '</li>').join('')}</ul></div>
      <label><input type="checkbox" data-phase="${phase.id}"${state.phaseGates[phase.id] ? ' checked' : ''}> Stage gate attested</label>
    </article>`).join('');

  $('#task-rows').innerHTML = state.tasks.map((task) => {
    const department = GAME_DEPARTMENTS.find((item) => item.id === task.department);
    const phase = GAME_PHASES.find((item) => item.id === task.phase);
    const statuses = ['Backlog', 'Ready', 'In progress', 'Blocked', 'In review', 'Done'];
    return '<tr><td><strong>' + escapeHtml(task.title) + '</strong><small>' + escapeHtml(task.definition || task.id) +
      '</small></td><td>' + escapeHtml(department?.name || task.department) + '</td><td>' +
      escapeHtml(phase?.name || task.phase) + '</td><td>' + escapeHtml(task.owner) + '</td><td><span class="tag ' +
      (task.priority === 'Critical' ? 'critical' : '') + '">' + escapeHtml(task.priority) +
      '</span></td><td><select data-task-status="' + escapeHtml(task.id) + '">' +
      statuses.map((status) => '<option' + (task.status === status ? ' selected' : '') + '>' + status + '</option>').join('') +
      '</select></td></tr>';
  }).join('') || '<tr><td colspan="6">No tasks yet. Add the first production work item.</td></tr>';

  $('#department-list').innerHTML = GAME_DEPARTMENTS.map((department) =>
    '<article class="department-card"><h3>' + escapeHtml(department.name) + '</h3><p>' +
    escapeHtml(department.focus) + '</p><small>CORE ROLES</small><p>' + department.roles.map(escapeHtml).join(' · ') + '</p></article>').join('');

  $('#concept-list').innerHTML = state.concepts.map((concept) => `
    <article class="concept-card">
      <div class="meta"><span>${escapeHtml(concept.category)}</span><small>${escapeHtml(concept.status)}</small></div>
      <h3>${escapeHtml(concept.title)}</h3><p>${escapeHtml(concept.purpose)}</p>
      <p>${escapeHtml(concept.description)}</p><small>${escapeHtml(concept.artDirection)} · ${escapeHtml(concept.platform)}</small>
      <div class="actions"><button class="button secondary" data-concept-prompt="${escapeHtml(concept.id)}">Build prompt</button>
      <button class="button secondary" data-concept-delete="${escapeHtml(concept.id)}">Delete</button></div>
    </article>`).join('') ||
    '<div class="empty">No concept briefs yet. Create an original world, character, mission, system or asset brief.</div>';

  $('#level-list').innerHTML = state.levels.map((level) => `
    <article class="level-card"><small>${escapeHtml(level.type)} · ${escapeHtml(level.location)}</small>
    <h3>${escapeHtml(level.title)}</h3><p><b>Player goal:</b> ${escapeHtml(level.goal)}</p>
    <ol>${level.beats.map((beat) => '<li>' + escapeHtml(beat) + '</li>').join('')}</ol>
    <p>${escapeHtml(level.validation)}</p><button class="button secondary" data-level-prompt="${escapeHtml(level.id)}">Build level prompt</button></article>`).join('') ||
    '<div class="empty">No level or mission blueprints yet.</div>';

  $('#risk-list').innerHTML = state.risks.map((risk) => `
    <article class="risk-card"><div class="meta"><span>${escapeHtml(risk.category)}</span>
    <span class="tag ${risk.score >= 16 ? 'critical' : risk.score >= 9 ? 'warning' : 'done'}">Risk ${risk.score}/25</span></div>
    <h3>${escapeHtml(risk.title)}</h3><p>${escapeHtml(risk.mitigation)}</p>
    <small>Owner: ${escapeHtml(risk.owner)} · ${escapeHtml(risk.status)}</small>
    <select data-risk-status="${escapeHtml(risk.id)}">${['Open', 'Mitigating', 'Accepted', 'Closed'].map((status) =>
      '<option' + (risk.status === status ? ' selected' : '') + '>' + status + '</option>').join('')}</select></article>`).join('') ||
    '<div class="empty">No risks logged yet. Record schedule, scope, technical, rights and release risks early.</div>';

  $('#gate-list').innerHTML = RELEASE_GATES.map((gate) =>
    '<label class="gate"><input type="checkbox" data-release-gate="' + gate.id + '"' +
    (state.releaseGates[gate.id] ? ' checked' : '') + '><span>' + escapeHtml(gate.label) + '</span></label>').join('');
}

function fillSelect(selector, items, label) {
  $(selector).innerHTML = items.map((item) => '<option value="' + escapeHtml(item.id) + '">' +
    escapeHtml(label(item)) + '</option>').join('');
}
fillSelect('#task-department', GAME_DEPARTMENTS, (item) => item.name);
fillSelect('#task-phase', GAME_PHASES, (item) => item.name);

const projectForm = $('#project-form');
for (const [key, value] of Object.entries(state.project || {})) {
  if (projectForm.elements[key]) projectForm.elements[key].value = value;
}
projectForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(projectForm).entries());
  data.budgetUsd = Math.max(0, Number(data.budgetUsd) || 0);
  const result = validateProject(data);
  if (!result.ok) return announce(result.issues.join(' '));
  state.project = data;
  persist();
  announce('Project profile saved locally.');
});

$('#add-task').addEventListener('click', () => $('#task-dialog').showModal());
$('#add-concept').addEventListener('click', () => $('#concept-dialog').showModal());
$('#add-level').addEventListener('click', () => $('#level-dialog').showModal());
$('#add-risk').addEventListener('click', () => $('#risk-dialog').showModal());

$('#task-form').addEventListener('submit', (event) => {
  event.preventDefault();
  state.tasks.push(createTask(Object.fromEntries(new FormData(event.currentTarget).entries())));
  persist();
  event.currentTarget.reset();
  $('#task-dialog').close();
});
$('#concept-form').addEventListener('submit', (event) => {
  event.preventDefault();
  state.concepts.push(createConcept(Object.fromEntries(new FormData(event.currentTarget).entries())));
  persist();
  event.currentTarget.reset();
  $('#concept-dialog').close();
});
$('#level-form').addEventListener('submit', (event) => {
  event.preventDefault();
  state.levels.push(createLevelBlueprint(Object.fromEntries(new FormData(event.currentTarget).entries())));
  persist();
  event.currentTarget.reset();
  $('#level-dialog').close();
});
$('#risk-form').addEventListener('submit', (event) => {
  event.preventDefault();
  state.risks.push(createRisk(Object.fromEntries(new FormData(event.currentTarget).entries())));
  persist();
  event.currentTarget.reset();
  $('#risk-dialog').close();
});

document.addEventListener('click', (event) => {
  const close = event.target.closest('[data-close]');
  if (close) {
    $('#' + close.dataset.close).close();
    return;
  }
  const promptButton = event.target.closest('[data-concept-prompt]');
  if (promptButton) {
    const concept = state.concepts.find((item) => item.id === promptButton.dataset.conceptPrompt);
    if (concept) $('#prompt-output').value = JSON.stringify(buildConceptPrompt(concept), null, 2);
    return;
  }
  const levelPromptButton = event.target.closest('[data-level-prompt]');
  if (levelPromptButton) {
    const level = state.levels.find((item) => item.id === levelPromptButton.dataset.levelPrompt);
    if (level) $('#prompt-output').value = JSON.stringify(buildLevelPrompt(level, state.project), null, 2);
    return;
  }
  const deleteButton = event.target.closest('[data-concept-delete]');
  if (deleteButton) {
    state.concepts = state.concepts.filter((item) => item.id !== deleteButton.dataset.conceptDelete);
    persist();
  }
});
document.addEventListener('change', (event) => {
  const target = event.target;
  if (target.dataset.phase) state.phaseGates[target.dataset.phase] = target.checked;
  if (target.dataset.releaseGate) state.releaseGates[target.dataset.releaseGate] = target.checked;
  if (target.dataset.taskStatus) {
    const task = state.tasks.find((item) => item.id === target.dataset.taskStatus);
    if (task) task.status = target.value;
  }
  if (target.dataset.riskStatus) {
    const risk = state.risks.find((item) => item.id === target.dataset.riskStatus);
    if (risk) risk.status = target.value;
  }
  if (target.dataset.phase || target.dataset.releaseGate || target.dataset.taskStatus || target.dataset.riskStatus) persist();
});

$('#export-prompts').addEventListener('click', () => {
  $('#prompt-output').value = JSON.stringify({ concepts: state.concepts.map(buildConceptPrompt), levels: state.levels.map((level) => buildLevelPrompt(level, state.project)) }, null, 2);
  announce('Concept prompt package prepared. Connect a real TGG Model Cloud image / 3D route to generate assets.');
});
const productionPackFile = $('#production-pack-file');
$('#import').addEventListener('click', () => productionPackFile.click());
productionPackFile.addEventListener('change', async () => {
  const file = productionPackFile.files[0];
  productionPackFile.value = '';
  if (!file) return;
  try {
    if (file.size > 10 * 1024 * 1024) throw new TypeError('The production pack exceeds 10 MB.');
    const imported = readGameProductionPack(JSON.parse(await file.text()));
    if (!window.confirm(`Replace this browser’s production board with “${imported.project.title}”? Export the current board first if you want to keep a copy.`)) return;
    const next = JSON.stringify(imported);
    localStorage.setItem(STORAGE_KEY, next);
    state = imported;
    for (const field of projectForm.elements) {
      if (field.name && Object.hasOwn(state.project, field.name)) field.value = state.project[field.name];
    }
    render();
    announce('Production pack imported.');
  } catch (error) {
    announce(error.message || 'The production pack could not be imported.');
  }
});

$('#export').addEventListener('click', () => {
  const pack = {
    schema: 'tgg.game-production-pack.v1',
    exportedAt: new Date().toISOString(),
    project: state.project,
    summary: summarizeGameProduction(state),
    phases: GAME_PHASES,
    departments: GAME_DEPARTMENTS,
    budgetAllocation: calculateBudgetAllocation(state.project?.budgetUsd || 0, state.project?.scale || 'aaa'),
    tasks: state.tasks,
    flowImportPlan: buildGameFlowImportPlan(state),
    concepts: state.concepts.map((concept) => ({ ...concept, prompt: buildConceptPrompt(concept) })),
    levels: state.levels.map((level) => ({ ...level, prompt: buildLevelPrompt(level, state.project) })),
    risks: state.risks,
    phaseGates: state.phaseGates,
    releaseGates: state.releaseGates,
    limitations: [
      'Local browser storage only; no team sync.',
      'Stage and release checkboxes are team attestations, not independent proof.',
      'No connected generative model, Unreal editor or platform certification adapter is claimed.',
    ],
  };
  const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'tgg-game-production-pack.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  announce('Production pack exported.');
});

render();
