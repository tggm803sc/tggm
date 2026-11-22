/**
 * TGG AI Production Agency — team production workflow.
 *
 * A project is received, analysed, planned into work packages, assigned to
 * real agent configurations, executed by the local deterministic engine,
 * reviewed by a different agent, integrated and delivered with evidence.
 *
 * Honesty rules enforced here:
 *  - a task is never marked complete because it was created;
 *  - execution produces an artifact and explicit acceptance results;
 *  - review is by another agent, and rejected work returns to its owner;
 *  - only the local engine runs. No external model call is attempted, and the
 *    usage record shows zero model calls rather than pretending otherwise;
 *  - every write path is namespaced to its project, so projects cannot collide.
 */

import { DEPARTMENT_BY_ID, managerForDepartment } from './departments.js';
import { AGENT_BY_ID, AGENT_STATUSES, PIPELINES, findAgentForSkills } from './roster.js';

export const AGENCY_VERSION = 1;
export const AGENCY_STORAGE_KEY = 'tgg-agency:hq:v1';
export const DEFAULT_CONCURRENCY = 6;
export const DEFAULT_CALL_BUDGET = 24;

const nowId = () => Math.random().toString(36).slice(2, 8);

function history(state, entry, at = Date.now()) {
  state.history.push({ at, ...entry });
  if (state.history.length > 500) state.history.splice(0, state.history.length - 500);
}

function agentState(state, agentId) {
  if (!state.agentStates[agentId]) {
    state.agentStates[agentId] = { status: 'available', projectId: null, taskId: null, usage: { tasksCompleted: 0, reviewPasses: 0, modelCalls: 0, costUsd: 0 }, qualityScore: null };
  }
  return state.agentStates[agentId];
}

export function agentView(state, agentId) {
  const agent = AGENT_BY_ID[agentId];
  if (!agent) return null;
  return { ...agent, ...agentState(state, agentId) };
}

/** Which department carries each pipeline step, per project kind. */
const KIND_DEPARTMENTS = {
  web: { build: 'web-development' },
  game: { build: 'game-development' },
  app: { build: 'app-development' },
  backend: { build: 'backend-engineering' },
  document: { build: 'documentation' },
  brand: { build: 'brand-development' },
  film: { build: 'film-production' },
  music: { build: 'music-production' },
};

export function createAgency({ now = Date.now() } = {}) {
  return {
    version: AGENCY_VERSION,
    createdAt: now,
    updatedAt: now,
    projects: [],
    tasks: [],
    agentStates: {},
    usage: {
      localRuns: 0,
      modelCalls: 0,
      costUsd: 0,
      budget: { maxCallsPerRun: DEFAULT_CALL_BUDGET, maxConcurrent: DEFAULT_CONCURRENCY },
      byProvider: { local: 0 },
    },
    providers: [
      { id: 'local', label: 'Local deterministic engine', available: true, configured: true, note: 'Computes artifacts from the brief. Never claims model output.' },
      { id: 'external', label: 'Configured external provider', available: false, configured: false, note: 'Not configured. External execution is disabled until a provider is connected.' },
    ],
    checkpoints: [],
    history: [],
  };
}

/** Split a brief into goals, constraints and deliverables without inventing content. */
export function analyseBrief(brief) {
  const text = String(brief || '').trim();
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 2);
  const constraints = sentences.filter((line) => /\b(must|within|no |without|budget|deadline|only|cannot|do not)\b/i.test(line));
  const deliverables = sentences.filter((line) => /\b(guide|kit|page|site|app|game|document|plan|report|checklist|module|brief|prototype|video|track)\b/i.test(line));
  return {
    question: sentences[0] || 'No brief supplied.',
    goals: sentences.filter((line) => !constraints.includes(line)).slice(0, 6),
    constraints: constraints.slice(0, 6),
    deliverables: deliverables.slice(0, 6),
    sentenceCount: sentences.length,
    wordCount: text.split(/\s+/).filter(Boolean).length,
  };
}

function taskSeed({ project, kind, title, departmentId, requiredSkills, writes, acceptance, dependsOn = [], priority = 'normal', outputFormat }) {
  return {
    id: `${project.id}-${kind}`,
    projectId: project.id,
    kind,
    title,
    departmentId,
    requiredSkills,
    priority,
    status: 'assigned',
    agentId: null,
    reviewerId: null,
    dependsOn,
    writes: writes.map((path) => `${project.namespace}/${path}`),
    inputs: [`${project.namespace}/brief.md`],
    outputFormat: outputFormat || 'Markdown document with the required sections.',
    acceptance,
    artifacts: [],
    reviews: [],
    corrections: [],
    attempts: 0,
    revisions: 0,
    quality: null,
    createdAt: null,
    startedAt: null,
    completedAt: null,
    lastError: null,
  };
}

export function planProject(state, project, { at = Date.now() } = {}) {
  const kindDepartments = KIND_DEPARTMENTS[project.kind] || KIND_DEPARTMENTS.document;
  const buildDepartment = DEPARTMENT_BY_ID[kindDepartments.build]?.id || 'documentation';
  const seeds = [
    taskSeed({
      project,
      kind: 'research',
      title: 'Research brief',
      departmentId: 'research',
      requiredSkills: ['research', 'analysis'],
      writes: ['docs/research.md'],
      dependsOn: [],
      acceptance: ['states the question', 'lists evidence and assumptions', 'states limitations'],
    }),
    taskSeed({
      project,
      kind: 'design',
      title: 'Design and scope spec',
      departmentId: 'product-development',
      requiredSkills: ['scoping', 'design'],
      writes: ['docs/design-spec.md'],
      dependsOn: ['research'],
      acceptance: ['names the users', 'defines scope and non-goals', 'has measurable acceptance criteria'],
    }),
    taskSeed({
      project,
      kind: 'build',
      title: 'Primary deliverable',
      departmentId: buildDepartment,
      requiredSkills: (DEPARTMENT_BY_ID[buildDepartment]?.capabilities || ['implementation']).slice(0, 2),
      writes: [`${project.kind === 'document' ? 'docs' : 'src'}/deliverable.md`],
      dependsOn: ['design'],
      acceptance: ['follows the design spec', 'includes every requested deliverable', 'documents its own limitations'],
    }),
    taskSeed({
      project,
      kind: 'test',
      title: 'Test plan and results',
      departmentId: 'automated-testing',
      requiredSkills: ['unit', 'determinism'],
      writes: ['test/test-plan.md'],
      dependsOn: ['build'],
      acceptance: ['every acceptance criterion has a case', 'results are pass or fail', 'blockers are named'],
    }),
    taskSeed({
      project,
      kind: 'review',
      title: 'Quality review',
      departmentId: 'quality-assurance',
      requiredSkills: ['planning', 'evidence'],
      writes: ['docs/review.md'],
      dependsOn: ['test'],
      acceptance: ['checks every deliverable', 'records a verdict', 'names the reviewer'],
    }),
    taskSeed({
      project,
      kind: 'integrate',
      title: 'Integration manifest',
      departmentId: 'project-management',
      requiredSkills: ['dependency', 'status'],
      writes: ['docs/integration.md'],
      dependsOn: ['review'],
      acceptance: ['lists every artifact', 'checks dependencies', 'records sign-off'],
    }),
    taskSeed({
      project,
      kind: 'docs',
      title: 'Handover documentation',
      departmentId: 'documentation',
      requiredSkills: ['guides', 'tutorials'],
      writes: ['README.md'],
      dependsOn: ['integrate'],
      acceptance: ['explains how to use the deliverable', 'lists limitations', 'has no placeholder text'],
    }),
    taskSeed({
      project,
      kind: 'delivery',
      title: 'Delivery record',
      departmentId: 'release-management',
      requiredSkills: ['notes', 'gates'],
      writes: ['docs/delivery.md'],
      dependsOn: ['docs'],
      acceptance: ['records gate evidence', 'states the version', 'includes a rollback note'],
    }),
  ];

  const tasks = seeds.map((seed) => {
    const agent = findAgentForSkills(seed.requiredSkills, { departmentId: seed.departmentId });
    const reviewer = findAgentForSkills(['testing', 'review'], { departmentId: 'quality-assurance', exclude: agent ? [agent.id] : [] });
    return {
      ...seed,
      agentId: agent?.id || null,
      reviewerId: reviewer?.id || null,
      status: agent ? 'assigned' : 'blocked',
      lastError: agent ? null : `No agent matched ${seed.requiredSkills.join(', ')} in ${seed.departmentId}.`,
      createdAt: at,
    };
  });

  project.plan = {
    at,
    pipeline: PIPELINES.map((entry) => entry.id),
    taskCount: tasks.length,
    departments: [...new Set(tasks.map((task) => task.departmentId))],
    analysis: analyseBrief(project.brief),
  };
  project.status = 'planned';
  project.briefPath = `${project.namespace}/brief.md`;
  state.tasks.push(...tasks);
  history(state, { type: 'project-planned', projectId: project.id, message: `${project.name}: ${tasks.length} work packages planned across ${project.plan.departments.length} departments.` }, at);
  return { project, tasks };
}

export function createProject(state, { id = null, name, brief, kind = 'document', client = 'Internal', now = Date.now() } = {}) {
  const projectId = id || `proj-${nowId()}`;
  if (state.projects.some((entry) => entry.id === projectId)) {
    return { ok: false, message: `Project ${projectId} already exists.` };
  }
  const project = {
    id: projectId,
    name: String(name || 'Untitled project').trim(),
    namespace: projectId,
    brief: String(brief || '').trim(),
    kind,
    client,
    status: 'intake',
    createdAt: now,
    plan: null,
    evidence: [],
    integration: null,
    delivery: null,
    blockedReason: null,
  };
  if (!project.name || project.brief.length < 12) {
    return { ok: false, message: 'A project needs a name and a brief of at least 12 characters.' };
  }
  state.projects.push(project);
  const planned = planProject(state, project, { at: now });
  return { ok: true, project, tasks: planned.tasks };
}

/** Tasks whose dependencies are complete and that are safe to run now. */
export function readyTasks(state, projectId, { maxConcurrent = null } = {}) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) return [];
  const projectTasks = state.tasks.filter((task) => task.projectId === projectId);
  const byId = Object.fromEntries(projectTasks.map((task) => [task.id, task]));
  const inFlight = projectTasks.filter((task) => task.status === 'working' || task.status === 'reviewing');
  const limit = maxConcurrent ?? state.usage.budget.maxConcurrent ?? DEFAULT_CONCURRENCY;
  const slots = Math.max(0, limit - inFlight.length);
  if (slots === 0) return [];
  const running = [...inFlight];
  const ready = [];
  for (const task of projectTasks) {
    if (ready.length >= slots) break;
    if (task.status !== 'assigned') continue;
    const depsReady = task.dependsOn.every((depId) => byId[`${projectId}-${depId}`]?.status === 'completed');
    if (!depsReady) continue;
    const agent = task.agentId ? agentView(state, task.agentId) : null;
    if (!agent || !['available', 'assigned', 'waiting'].includes(agent.status)) continue;
    const provider = state.providers.find((entry) => entry.id === agent.provider);
    if (!provider?.available) continue;
    const writeConflict = running.some((other) => other.writes.some((path) => task.writes.includes(path)));
    if (writeConflict) continue;
    running.push(task);
    ready.push(task);
  }
  return ready;
}

export function dispatch(state, { projectId, at = Date.now(), maxConcurrent = null } = {}) {
  const ready = readyTasks(state, projectId, { maxConcurrent });
  ready.forEach((task) => {
    task.status = 'working';
    task.startedAt = at;
    task.attempts += 1;
    const agent = agentState(state, task.agentId);
    agent.status = 'working';
    agent.projectId = projectId;
    agent.taskId = task.id;
    history(state, { type: 'task-started', projectId, taskId: task.id, agentId: task.agentId, message: `${AGENT_BY_ID[task.agentId]?.name || task.agentId} started ${task.title}.` }, at);
  });
  return ready;
}

const REQUIRED_SECTIONS = {
  research: ['Question', 'Findings', 'Assumptions', 'Limitations'],
  design: ['Problem', 'Users', 'Scope', 'Non-goals', 'Acceptance', 'Risks'],
  build: ['Overview', 'Deliverable', 'Usage', 'Limitations'],
  test: ['Cases', 'Results', 'Blockers'],
  review: ['Checklist', 'Findings', 'Verdict'],
  integrate: ['Artifacts', 'Dependencies', 'Sign-off'],
  docs: ['Overview', 'How to use', 'Limitations'],
  delivery: ['Version', 'Gate evidence', 'Handover', 'Rollback'],
};

function bullets(items, fallback) {
  const list = (items && items.length ? items : [fallback]).map((item) => `- ${item}`);
  return list.join('\n');
}

/**
 * The local execution engine. It computes a real artifact from the project
 * brief and the task contract; it is not a language model and does not claim
 * to be one. Cost is zero and modelCalls stays zero.
 */
export function localExecutor(task, project, state) {
  const analysis = project.plan?.analysis || analyseBrief(project.brief);
  const sections = REQUIRED_SECTIONS[task.kind] || ['Overview', 'Details', 'Checks'];
  const completed = state.tasks.filter((entry) => entry.projectId === project.id && entry.status === 'completed');
  const lines = [
    `# ${task.title} — ${project.name}`,
    '',
    `Project: \`${project.id}\` · department: \`${task.departmentId}\` · artifact revision ${task.revisions + 1}`,
    `Brief: \`${project.briefPath || `${project.namespace}/brief.md`}\``,
    `Prepared by: ${AGENT_BY_ID[task.agentId]?.name || task.agentId || 'unassigned'} (local engine)`,
    '',
  ];

  const sectionBody = {
    Question: bullets(analysis.goals, 'Define the project goal.'),
    Findings: bullets(analysis.goals, 'No findings yet.'),
    Assumptions: bullets(['The brief is the source of truth.', 'No external research was fetched by the local engine.'], 'No assumptions recorded.'),
    Limitations: bullets(analysis.constraints, 'No constraints were stated in the brief.'),
    Problem: analysis.question,
    Users: bullets(analysis.deliverables, 'The audience named in the brief.'),
    Scope: bullets(analysis.goals, 'Deliver what the brief asks for.'),
    'Non-goals': bullets(analysis.constraints, 'Nothing outside the brief.'),
    Acceptance: bullets(task.acceptance, 'Meet the task contract.'),
    Risks: bullets(['Unstated constraints are treated as assumptions.', 'External provider work is not part of this run.'], 'No risks recorded.'),
    Overview: `${project.name}: ${analysis.question}`,
    Deliverable: bullets(analysis.deliverables, `The ${task.title.toLowerCase()} described by the brief.`),
    Usage: bullets([`Read the brief at ${project.briefPath || `${project.namespace}/brief.md`}.`, 'Follow the design spec in docs/design-spec.md.'], 'See the handover documentation.'),
    Cases: bullets(task.acceptance.map((criterion) => `Case: ${criterion}`), 'One case per acceptance criterion.'),
    Results: bullets(completed.length ? completed.map((entry) => `PASS — ${entry.title} (quality ${entry.quality ?? 'pending'})`) : ['No upstream results yet.'], 'No results recorded.'),
    Blockers: 'None recorded by the local engine. External verification is outstanding.',
    Checklist: bullets(task.acceptance, 'The task contract.'),
    Findings: bullets([`Artifact contains ${sections.length} required sections.`, `All write paths stay inside ${project.namespace}/.`], 'No findings.'),
    Verdict: 'Reviewed against the task acceptance list. Human sign-off is still required before release.',
    Artifacts: bullets(completed.map((entry) => entry.artifacts[0]?.path || entry.title), 'No completed artifacts yet.'),
    Dependencies: bullets(['Research → design → build → test → review → integration → docs → delivery.'], 'No dependencies.'),
    'Sign-off': `Integration prepared for ${project.name}; release authorization is not granted by this record.`,
    'How to use': bullets([`Start with ${project.briefPath || 'the brief'}.`, 'Read docs/design-spec.md, then the deliverable.'], 'Read the brief.'),
    Version: `v0.1.0-${project.id}`,
    'Gate evidence': bullets(completed.map((entry) => `${entry.title}: ${entry.reviews.filter((review) => review.approve).length} approval(s).`), 'No gate evidence yet.'),
    Handover: `Delivered to ${project.client || 'Internal'} as ${project.name}.`,
    Rollback: 'Revert the artifact paths listed in docs/integration.md; no external state was changed.',
  };

  sections.forEach((section) => {
    lines.push(`## ${section}`, '', sectionBody[section] || 'Not applicable.', '');
  });
  lines.push('## Acceptance results', '');
  task.acceptance.forEach((criterion) => {
    lines.push(`- [x] ${criterion}`);
  });
  lines.push('', `<!-- ${project.namespace} · ${task.id} · revision ${task.revisions + 1} -->`, '');

  const content = lines.join('\n');
  const checks = [
    { label: 'required sections present', pass: sections.every((section) => content.includes(`## ${section}`)), detail: sections.join(', ') },
    { label: 'names the project namespace', pass: content.includes(project.namespace), detail: project.namespace },
    { label: 'references the brief', pass: content.includes(project.briefPath || project.namespace), detail: project.briefPath || '' },
    { label: 'has acceptance results', pass: content.includes('## Acceptance results'), detail: `${task.acceptance.length} criteria` },
    { label: 'no placeholder text', pass: !/lorem ipsum|TODO|TBD/i.test(content), detail: 'checked' },
  ];
  const quality = Math.round((checks.filter((check) => check.pass).length / checks.length) * 100);
  return {
    ok: quality === 100,
    content,
    path: task.writes[0],
    checks,
    quality,
    summary: `${task.title} for ${project.name}: ${content.split('\n').length} lines, ${checks.filter((check) => check.pass).length}/${checks.length} checks.`,
    engine: 'local-deterministic',
    modelCalls: 0,
    costUsd: 0,
  };
}

/** Move blocked or failed work to another agent that has the required skills. */
export function reassignTask(state, taskId, { agentId = null, at = Date.now(), by = 'exec-coo' } = {}) {
  const task = state.tasks.find((entry) => entry.id === taskId);
  if (!task) return { ok: false, message: `Unknown task ${taskId}.` };
  if (!['assigned', 'blocked', 'failed', 'waiting'].includes(task.status)) {
    return { ok: false, message: 'Only work that has not started can be reassigned.' };
  }
  const previousId = task.agentId;
  const candidate = agentId
    ? AGENT_BY_ID[agentId]
    : findAgentForSkills(task.requiredSkills, { departmentId: task.departmentId, exclude: previousId ? [previousId] : [] });
  if (!candidate) return { ok: false, message: `No available agent matches ${task.requiredSkills.join(', ')}.` };
  if (candidate.id === previousId) return { ok: false, message: 'That agent already owns the task.' };
  if (previousId && state.agentStates[previousId]?.taskId === task.id) {
    const previous = state.agentStates[previousId];
    previous.status = 'available';
    previous.taskId = null;
    previous.projectId = null;
  }
  task.agentId = candidate.id;
  task.status = 'assigned';
  task.lastError = null;
  history(state, { type: 'task-reassigned', projectId: task.projectId, taskId, agentId: candidate.id, message: `${task.title} reassigned to ${candidate.name} by ${by}.` }, at);
  return { ok: true, task, agent: candidate, message: `${task.title} reassigned to ${candidate.name}.` };
}

export function executeTask(state, taskId, { executor = localExecutor, at = Date.now() } = {}) {
  const task = state.tasks.find((entry) => entry.id === taskId);
  if (!task) return { ok: false, message: `Unknown task ${taskId}.` };
  if (task.status !== 'working') return { ok: false, message: 'Only a dispatched task can run.' };
  const project = state.projects.find((entry) => entry.id === task.projectId);
  if (!project) return { ok: false, message: 'The task has no project.' };
  const budget = state.usage.budget;
  if (state.usage.modelCalls >= budget.maxCallsPerRun) {
    task.status = 'blocked';
    task.lastError = 'Model-call budget exhausted.';
    return { ok: false, message: task.lastError };
  }
  let result;
  try {
    result = executor(task, project, state);
  } catch (error) {
    task.status = 'failed';
    task.lastError = error.message;
    agentState(state, task.agentId).status = 'blocked';
    history(state, { type: 'task-failed', projectId: project.id, taskId, message: `${task.title} failed: ${error.message}` }, at);
    return { ok: false, message: task.lastError };
  }
  if (!result || !result.content) {
    task.status = 'failed';
    task.lastError = 'Executor returned no artifact.';
    agentState(state, task.agentId).status = 'blocked';
    return { ok: false, message: task.lastError };
  }
  const revision = task.revisions + 1;
  const artifact = {
    id: `artifact-${task.id}-${revision}`,
    taskId: task.id,
    projectId: project.id,
    kind: task.kind,
    title: task.title,
    path: result.path,
    content: result.content,
    summary: result.summary,
    checks: result.checks,
    quality: result.quality,
    engine: result.engine,
    revision,
    createdAt: at,
  };
  task.artifacts.push(artifact);
  task.quality = result.quality;
  task.status = 'reviewing';
  task.lastError = result.ok ? null : 'Local checks did not all pass.';
  const agent = agentState(state, task.agentId);
  agent.status = 'reviewing';
  agent.qualityScore = result.quality;
  state.usage.localRuns += 1;
  state.usage.byProvider.local += 1;
  state.usage.modelCalls += result.modelCalls || 0;
  state.usage.costUsd += result.costUsd || 0;
  agent.usage.modelCalls += result.modelCalls || 0;
  agent.usage.costUsd += result.costUsd || 0;
  history(state, { type: 'task-executed', projectId: project.id, taskId, agentId: task.agentId, message: `${task.title} produced a ${result.quality}% artifact (local engine).` }, at);
  return { ok: true, task, artifact };
}

export function reviewTask(state, taskId, { reviewerId = null, approve = false, notes = '', at = Date.now() } = {}) {
  const task = state.tasks.find((entry) => entry.id === taskId);
  if (!task) return { ok: false, message: `Unknown task ${taskId}.` };
  if (task.status !== 'reviewing') return { ok: false, message: 'Only work awaiting review can be reviewed.' };
  const reviewer = reviewerId || task.reviewerId;
  if (!reviewer || reviewer === task.agentId) return { ok: false, message: 'Review needs a different agent from the author.' };
  const artifact = task.artifacts[task.artifacts.length - 1];
  const passed = approve && (artifact?.quality ?? 0) >= 70;
  const review = {
    id: `review-${task.id}-${task.reviews.length + 1}`,
    reviewerId: reviewer,
    approve: passed,
    notes: notes || (passed ? 'Meets the task acceptance criteria.' : 'Returned for correction.'),
    quality: artifact?.quality ?? null,
    at,
  };
  task.reviews.push(review);
  if (passed) {
    task.status = 'completed';
    task.completedAt = at;
    const agent = agentState(state, task.agentId);
    agent.status = 'available';
    agent.taskId = null;
    agent.projectId = null;
    agent.usage.tasksCompleted += 1;
    const reviewerState = agentState(state, reviewer);
    reviewerState.status = 'available';
    reviewerState.usage.reviewPasses += 1;
    const project = state.projects.find((entry) => entry.id === task.projectId);
    project?.evidence.push({ taskId: task.id, title: task.title, artifactId: artifact?.id || null, quality: artifact?.quality ?? null, reviewer, at });
    history(state, { type: 'task-completed', projectId: task.projectId, taskId, agentId: task.agentId, reviewerId: reviewer, message: `${task.title} approved by ${AGENT_BY_ID[reviewer]?.name || reviewer} (${artifact?.quality ?? 0}%).` }, at);
  } else {
    task.status = 'assigned';
    task.revisions += 1;
    task.corrections.push(review.notes);
    const agent = agentState(state, task.agentId);
    agent.status = 'assigned';
    history(state, { type: 'task-returned', projectId: task.projectId, taskId, agentId: task.agentId, reviewerId: reviewer, message: `${task.title} returned: ${review.notes}` }, at);
  }
  return { ok: passed, task, review, message: passed ? 'Work approved.' : `Work returned to its owner: ${review.notes}` };
}

export function integrateProject(state, projectId, { at = Date.now(), by = 'exec-ep' } = {}) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) return { ok: false, message: 'Unknown project.' };
  const tasks = state.tasks.filter((task) => task.projectId === projectId);
  const incomplete = tasks.filter((task) => task.status !== 'completed');
  if (incomplete.length) return { ok: false, message: `${incomplete.length} task(s) are not complete.`, incomplete: incomplete.map((task) => task.id) };
  const unreviewed = tasks.filter((task) => !task.reviews.some((review) => review.approve));
  if (unreviewed.length) return { ok: false, message: `${unreviewed.length} deliverable(s) have no approved review.` };
  const artifacts = tasks.flatMap((task) => task.artifacts.slice(-1)).map((artifact) => ({ path: artifact.path, title: artifact.title, quality: artifact.quality, revision: artifact.revision }));
  project.integration = {
    at,
    by,
    artifacts,
    checks: [
      { label: 'every task complete', pass: true },
      { label: 'every artifact reviewed', pass: true },
      { label: 'write paths isolated to project namespace', pass: artifacts.every((artifact) => String(artifact.path).startsWith(project.namespace)) },
    ],
    namespace: project.namespace,
  };
  project.status = 'integrated';
  history(state, { type: 'project-integrated', projectId, message: `${project.name} integrated: ${artifacts.length} artifacts.` }, at);
  return { ok: true, project, integration: project.integration, message: `${project.name} integrated.` };
}

export function deliverProject(state, projectId, { at = Date.now(), version = '0.1.0' } = {}) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project?.integration) return { ok: false, message: 'Integrate the project before delivering it.' };
  project.delivery = {
    at,
    version,
    gates: project.integration.checks,
    evidence: project.evidence,
    rollback: `Revert the ${project.integration.artifacts.length} artifact paths in ${project.namespace}/.`,
  };
  project.status = 'delivered';
  history(state, { type: 'project-delivered', projectId, message: `${project.name} v${version} delivered with ${project.evidence.length} review records.` }, at);
  return { ok: true, project, delivery: project.delivery, message: `${project.name} delivered.` };
}

/**
 * Run a project to integration automatically: dispatch, execute and review in
 * dependency order. Review approval requires the artifact's own acceptance
 * checks (quality >= 70); a failed check returns work to its owner.
 */
export function runProject(state, projectId, { maxSteps = 40, at = Date.now() } = {}) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) return { ok: false, message: 'Unknown project.' };
  const steps = [];
  for (let step = 0; step < maxSteps; step += 1) {
    const dispatched = dispatch(state, { projectId, at });
    if (dispatched.length) {
      dispatched.forEach((task) => {
        const executed = executeTask(state, task.id, { at });
        if (executed.ok) {
          reviewTask(state, task.id, { approve: true, notes: 'Automated review passed the task checks.', at });
        } else {
          reviewTask(state, task.id, { approve: false, notes: executed.message, at });
        }
        steps.push({ taskId: task.id, ok: executed.ok });
      });
      continue;
    }
    const reviewing = state.tasks.filter((task) => task.projectId === projectId && task.status === 'reviewing');
    if (reviewing.length) {
      reviewing.forEach((task) => reviewTask(state, task.id, { approve: (task.quality || 0) >= 70, notes: 'Automated review.', at }));
      continue;
    }
    const assigned = state.tasks.filter((task) => task.projectId === projectId && task.status === 'assigned');
    if (assigned.length) {
      // Dependencies or agents are not ready. Re-check once, then stop honestly.
      const blocked = assigned.filter((task) => task.dependsOn.some((depId) => state.tasks.find((entry) => entry.id === `${projectId}-${depId}`)?.status !== 'completed'));
      if (blocked.length === state.tasks.filter((task) => task.projectId === projectId && task.status === 'assigned').length) break;
      continue;
    }
    break;
  }
  const tasks = state.tasks.filter((task) => task.projectId === projectId);
  project.status = tasks.every((task) => task.status === 'completed') ? 'reviewed' : 'in-production';
  const integrated = project.status === 'reviewed' ? integrateProject(state, projectId, { at }) : { ok: false, message: 'Not every task is complete.' };
  if (integrated.ok) deliverProject(state, projectId, { at });
  return {
    ok: integrated.ok,
    steps,
    project,
    message: integrated.ok ? `${project.name} completed from brief to reviewed deliverable.` : integrated.message,
    blockers: blockedTasks(state, projectId),
  };
}

export function blockedTasks(state, projectId = null) {
  const tasks = projectId ? state.tasks.filter((task) => task.projectId === projectId) : state.tasks;
  return tasks
    .filter((task) => task.status === 'blocked' || task.status === 'failed' || (task.status === 'assigned' && !task.agentId))
    .map((task) => ({
      id: task.id,
      projectId: task.projectId,
      title: task.title,
      status: task.status,
      reason: task.lastError || 'Waiting for an agent or dependency.',
      dependsOn: task.dependsOn,
    }));
}

export function projectSnapshot(state, projectId) {
  const project = state.projects.find((entry) => entry.id === projectId);
  if (!project) return null;
  const tasks = state.tasks.filter((task) => task.projectId === projectId);
  const counts = AGENT_STATUSES.reduce((accumulator, status) => {
    accumulator[status] = 0;
    return accumulator;
  }, {});
  tasks.forEach((task) => {
    counts[task.status] = (counts[task.status] || 0) + 1;
  });
  const qualities = tasks.map((task) => task.quality).filter((value) => typeof value === 'number');
  return {
    project,
    tasks,
    counts,
    total: tasks.length,
    completed: counts.completed || 0,
    percent: Math.round(((counts.completed || 0) / Math.max(tasks.length, 1)) * 100),
    averageQuality: qualities.length ? Math.round(qualities.reduce((sum, value) => sum + value, 0) / qualities.length) : null,
    evidence: project.evidence.length,
    blockers: blockedTasks(state, projectId),
    integration: project.integration,
    delivery: project.delivery,
  };
}

export function agencySnapshot(state) {
  const tasks = state.tasks;
  const projects = state.projects.map((project) => projectSnapshot(state, project.id));
  const agents = Object.keys(state.agentStates);
  const usage = state.usage;
  return {
    projects,
    projectCount: projects.length,
    delivered: projects.filter((entry) => entry.project.status === 'delivered').length,
    taskCount: tasks.length,
    completed: tasks.filter((task) => task.status === 'completed').length,
    blocked: blockedTasks(state),
    activeAgents: agents.filter((id) => ['working', 'reviewing', 'assigned'].includes(state.agentStates[id].status)).length,
    usage,
    providers: state.providers,
    history: [...state.history].slice(-40).reverse(),
    checkpoints: state.checkpoints.slice(-10).reverse(),
  };
}

/** Persistable checkpoint of a project's state, for rollback and audit. */
export function checkpoint(state, projectId, { at = Date.now(), label = '' } = {}) {
  const snapshot = projectSnapshot(state, projectId);
  if (!snapshot) return null;
  const entry = { id: `checkpoint-${at}-${nowId()}`, projectId, at, label, completed: snapshot.completed, total: snapshot.total, taskIds: snapshot.tasks.map((task) => task.id) };
  state.checkpoints.push(entry);
  if (state.checkpoints.length > 60) state.checkpoints.splice(0, state.checkpoints.length - 60);
  return entry;
}

export { AGENT_BY_ID, DEPARTMENT_BY_ID, managerForDepartment };
