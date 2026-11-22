import test from 'node:test';
import assert from 'node:assert/strict';

import { DEPARTMENTS, EXECUTIVES } from '../src/agency/departments.js';
import {
  AGENT_BY_ID,
  AGENT_LEVELS,
  AGENT_STATUSES,
  ROSTER,
  createRoster,
  findAgentForSkills,
  orgChart,
  rosterStats,
  validateRoster,
} from '../src/agency/roster.js';
import {
  analyseBrief,
  blockedTasks,
  checkpoint as checkpointProject,
  createAgency,
  createProject,
  dispatch,
  executeTask,
  integrateProject,
  projectSnapshot,
  reassignTask,
  reviewTask,
  runProject,
} from '../src/agency/workflow.js';
import { loadAgency, resetAgency, saveAgency, validateAgency } from '../src/agency/store.js';

const REQUIRED_DEPARTMENTS = [
  'exec-management', 'project-management', 'game-development', 'gameplay-engineering',
  'web-development', 'app-development', 'backend-engineering', 'frontend-engineering',
  'ai-development', 'automation-engineering', '3d-modeling', 'character-design', 'animation',
  'environment-art', 'world-building', 'ui-ux-design', 'graphic-design', 'brand-development',
  'music-production', 'audio-engineering', 'sound-design', 'film-production', 'video-editing',
  'cinematography', 'visual-effects', 'storytelling', 'scriptwriting', 'dialogue-design',
  'mission-design', 'level-design', 'narrative-design', 'research', 'product-development',
  'hardware-devices', 'mobile-development', 'cloud-infrastructure', 'database-engineering',
  'cybersecurity', 'quality-assurance', 'automated-testing', 'performance-engineering',
  'accessibility', 'documentation', 'marketing', 'advertising', 'social-media', 'sales',
  'business-development', 'customer-support', 'release-management',
];

const BRIEF =
  'Create an artist onboarding kit for new artists joining Studio 808. The kit must include a first-week checklist, studio etiquette, payment terms and a contacts sheet. Keep the language plain and avoid jargon. Deliver a checklist, a contacts sheet and a short guide. Do not include legal advice.';

function newProject(id = 'proj-test') {
  const state = createAgency({ now: 1 });
  const created = createProject(state, { id, name: 'Studio 808 Onboarding Kit', brief: BRIEF, kind: 'document', now: 2 });
  assert.equal(created.ok, true, created.message);
  return { state, project: created.project };
}

// ------------------------------------------------------------- registry ---

test('the registry has five levels and over a thousand real configurations', () => {
  const stats = rosterStats();
  assert.equal(stats.total, 1107);
  assert.equal(stats.executives, 7);
  assert.equal(stats.directors, 50);
  assert.equal(stats.leads, 150, 'three lead tracks per department');
  assert.equal(stats.specialists, 900, 'six specialties × three tiers × fifty departments');
  assert.equal(stats.departments, 50);
  assert.equal(AGENT_LEVELS.length, 4);
  assert.equal(ROSTER.length, stats.total);
  assert.equal(new Set(ROSTER.map((agent) => agent.id)).size, stats.total, 'agent ids are unique');
});

test('all fifty requested departments exist with a director and review criteria', () => {
  REQUIRED_DEPARTMENTS.forEach((id) => {
    const department = DEPARTMENTS.find((entry) => entry.id === id);
    assert.ok(department, `missing department ${id}`);
    assert.ok(department.mandate.length > 20, `${id} has no real mandate`);
    assert.ok(department.capabilities.length >= 3, `${id} has too few capabilities`);
    assert.ok(department.outputs.length >= 1, `${id} has no outputs`);
    assert.ok(department.reviewCriteria.length >= 1, `${id} has no review criteria`);
  });
  assert.equal(DEPARTMENTS.length, 50);
  assert.equal(EXECUTIVES.length, 7);
  assert.ok(EXECUTIVES.every((exec) => EXECUTIVES.some((other) => other.id === exec.manager) || exec.manager === null));
});

test('every agent configuration is complete and reports to a real manager', () => {
  const check = validateRoster();
  assert.deepEqual(check.errors, []);
  assert.equal(check.ok, true);
  ROSTER.forEach((agent) => {
    assert.ok(agent.responsibility.length > 20, `${agent.id} responsibility too thin`);
    assert.ok(agent.instructions.length > 60, `${agent.id} instructions too thin`);
    assert.ok(agent.inputs.length > 0 && agent.outputs.length > 0, `${agent.id} missing inputs/outputs`);
    assert.ok(agent.completionCriteria.length > 0, `${agent.id} missing completion criteria`);
    assert.ok(agent.outputFormat.length > 10, `${agent.id} missing output format`);
    assert.equal(agent.provider, 'local');
    assert.equal(agent.status, 'available');
  });
  assert.equal(createRoster().length, ROSTER.length, 'the registry is deterministic');
  const chart = orgChart();
  assert.equal(chart.children.length, 1, 'the chief executive is the root');
  assert.equal(chart.children[0].title, 'AI Chief Executive');
  assert.equal(chart.children[0].children.length, 6, 'the other six executives report to the CEO');
});

test('skill search returns a department specialist and never a duplicate reviewer', () => {
  const researcher = findAgentForSkills(['research', 'analysis'], { departmentId: 'research' });
  assert.ok(researcher);
  assert.equal(researcher.departmentId, 'research');
  assert.ok(AGENT_BY_ID[researcher.id]);
  const reviewer = findAgentForSkills(['testing', 'review'], { departmentId: 'quality-assurance', exclude: [researcher.id] });
  assert.ok(reviewer);
  assert.notEqual(reviewer.id, researcher.id);
});

// ------------------------------------------------------------- workflow ---

test('a brief becomes an ordered plan with owners and namespaced write paths', () => {
  const { state, project } = newProject();
  const tasks = state.tasks.filter((task) => task.projectId === project.id);
  assert.equal(tasks.length, 8);
  assert.deepEqual(tasks.map((task) => task.kind), ['research', 'design', 'build', 'test', 'review', 'integrate', 'docs', 'delivery']);
  assert.deepEqual(tasks.map((task) => task.dependsOn), [[], ['research'], ['design'], ['build'], ['test'], ['review'], ['integrate'], ['docs']]);
  assert.ok(tasks.every((task) => task.agentId), 'every task has an owner');
  assert.ok(tasks.every((task) => task.writes.every((path) => path.startsWith(`${project.namespace}/`))), 'writes stay in the project namespace');
  assert.ok(tasks.every((task) => task.reviewerId && task.reviewerId !== task.agentId), 'reviewer is a different agent');
  assert.equal(project.status, 'planned');
  assert.equal(project.plan.departments.length >= 4, true);
});

test('the brief analysis extracts real goals, constraints and deliverables', () => {
  const analysis = analyseBrief(BRIEF);
  assert.ok(analysis.sentenceCount >= 4);
  assert.ok(analysis.constraints.some((line) => /plain|jargon|must include/i.test(line)));
  assert.ok(analysis.deliverables.some((line) => /checklist/i.test(line)));
  assert.ok(analysis.wordCount > 20);
  assert.equal(analyseBrief('').sentenceCount, 0);
});

test('dependency order and the concurrency limit hold during dispatch', () => {
  const { state, project } = newProject();
  const first = dispatch(state, { projectId: project.id, maxConcurrent: 6 });
  assert.deepEqual(first.map((task) => task.kind), ['research'], 'only the first stage is ready');
  assert.equal(state.tasks.find((task) => task.kind === 'design').status, 'assigned');
  assert.equal(first[0].status, 'working');
  assert.equal(state.agentStates[first[0].agentId].status, 'working');

  executeTask(state, first[0].id);
  reviewTask(state, first[0].id, { approve: true });
  const second = dispatch(state, { projectId: project.id, maxConcurrent: 1 });
  assert.deepEqual(second.map((task) => task.kind), ['design']);
  assert.equal(dispatch(state, { projectId: project.id, maxConcurrent: 1 }).length, 0, 'the slot is full');
});

test('two tasks cannot write the same file at the same time', () => {
  const { state, project } = newProject();
  const tasks = state.tasks.filter((task) => task.projectId === project.id);
  const a = tasks[0];
  const b = tasks[1];
  a.dependsOn = [];
  b.dependsOn = [];
  b.writes = [...a.writes];
  const running = dispatch(state, { projectId: project.id });
  assert.equal(running.length, 1, 'the second writer is held back');
  assert.equal(running[0].id, a.id);
  assert.equal(b.status, 'assigned');
});

test('execution produces a real artifact with acceptance results and no model calls', () => {
  const { state, project } = newProject();
  const [task] = dispatch(state, { projectId: project.id });
  const result = executeTask(state, task.id);
  assert.equal(result.ok, true);
  const artifact = result.artifact;
  assert.ok(artifact.content.length > 400);
  assert.match(artifact.content, /## Acceptance results/);
  assert.match(artifact.content, new RegExp(project.namespace));
  assert.equal(artifact.quality, 100);
  assert.equal(artifact.modelCalls ?? 0, 0);
  assert.equal(state.usage.modelCalls, 0, 'the local engine does not pretend to be a model');
  assert.equal(state.usage.localRuns, 1);
  assert.equal(task.status, 'reviewing');
  assert.ok(artifact.checks.every((check) => check.pass));
});

test('review needs a different agent and returns rejected work to its owner', () => {
  const { state, project } = newProject();
  const [task] = dispatch(state, { projectId: project.id });
  executeTask(state, task.id);

  const selfReview = reviewTask(state, task.id, { reviewerId: task.agentId, approve: true });
  assert.equal(selfReview.ok, false);
  assert.match(selfReview.message, /different agent/i);

  const rejected = reviewTask(state, task.id, { approve: false, notes: 'Add the payment terms section.' });
  assert.equal(rejected.ok, false);
  assert.equal(task.status, 'assigned');
  assert.equal(task.revisions, 1);
  assert.deepEqual(task.corrections, ['Add the payment terms section.']);
  assert.equal(project.evidence.length, 0, 'rejected work is not evidence');
});

test('approved work records a review, evidence and a completed agent task', () => {
  const { state, project } = newProject();
  const [task] = dispatch(state, { projectId: project.id });
  executeTask(state, task.id);
  const approved = reviewTask(state, task.id, { approve: true });
  assert.equal(approved.ok, true);
  assert.equal(task.status, 'completed');
  assert.equal(project.evidence.length, 1);
  assert.equal(project.evidence[0].reviewer, task.reviewerId);
  assert.equal(state.agentStates[task.agentId].status, 'available');
  assert.equal(state.agentStates[task.agentId].usage.tasksCompleted, 1);
  assert.equal(task.reviews.length, 1);
});

test('a project runs from brief to reviewed, delivered evidence', () => {
  const { state, project } = newProject('proj-run');
  const result = runProject(state, 'proj-run');
  assert.equal(result.ok, true, result.message);
  assert.equal(project.status, 'delivered');
  const tasks = state.tasks.filter((task) => task.projectId === project.id);
  assert.equal(tasks.filter((task) => task.status === 'completed').length, 8);
  assert.equal(tasks.flatMap((task) => task.artifacts).length, 8, 'one artifact per stage');
  assert.equal(project.evidence.length, 8);
  assert.equal(project.integration.artifacts.length, 8);
  assert.ok(project.integration.checks.every((check) => check.pass));
  assert.equal(project.delivery.version, '0.1.0');
  assert.ok(project.delivery.rollback.includes(project.namespace));
  assert.equal(state.usage.modelCalls, 0);
  assert.equal(state.usage.localRuns, 8);
  assert.equal(blockedTasks(state, project.id).length, 0);
  assert.equal(projectSnapshot(state, project.id).percent, 100);
});

test('projects stay in separate namespaces and tasks never mix', () => {
  const state = createAgency();
  const a = createProject(state, { id: 'proj-a', name: 'A', brief: BRIEF, kind: 'document' });
  const b = createProject(state, { id: 'proj-b', name: 'B', brief: BRIEF, kind: 'web' });
  assert.equal(a.ok && b.ok, true);
  runProject(state, 'proj-a');
  const aTasks = state.tasks.filter((task) => task.projectId === 'proj-a');
  const bTasks = state.tasks.filter((task) => task.projectId === 'proj-b');
  assert.equal(aTasks.length, 8);
  assert.equal(bTasks.length, 8);
  assert.ok(aTasks.every((task) => task.id.startsWith('proj-a-')));
  assert.ok(bTasks.every((task) => task.id.startsWith('proj-b-')));
  assert.ok(bTasks.every((task) => task.writes.every((path) => path.startsWith('proj-b/'))));
  assert.equal(bTasks.filter((task) => task.status === 'completed').length, 0, 'running A did not run B');
  const blocked = integrateProject(state, 'proj-b');
  assert.equal(blocked.ok, false);
});

test('an unavailable provider halts dispatch instead of pretending to run', () => {
  const { state, project } = newProject();
  state.providers.find((entry) => entry.id === 'local').available = false;
  const ready = dispatch(state, { projectId: project.id });
  assert.equal(ready.length, 0);
  assert.equal(state.tasks.find((task) => task.kind === 'research').status, 'assigned');
  state.providers.find((entry) => entry.id === 'local').available = true;
  assert.equal(dispatch(state, { projectId: project.id }).length, 1);
});

test('blocked work can be reassigned to another matching agent', () => {
  const { state, project } = newProject();
  const task = state.tasks.find((entry) => entry.kind === 'research');
  const original = task.agentId;
  task.status = 'blocked';
  task.lastError = 'Original agent unavailable.';
  const result = reassignTask(state, task.id);
  assert.equal(result.ok, true, result.message);
  assert.notEqual(task.agentId, original);
  assert.equal(task.status, 'assigned');
  assert.equal(task.lastError, null);
  assert.ok(state.history.some((entry) => entry.type === 'task-reassigned' && entry.taskId === task.id));
});

test('an executor failure is recorded as a failure, not a completion', () => {
  const { state, project } = newProject();
  const [task] = dispatch(state, { projectId: project.id });
  const result = executeTask(state, task.id, { executor: () => { throw new Error('renderer exploded'); } });
  assert.equal(result.ok, false);
  assert.equal(task.status, 'failed');
  assert.match(task.lastError, /renderer exploded/);
  assert.equal(state.agentStates[task.agentId].status, 'blocked');
  assert.equal(project.evidence.length, 0);
  assert.equal(blockedTasks(state, project.id).length, 1);
});

test('a checkpoint records the project position without changing it', () => {
  const { state, project } = newProject();
  const [task] = dispatch(state, { projectId: project.id });
  executeTask(state, task.id);
  const checkpoint = checkpointProject(state, project.id, { label: 'After research' });
  assert.ok(checkpoint);
  assert.equal(checkpoint.completed, 0);
  assert.equal(checkpoint.total, 8);
  assert.equal(checkpoint.label, 'After research');
  assert.equal(state.checkpoints.length, 1);
  assert.equal(project.status, 'planned');
});

test('the blocked monitor names the reason instead of hiding unavailable work', () => {
  const { state, project } = newProject();
  const task = state.tasks.find((entry) => entry.kind === 'research');
  task.agentId = null;
  task.status = 'blocked';
  task.lastError = 'No agent matched research.';
  const blocked = blockedTasks(state, project.id);
  assert.equal(blocked.length, 1);
  assert.match(blocked[0].reason, /No agent matched/);
});

// ---------------------------------------------------------------- store ---

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

test('the agency persists in its own key and refuses corrupt state', () => {
  const storage = memoryStorage();
  const { state } = newProject('proj-persist');
  runProject(state, 'proj-persist');
  assert.equal(saveAgency(state, storage).ok, true);
  const loaded = loadAgency(storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.fresh, false);
  assert.equal(loaded.state.projects[0].id, 'proj-persist');
  assert.equal(loaded.state.projects[0].status, 'delivered');
  assert.equal(loaded.state.tasks.length, 8);
  assert.ok(storage.getItem('tgg-agency:hq:v1'));
  assert.equal(storage.getItem('tgg-world:saves:v1'), null, 'the agency never touches world saves');

  storage.setItem('tgg-agency:hq:v1', '{ not json');
  const corrupt = loadAgency(storage);
  assert.equal(corrupt.ok, false);
  assert.equal(corrupt.corrupt, true);
  assert.equal(corrupt.state.projects.length, 0);

  const foreign = createAgency();
  foreign.version = 99;
  assert.equal(validateAgency(foreign).ok, false);
});

test('resetting the agency clears projects but keeps the roster', () => {
  const storage = memoryStorage();
  const state = createAgency();
  createProject(state, { id: 'proj-reset', name: 'Reset', brief: BRIEF });
  saveAgency(state, storage);
  const fresh = resetAgency(storage);
  assert.equal(fresh.projects.length, 0);
  assert.equal(fresh.tasks.length, 0);
  assert.equal(ROSTER.length, 1107);
  assert.ok(AGENT_STATUSES.includes('available'));
});
